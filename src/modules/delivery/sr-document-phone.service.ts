/**
 * 电子维修单渲染器（手机端交付版）。
 *
 * 只按 PRD 6.4「電子維修單 JPG 版面規範」(Page 24) 实现，不参照纸质单：
 * - 表头：Seito Licence 電子維修單、右侧单号、客户名称、日期星期、
 *   到场时间、离场时间、负责员工
 * - 设备区块：每部设备独立框线，型号、SN 及 5 个问题字段（不含相片）
 * - 表尾：维修费用明细、负责人姓名、岗位、电子签署图像
 * - 紧凑排版：优先单页显示多部设备，设备过多自动分页（第 X/N 页）
 *
 * 输出 JPG（1240px 宽，A4 比例），存私有目录（SR_DOCUMENT_DIR），
 * 首页写入 li_app_sr_document；多页时追加 -p2、-p3 … 文件。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { ServiceRecordNotFoundException } from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface PhoneDocumentResult {
  srNo: string;
  /** 总页数（单页为 1） */
  pages: number;
  /** 首页文件大小 */
  sizeBytes: number;
  generatedAt: string;
}

export interface PhoneDocumentOptions {
  /** 空白模板：只印表头/表尾，设备与费用留空（校对版面用） */
  blank?: boolean;
  /**
   * 特别费用明细：record.submit 直接传入（不落库）。
   * 不传时回退到 li_app_sr_fee（历史数据兼容）。
   */
  fees?: PhoneFeeLine[];
}

interface HeaderRow {
  sr_number: string;
  client_name: string | null;
  staff_name: string | null;
  handle_staff: string | null;
  create_datetime: Date | null;
  arr_datetime: Date | null;
  dept_datetime: Date | null;
  charge_amt: number | null;
}

interface DeviceRow {
  model_num: string | null;
  sn: string | null;
  problem: string | null;
  problem_set: string | null;
  problem_cause: string | null;
  remark: string | null;
}

interface PartRow {
  part_code: string | null;
  part_name: string | null;
  model: string | null;
  sn: string | null;
  qty: number | null;
  price: number | null;
}

export interface PhoneDevice {
  model: string | null;
  sn: string | null;
  problem: string | null;
  problemSet: string | null;
  problemCause: string | null;
  solution: string | null;
  remark: string | null;
}

/** 费用明细一行：零件或特别费用 */
export interface PhoneFeeLine {
  label: string;
  detail: string | null;
  qty: number | null;
  unitPrice: number | null;
  amount: number;
  currency: string;
}

export interface PhoneDocData {
  srNo: string;
  clientName: string | null;
  dateText: string | null;
  weekday: string | null;
  arrival: string | null;
  departure: string | null;
  staffName: string | null;
  devices: PhoneDevice[];
  fees: PhoneFeeLine[];
  total: number | null;
  signature: { name: string; role: string; imageDataUrl: string | null } | null;
}

/** A4 纵向 @150dpi（字号按手机端阅读放大，设备多时自动分页） */
const WIDTH = 1240;
const HEIGHT = 1754;
const M = 48;
const CONTENT_W = WIDTH - M * 2;
const PAGE_BOTTOM = HEIGHT - 48;
const DEVICES_TOP = 380;
const DEVICE_GAP = 20;
const PAGE_NUM_Y = HEIGHT - 30;

const INK = '#111827';
const MUTED = '#6b7280';
const LINE = '#d5dbe5';
const BLUE = '#2f6fb5';
const SOFT = '#f6f9fd';

const FONT =
  "'PingFang SC', 'Hiragino Sans GB', 'Heiti SC', 'Noto Sans CJK SC', 'Helvetica Neue', Arial, sans-serif";

/** 特别费用类别（li_app_sr_fee.type） */
const FEE_LABELS: Record<string, string> = {
  NON_MA_CLIENT: '非保養客戶費用',
  NON_MA_TIME: '非保養時間費用',
  TRANSPORT: '運輸費',
  LOAN: '借機費',
  OTHER: '其他',
};

const WEEKDAYS = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
];

function esc(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toFixed(2);
}

function amountText(line: PhoneFeeLine): string {
  const prefix =
    line.currency === 'HKD' ? 'HK$' : line.currency === 'CNY' ? '¥' : '';
  return `${prefix}${line.amount.toFixed(2)}`;
}

/** 估算文本宽度：CJK 约 1em，拉丁约 0.55em */
function textWidth(value: string, size: number): number {
  let width = 0;
  for (const ch of value) {
    width += (ch.codePointAt(0) ?? 0) > 0x2e80 ? size : size * 0.55;
  }
  return width;
}

/** 按宽度折行，超出 maxLines 时末行加省略号 */
function wrap(
  value: string,
  maxWidth: number,
  size: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let line = '';

  for (const ch of value) {
    if (textWidth(line + ch, size) > maxWidth) {
      lines.push(line);
      line = '';
      if (lines.length === maxLines) {
        break;
      }
    }
    line += ch;
  }

  if (line && lines.length < maxLines) {
    lines.push(line);
  }

  const consumed = lines.join('').length;
  if (consumed < value.length) {
    lines[maxLines - 1] = `${lines[maxLines - 1]?.slice(0, -1) ?? ''}…`;
  }

  return lines.length ? lines : ['—'];
}

/**
 * 旧库时间列是 `timestamp without time zone`，存的是香港 wall clock（见 legacy-time.ts），
 * 驱动按 UTC 读出，所以直接取 UTC 各字段就是单据上要打印的时间。
 */
function formatWallClock(value: Date | null): string | null {
  if (!value) {
    return null;
  }

  return value.toISOString().slice(0, 16).replace('T', ' ');
}

function dateWallClock(value: Date | null): string | null {
  if (!value) {
    return null;
  }

  return value.toISOString().slice(0, 10);
}

/** 表头只显示时间（日期单独一列），如 `2026-12-24 10:00` → `10:00` */
function timeOnly(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const match = value.match(/(\d{2}:\d{2})$/);
  return match?.[1] ?? value;
}

function weekdayOf(value: Date | null): string | null {
  return value ? WEEKDAYS[value.getUTCDay()] : null;
}

interface TextOptions {
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  weight?: number;
  fill?: string;
}

function text(
  x: number,
  y: number,
  value: string,
  options: TextOptions = {},
): string {
  const attrs = [
    `x="${x}"`,
    `y="${y}"`,
    `font-size="${options.size ?? 15}"`,
    `fill="${options.fill ?? INK}"`,
    options.anchor && options.anchor !== 'start'
      ? `text-anchor="${options.anchor}"`
      : '',
    options.weight ? `font-weight="${options.weight}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `<text ${attrs}>${esc(value)}</text>`;
}

function hline(
  x1: number,
  x2: number,
  y: number,
  width = 1,
  color = LINE,
): string {
  return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="${width}"/>`;
}

/** 超宽时截断并加省略号 */
function fit(value: string, maxWidth: number, size: number): string {
  if (textWidth(value, size) <= maxWidth) {
    return value;
  }

  let out = '';
  for (const ch of value) {
    if (textWidth(`${out}${ch}…`, size) > maxWidth) {
      break;
    }
    out += ch;
  }
  return `${out}…`;
}

/** 字段标签 + 值（值在标签右侧，超宽截断） */
function labelValue(
  x: number,
  y: number,
  label: string,
  value: string | null,
  maxWidth: number,
): string {
  const shown = value?.trim() || '—';
  return [
    text(x, y, label, { size: 20, fill: MUTED }),
    text(x + 140, y, fit(shown, maxWidth, 28), { size: 28, weight: 600 }),
  ].join('');
}

const FIELD_LABEL_W = 170;
const FIELD_FS = 28;
const FIELD_LINE_H = 38;
const FIELD_MIN_H = 46;

function deviceFields(device: PhoneDevice): Array<[string, string | null]> {
  return [
    ['問題', device.problem],
    ['問題分類', device.problemSet],
    ['問題原因', device.problemCause],
    ['解決方案', device.solution],
    ['備註', device.remark],
  ];
}

interface DeviceLayout {
  device: PhoneDevice;
  fields: Array<{ label: string; lines: string[]; height: number }>;
  height: number;
}

function layoutDevice(device: PhoneDevice): DeviceLayout {
  const valueWidth = CONTENT_W - FIELD_LABEL_W - 28;
  const fields = deviceFields(device).map(([label, value]) => {
    const lines = wrap(value ?? '', valueWidth, FIELD_FS, 3);
    return {
      label,
      lines,
      height: Math.max(FIELD_MIN_H, lines.length * FIELD_LINE_H + 6),
    };
  });

  return {
    device,
    fields,
    height: 64 + fields.reduce((sum, field) => sum + field.height, 0) + 20,
  };
}

function drawDevice(layout: DeviceLayout, y: number): string {
  const x = M;
  const w = CONTENT_W;
  const parts: string[] = [
    `<rect x="${x}" y="${y}" width="${w}" height="${layout.height}" rx="12" fill="${SOFT}" stroke="${LINE}" stroke-width="1"/>`,
    text(x + 24, y + 44, fit(layout.device.model?.trim() || '—', w - 380, 30), {
      size: 30,
      weight: 700,
    }),
    text(
      x + w - 24,
      y + 42,
      `SN ${fit(layout.device.sn?.trim() || '—', 300, 20)}`,
      {
        size: 20,
        fill: MUTED,
        anchor: 'end',
      },
    ),
    hline(x, x + w, y + 62, 1),
  ];

  let fy = y + 66;
  for (const field of layout.fields) {
    parts.push(text(x + 24, fy + 28, field.label, { size: 20, fill: MUTED }));
    field.lines.forEach((line, index) => {
      parts.push(
        text(x + FIELD_LABEL_W, fy + 28 + index * FIELD_LINE_H, line, {
          size: FIELD_FS,
          fill: line === '—' ? MUTED : INK,
        }),
      );
    });
    fy += field.height;
  }

  return parts.join('');
}

/** 表尾高度：费用明细（行数决定）+ 签署区 */
function footerHeight(data: PhoneDocData): number {
  const rows = Math.max(data.fees.length, 1);
  return 344 + rows * 42;
}

function drawFooter(data: PhoneDocData, y: number): string {
  const parts: string[] = [];
  const x = M;
  const right = WIDTH - M;

  parts.push(text(x, y + 26, '維修費用明細', { size: 26, weight: 700 }));
  parts.push(
    text(x, y + 70, '項目', { size: 20, fill: MUTED }),
    text(x + 300, y + 70, '說明', { size: 20, fill: MUTED }),
    text(x + 740, y + 70, '數量', { size: 20, fill: MUTED, anchor: 'end' }),
    text(x + 920, y + 70, '單價', { size: 20, fill: MUTED, anchor: 'end' }),
    text(right, y + 70, '金額', { size: 20, fill: MUTED, anchor: 'end' }),
    hline(x, right, y + 84, 1),
  );

  const rows = data.fees.length ? data.fees : [null];
  rows.forEach((fee, index) => {
    const ry = y + 84 + 30 + index * 42;

    if (!fee) {
      parts.push(text(x, ry, '—', { size: 22, fill: MUTED }));
      return;
    }

    parts.push(
      text(x, ry, wrap(fee.label, 280, 22, 1)[0] ?? fee.label, { size: 22 }),
      text(x + 300, ry, wrap(fee.detail ?? '', 400, 20, 1)[0] ?? '', {
        size: 20,
        fill: MUTED,
      }),
      text(x + 740, ry, fee.qty === null ? '' : String(fee.qty), {
        size: 22,
        anchor: 'end',
      }),
      text(x + 920, ry, fee.unitPrice === null ? '' : money(fee.unitPrice), {
        size: 22,
        anchor: 'end',
      }),
      text(right, ry, amountText(fee), { size: 22, anchor: 'end' }),
    );
  });

  const totalY = y + 84 + 30 + rows.length * 42 + 30;
  parts.push(
    hline(x, right, totalY - 20, 1),
    text(right - 220, totalY, '合計 RMB', {
      size: 24,
      weight: 700,
      anchor: 'end',
    }),
    text(right, totalY, money(data.total), {
      size: 36,
      weight: 700,
      anchor: 'end',
    }),
  );

  const signY = totalY + 30;
  parts.push(
    text(x, signY + 30, '負責人姓名', { size: 20, fill: MUTED }),
    text(x + 150, signY + 30, data.signature?.name?.trim() || '—', {
      size: 26,
      weight: 600,
    }),
    text(x, signY + 72, '崗位', { size: 20, fill: MUTED }),
    text(x + 150, signY + 72, data.signature?.role?.trim() || '—', {
      size: 26,
      weight: 600,
    }),
    text(right - 380, signY + 30, '客戶簽署', { size: 20, fill: MUTED }),
    `<rect x="${right - 380}" y="${signY + 40}" width="380" height="120" rx="10" fill="#fff" stroke="${LINE}" stroke-width="1"/>`,
  );

  if (data.signature?.imageDataUrl) {
    parts.push(
      `<image x="${right - 372}" y="${signY + 48}" width="364" height="104" preserveAspectRatio="xMidYMid meet" xlink:href="${data.signature.imageDataUrl}"/>`,
    );
  }

  return parts.join('');
}

/** 按 PRD 6.4 生成一页或多页 SVG（页面从 1 开始编号） */
export function buildPages(data: PhoneDocData): string[] {
  const layouts = data.devices.map(layoutDevice);
  const footer = footerHeight(data);
  const bodyWithFooter = PAGE_BOTTOM - DEVICES_TOP - footer - 20;
  const bodyWithoutFooter = PAGE_BOTTOM - DEVICES_TOP;

  const pages: number[][] = [];

  if (!layouts.length) {
    pages.push([]);
  }

  let index = 0;
  while (index < layouts.length) {
    const remainingHeight = layouts
      .slice(index)
      .reduce(
        (sum, layout, i) => sum + layout.height + (i ? DEVICE_GAP : 0),
        0,
      );
    const isLastPage = remainingHeight <= bodyWithFooter;
    const available = isLastPage ? bodyWithFooter : bodyWithoutFooter;

    const page: number[] = [];
    let used = 0;

    while (index < layouts.length) {
      const nextHeight =
        layouts[index]!.height + (page.length ? DEVICE_GAP : 0);
      if (page.length && used + nextHeight > available) {
        break;
      }
      used += nextHeight;
      page.push(index);
      index += 1;
    }

    pages.push(page);
  }

  // 表尾固定在最后一页底部：放不下就把末尾设备挪到新的一页
  const pageHeight = (page: number[]): number =>
    page.reduce(
      (sum, layoutIndex, i) =>
        sum + layouts[layoutIndex]!.height + (i ? DEVICE_GAP : 0),
      0,
    );

  while (
    pages.length &&
    pageHeight(pages[pages.length - 1]!) > bodyWithFooter
  ) {
    const last = pages[pages.length - 1]!;

    if (last.length <= 1) {
      pages.push([]);
      break;
    }

    pages.push([last.pop()!]);
  }

  const pageCount = pages.length;

  return pages.map((page, pageIndex) => {
    const isLastPage = pageIndex === pageCount - 1;
    const body: string[] = [
      `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
      text(M, 120, 'Seito Licence 電子維修單', { size: 46, weight: 700 }),
      text(WIDTH - M, 80, '單號', { size: 20, fill: MUTED, anchor: 'end' }),
      text(WIDTH - M, 132, data.srNo, {
        size: 40,
        weight: 700,
        anchor: 'end',
      }),
      `<rect x="${M}" y="156" width="${CONTENT_W}" height="4" fill="${BLUE}"/>`,
      labelValue(M, 218, '客戶名稱', data.clientName, 600),
      labelValue(790, 218, '日期', data.dateText, 320),
      labelValue(M, 276, '到場時間', timeOnly(data.arrival), 200),
      labelValue(480, 276, '離場時間', timeOnly(data.departure), 200),
      labelValue(910, 276, '負責員工', data.staffName, 140),
      text(M, 348, `設備明細（${data.devices.length}）`, {
        size: 22,
        weight: 700,
        fill: MUTED,
      }),
    ];

    if (data.dateText && data.weekday) {
      body.push(
        text(790 + 140 + textWidth(data.dateText, 28) + 16, 218, data.weekday, {
          size: 24,
          fill: MUTED,
        }),
      );
    }

    if (!page.length) {
      body.push(
        `<rect x="${M}" y="${DEVICES_TOP}" width="${CONTENT_W}" height="160" rx="12" fill="${SOFT}" stroke="${LINE}" stroke-dasharray="8 8"/>`,
        text(WIDTH / 2, DEVICES_TOP + 90, '暫無設備記錄', {
          size: 22,
          fill: MUTED,
          anchor: 'middle',
        }),
      );
    }

    let y = DEVICES_TOP;
    for (const layoutIndex of page) {
      body.push(drawDevice(layouts[layoutIndex]!, y));
      y += layouts[layoutIndex]!.height + DEVICE_GAP;
    }

    if (isLastPage) {
      body.push(drawFooter(data, PAGE_BOTTOM - footer));
    }

    body.push(
      text(WIDTH / 2, PAGE_NUM_Y, `第 ${pageIndex + 1}/${pageCount} 頁`, {
        size: 18,
        fill: MUTED,
        anchor: 'middle',
      }),
    );

    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${WIDTH}" height="${HEIGHT}" font-family="${FONT}">${body.join('')}</svg>`;
  });
}

/** 空白模板：只印表头/表尾，设备与费用留空（校对版面用） */
export function blankPhoneDocument(srNo: string): PhoneDocData {
  return {
    srNo,
    clientName: null,
    dateText: null,
    weekday: null,
    arrival: null,
    departure: null,
    staffName: null,
    devices: [],
    fees: [],
    total: null,
    signature: null,
  };
}

@Injectable()
export class SrDocumentPhoneService {
  private readonly logger = new Logger(SrDocumentPhoneService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async generate(
    srNo: string,
    options: PhoneDocumentOptions = {},
  ): Promise<PhoneDocumentResult> {
    const number = srNo.trim();

    const [header] = await this.prisma.$queryRaw<HeaderRow[]>(Prisma.sql`
      SELECT btrim(sr.sr_number) AS sr_number, c.name1 AS client_name,
             st.name1 AS staff_name, btrim(sr.handle_staff) AS handle_staff,
             sr.create_datetime, sr.arr_datetime, sr.dept_datetime, sr.charge_amt
      FROM li_service_record sr
      LEFT JOIN li_client c ON c.code = sr.client_code
      LEFT JOIN mn_staff st ON btrim(st.code) = btrim(sr.handle_staff)
      WHERE btrim(sr.sr_number) = ${number}
      LIMIT 1
    `);

    if (!header) {
      throw new ServiceRecordNotFoundException(number);
    }

    const data = options.blank
      ? blankPhoneDocument(number)
      : await this.collect(number, header, options);
    const svgs = buildPages(data);

    const dir = this.documentDir();
    await mkdir(dir, { recursive: true });

    const jpegs = await Promise.all(
      svgs.map((svg) =>
        sharp(Buffer.from(svg))
          .jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
          .toBuffer(),
      ),
    );

    const fileName = `${number}.jpg`;
    await Promise.all(
      jpegs.map((jpeg, index) =>
        writeFile(
          join(dir, index === 0 ? fileName : `${number}-p${index + 1}.jpg`),
          jpeg,
        ),
      ),
    );

    const generatedAt = new Date();
    await this.prisma.appSrDocument.upsert({
      where: { srNo: number },
      create: {
        srNo: number,
        imageUrl: fileName,
        generatedAt,
        sizeBytes: jpegs[0]!.byteLength,
      },
      update: {
        imageUrl: fileName,
        generatedAt,
        sizeBytes: jpegs[0]!.byteLength,
      },
    });

    this.logger.log(
      `Phone SR document generated: ${number} (${jpegs.length} page(s), ${jpegs[0]!.byteLength} bytes)`,
    );

    return {
      srNo: number,
      pages: jpegs.length,
      sizeBytes: jpegs[0]!.byteLength,
      generatedAt: generatedAt.toISOString(),
    };
  }

  private async collect(
    number: string,
    header: HeaderRow,
    options: PhoneDocumentOptions,
  ): Promise<PhoneDocData> {
    const [devices, parts, fees, signature, appDevices] = await Promise.all([
      this.prisma.$queryRaw<DeviceRow[]>(Prisma.sql`
        SELECT btrim(coalesce(p.model_num, '')) AS model_num,
               btrim(coalesce(p.serial_num, '')) AS sn,
               coalesce(psi.desc1, p.problem_item) AS problem,
               coalesce(ps.desc1, p.problem_set) AS problem_set,
               coalesce(pc.desc1, p.problem_cause) AS problem_cause,
               p.remark
        FROM li_service_record_problem p
        LEFT JOIN li_problem_set ps ON ps.code = p.problem_set
        LEFT JOIN li_problem_cause pc ON pc.code = p.problem_cause
        LEFT JOIN li_problem_set_item psi
          ON psi.problem_set_code = p.problem_set AND psi.problem_code = p.problem_item
        WHERE btrim(p.sr_number) = ${number}
        ORDER BY p.line NULLS LAST, p.code
      `),
      this.prisma.$queryRaw<PartRow[]>(Prisma.sql`
        SELECT btrim(p.part_code) AS part_code, coalesce(pt.desc1, '') AS part_name,
               btrim(coalesce(p.model_num, '')) AS model,
               btrim(coalesce(p.serial_num, '')) AS sn,
               p.qty, p.price
        FROM li_service_record_part p
        LEFT JOIN li_part pt ON pt.code = p.part_code
        WHERE btrim(p.sr_number) = ${number}
        ORDER BY p.line NULLS LAST, p.code
      `),
      this.prisma.appSrFee.findMany({
        where: { srNo: number },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.appSignature.findUnique({ where: { srNo: number } }),
      this.prisma.appSrDevice.findMany({
        where: { srNo: number },
        orderBy: [{ line: 'asc' }, { id: 'asc' }],
      }),
    ]);

    const signatureImage = signature?.imageUrl
      ? await this.readSignature(signature.imageUrl)
      : null;

    const date = header.create_datetime ?? header.arr_datetime;
    const specialFees: PhoneFeeLine[] = options.fees
      ? options.fees
      : fees.map((fee) => ({
          label: FEE_LABELS[fee.type] ?? fee.type,
          detail: fee.remark?.trim() || null,
          qty: null,
          unitPrice: null,
          amount: Number(fee.price),
          currency: fee.currency?.trim() || 'HKD',
        }));
    const feeLines: PhoneFeeLine[] = [
      ...parts.map((part) => ({
        label: part.part_name || part.part_code || '零件',
        detail: [part.model, part.sn].filter(Boolean).join(' / ') || null,
        qty: part.qty,
        unitPrice: part.price,
        amount: (part.qty ?? 0) * (part.price ?? 0),
        currency: 'CNY',
      })),
      ...specialFees,
    ];

    // App 提交的设备优先读 li_app_sr_device（含 solution）；历史单回退旧表联表
    const phoneDevices: PhoneDevice[] = appDevices.length
      ? appDevices.map((device) => ({
          model: device.modelNo?.trim() || null,
          sn: device.sn?.trim() || null,
          problem: device.problem?.trim() || null,
          problemSet: device.problemSet?.trim() || null,
          problemCause: device.problemCause?.trim() || null,
          solution: device.solution?.trim() || null,
          remark: device.remark?.trim() || null,
        }))
      : devices.map((device) => ({
          model: device.model_num?.trim() || null,
          sn: device.sn?.trim() || null,
          problem: device.problem?.trim() || null,
          problemSet: device.problem_set?.trim() || null,
          problemCause: device.problem_cause?.trim() || null,
          solution: null,
          remark: device.remark?.trim() || null,
        }));

    return {
      srNo: number,
      clientName: header.client_name?.trim() || null,
      dateText: dateWallClock(date),
      weekday: weekdayOf(date),
      arrival: formatWallClock(header.arr_datetime),
      departure: formatWallClock(header.dept_datetime),
      staffName:
        header.staff_name?.trim() || header.handle_staff?.trim() || null,
      devices: phoneDevices,
      fees: feeLines,
      total: header.charge_amt,
      signature: signature
        ? {
            name: signature.signerName,
            role: signature.signerRole,
            imageDataUrl: signatureImage,
          }
        : null,
    };
  }

  private async readSignature(imageUrl: string): Promise<string | null> {
    if (!imageUrl.startsWith('/uploads/')) {
      return null;
    }

    const uploadDir =
      this.config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');

    try {
      const buffer = await readFile(
        join(uploadDir, imageUrl.replace('/uploads/', '')),
      );
      const mime = imageUrl.endsWith('.png') ? 'image/png' : 'image/jpeg';
      return `data:${mime};base64,${buffer.toString('base64')}`;
    } catch {
      return null;
    }
  }

  private documentDir(): string {
    return (
      this.config.get<string>('SR_DOCUMENT_DIR') ??
      join(process.cwd(), 'private', 'sr-docs')
    );
  }
}
