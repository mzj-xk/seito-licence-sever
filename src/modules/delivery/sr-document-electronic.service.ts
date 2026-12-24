/**
 * 【电子维修单版 · 正式接入】
 *
 * 由 sr-document.service.ts（纸质单版，备份）复制而来。当前版面与纸质单完全一致，
 * 便于逐项比对；后续在这个副本上按 PRD 6.4「電子維修單 JPG 版面規範」(Page 24) 优化：
 *
 * - 表头：`Seito Licence 電子維修單`、右側單號、客戶名稱、日期星期、
 *   到場時間、離場時間、負責員工
 * - 設備區塊：每部設備獨立框線，型號、SN 及 5 個問題欄位（不含任何相片縮圖）
 * - 表尾：維修費用明細、負責人姓名、崗位、電子簽署圖像
 * - 緊湊排版：優先在單頁（第 1/1 頁）內顯示多部已維修設備，過多則自動分頁
 *
 * 优化只改本文件，不动纸质单备份；纸质单若改版，先改备份再同步到这里。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { ServiceRecordNotFoundException } from '../../common/http/business.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { seitoCjk } from './seito-logo.js';

export interface SrDocumentResult {
  srNo: string;
  sizeBytes: number;
  generatedAt: string;
}

export interface SrDocumentOptions {
  /** 只印 SR 单号的空白模板（校对版面用） */
  blank?: boolean;
}

interface HeaderRow {
  sr_number: string;
  job_number: string | null;
  client_name: string | null;
  office_name: string | null;
  region: string | null;
  handle_staff: string | null;
  create_datetime: Date | null;
  arr_datetime: Date | null;
  dept_datetime: Date | null;
  charge_amt: number | null;
  dn_num: string | null;
  pay_received: boolean | null;
}

interface MachineRow {
  model_num: string | null;
  serial_num: string | null;
  position: string | null;
  extra: string | null;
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
  human_damage: boolean | null;
}

export interface DocData {
  srNo: string;
  jobNo: string | null;
  clientName: string | null;
  district: string | null;
  dateText: string | null;
  arrival: string | null;
  departure: string | null;
  /** 世通機器：暫借 / 收回 */
  loanOut: MachineRow[];
  loanReturn: MachineRow[];
  /** 客戶機器：取走維修 / 送回 */
  collected: MachineRow[];
  returned: MachineRow[];
  dnNo: string | null;
  paid: boolean;
  problems: string[];
  parts: PartRow[];
  signature: {
    signerName: string;
    signerRole: string;
    imageDataUrl: string | null;
  } | null;
  total: number | null;
}

/** A4 纵向 @150dpi */
const WIDTH = 1240;
const HEIGHT = 1754;

/** 版面栅格：外框、内容区与各区块分界（单位 px，按纸质打印模板比例） */
const L = 30;
const R = 1210;
const T = 40;
const B = 1712;

/** 内容区（表格边框，模板中内缩于外框） */
const CL = 103;
const CR = 1138;

const Y_CLIENT = 227;
const Y_CLIENT_MID = 280;
const Y_SEITO = 332;
const Y_CUST = 508;
const Y_PROBLEM = 753;
const Y_PARTS = 1020;
const Y_PARTS_TITLE = 1054;
const Y_PARTS_HEAD = 1087;
const Y_SURVEY = 1310;
const Y_SURVEY_BAND = 1341;
const Y_SURVEY_B = 1576;
const Y_COMPLAINT_B = 1610;
const Y_OFFICE_B = 1706;

/** 机器表列（标签列 CL-261，其余四列） */
const MACHINE_COLS = [261, 496, 739, 890, CR];
/** 零件表列 */
const PART_COLS = [CL, 428, 635, 830, 906, 1081, CR];
/** 零件表页脚列：左栏（坏件/款项）+ 合计栏（客户签署与合计同栏） */
const PART_FOOT_COLS = [CL, 635, CR];
/** 表头 Ref / Job No 右对齐列 */
const REF_X = 1150;

const FS_LABEL = 13;
const FS_ZH = 15;
const FS_HEAD = 13.5;
const FS_MACHINE = 15;
const FS_VALUE = 14;
const FS_SURVEY = 17;

/** 三色印刷：黑（正文/表格线）、蓝 C80 M50（品牌与热线）、红（SR 单号） */
const INK = '#111';
const RULE = '#333';
const BLUE = '#2f6fb5';
const RED = '#c62828';

const FONT_STACK =
  "'Times New Roman', 'Songti TC', 'Songti SC', 'Noto Serif CJK TC', 'Noto Serif CJK SC', serif";
const FONT_SANS =
  "'Helvetica Neue', Arial, 'PingFang SC', 'Hiragino Sans GB', 'Heiti SC', 'Noto Sans CJK SC', sans-serif";

function esc(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function money(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : value.toFixed(2);
}

/** 估算文本宽度：CJK 约 1em，拉丁约 0.52em */
function textWidth(value: string, size: number): number {
  let width = 0;
  for (const ch of value) {
    width += (ch.codePointAt(0) ?? 0) > 0x2e80 ? size : size * 0.52;
  }
  return width;
}

/** 按宽度折行（优先在空格 / 斜杠 / 顿号处断开） */
function wrapText(value: string, maxWidth: number, size: number): string[] {
  const lines: string[] = [];
  let line = '';
  let lastBreak = -1;

  for (const ch of value) {
    const charWidth = (ch.codePointAt(0) ?? 0) > 0x2e80 ? size : size * 0.52;
    if (textWidth(line, size) + charWidth > maxWidth) {
      if (lastBreak > 0) {
        lines.push(line.slice(0, lastBreak).trimEnd());
        line = line.slice(lastBreak).trimStart();
      } else {
        lines.push(line);
        line = '';
      }
      lastBreak = -1;
    }
    line += ch;
    if (ch === ' ' || ch === '/' || ch === '，' || ch === '、') {
      lastBreak = line.length;
    }
  }
  if (line) {
    lines.push(line);
  }
  return lines;
}

/** 超宽时截断并加省略号 */
function fit(
  value: string | null | undefined,
  maxWidth: number,
  size: number,
): string {
  const text = value ?? '';
  if (textWidth(text, size) <= maxWidth) {
    return text;
  }

  let out = '';
  let width = 0;
  for (const ch of text) {
    const charWidth = (ch.codePointAt(0) ?? 0) > 0x2e80 ? size : size * 0.52;
    if (width + charWidth + size > maxWidth) {
      break;
    }
    out += ch;
    width += charWidth;
  }
  return `${out}…`;
}

/**
 * 旧库时间列是 `timestamp without time zone`，存的是香港 wall clock（见 legacy-time.ts），
 * 驱动按 UTC 读出，所以直接取 UTC 各字段就是单据上要打印的时间，不能再加 8 小时。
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

interface TextOptions {
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  weight?: number;
  italic?: boolean;
  fill?: string;
  spacing?: number;
  family?: string;
}

function text(
  x: number,
  y: number,
  value: string,
  options: TextOptions = {},
): string {
  const size = options.size ?? FS_LABEL;
  const attrs = [
    `x="${x}"`,
    `y="${y}"`,
    `font-size="${size}"`,
    `fill="${options.fill ?? INK}"`,
    options.family ? `font-family="${options.family}"` : '',
    options.anchor && options.anchor !== 'start'
      ? `text-anchor="${options.anchor}"`
      : '',
    options.weight ? `font-weight="${options.weight}"` : '',
    options.italic ? 'font-style="italic"' : '',
    options.spacing ? `letter-spacing="${options.spacing}"` : '',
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
  color = INK,
): string {
  return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="${width}"/>`;
}

function vline(
  x: number,
  y1: number,
  y2: number,
  width = 1,
  color = INK,
): string {
  return `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
}

function box(
  x: number,
  y: number,
  width: number,
  height: number,
  strokeWidth = 1.4,
): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="none" stroke="${INK}" stroke-width="${strokeWidth}"/>`;
}

/** 手写填写线（细实线） */
function writeLine(x1: number, x2: number, y: number): string {
  return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${RULE}" stroke-width="0.9"/>`;
}

function checkbox(x: number, y: number, checked: boolean, size = 13): string {
  return [
    `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#fff" stroke="${INK}" stroke-width="1"/>`,
    checked
      ? `<path d="M ${x + 2.5} ${y + size * 0.55} L ${x + size * 0.42} ${y + size - 3} L ${x + size - 2} ${y + 3}" fill="none" stroke="${INK}" stroke-width="1.6"/>`
      : '',
  ].join('');
}

/** 一行标签 + 冒号 + 填写线（纸质单字段样式） */
function field(
  x: number,
  zhY: number,
  enY: number,
  zh: string,
  en: string,
  value: string | null,
  lineEnd: number,
): string {
  const lineStart = x + textWidth(`${en} :`, FS_LABEL) + 6;

  return [
    text(x, zhY, zh, { size: FS_ZH }),
    text(x, enY, `${en} :`),
    writeLine(lineStart, lineEnd, enY + 4),
    value
      ? text(
          lineStart + 6,
          enY - 1,
          fit(value, lineEnd - lineStart - 12, FS_VALUE),
          { size: FS_VALUE },
        )
      : '',
  ].join('');
}

/** 机器表四列填写线（列间留空） */
function machineLines(y: number): string {
  return MACHINE_COLS.slice(0, -1)
    .map((x, index) =>
      writeLine(index === 0 ? x : x + 6, MACHINE_COLS[index + 1] - 6, y),
    )
    .join('');
}

/** 机器表一行数据（一条填写线四个字段） */
function machineRow(y: number, row: MachineRow | null): string {
  if (!row) {
    return '';
  }

  const cells = [row.model_num, row.serial_num, row.position, row.extra];
  return MACHINE_COLS.slice(0, -1)
    .map((x, index) => {
      const width = MACHINE_COLS[index + 1] - x - 16;
      const value = cells[index];
      return value
        ? text(x + 8, y - 5, fit(value, width, FS_VALUE), { size: FS_VALUE })
        : '';
    })
    .join('');
}

/**
 * SR 电子工单 JPG（按纸质单打印模板版面还原）。
 * SVG 模板 → sharp → JPEG，存私有目录（SR_DOCUMENT_DIR），记录写入 li_app_sr_document。
 */
@Injectable()
export class SrDocumentElectronicService {
  private readonly logger = new Logger(SrDocumentElectronicService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async generate(
    srNo: string,
    options: SrDocumentOptions = {},
  ): Promise<SrDocumentResult> {
    const number = srNo.trim();

    const [header] = await this.prisma.$queryRaw<HeaderRow[]>(Prisma.sql`
      SELECT btrim(sr.sr_number) AS sr_number, btrim(sr.job_number) AS job_number,
             c.name1 AS client_name, oc.name1 AS office_name, c.region,
             btrim(sr.handle_staff) AS handle_staff,
             sr.create_datetime, sr.arr_datetime, sr.dept_datetime,
             sr.charge_amt, btrim(sr.dn_num) AS dn_num, sr.pay_received
      FROM li_service_record sr
      LEFT JOIN li_client c ON c.code = sr.client_code
      LEFT JOIN li_client oc ON oc.code = c.office_code
      WHERE btrim(sr.sr_number) = ${number}
      LIMIT 1
    `);

    if (!header) {
      throw new ServiceRecordNotFoundException(number);
    }

    const data = options.blank
      ? blankDocument(number)
      : await this.collect(number, header);

    const svg = buildSvg(data);
    const jpeg = await sharp(Buffer.from(svg))
      .jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
      .toBuffer();

    const dir = this.documentDir();
    const fileName = `${number}.jpg`;
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, fileName), jpeg);

    const generatedAt = new Date();
    await this.prisma.appSrDocument.upsert({
      where: { srNo: number },
      create: {
        srNo: number,
        imageUrl: fileName,
        generatedAt,
        sizeBytes: jpeg.byteLength,
      },
      update: {
        imageUrl: fileName,
        generatedAt,
        sizeBytes: jpeg.byteLength,
      },
    });

    this.logger.log(
      `SR document generated: ${number} (${jpeg.byteLength} bytes)`,
    );

    return {
      srNo: number,
      sizeBytes: jpeg.byteLength,
      generatedAt: generatedAt.toISOString(),
    };
  }

  private async collect(number: string, header: HeaderRow): Promise<DocData> {
    const [
      devices,
      parts,
      loanOut,
      loanReturn,
      collected,
      returned,
      signature,
    ] = await Promise.all([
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
                 p.qty, p.price, p.human_damage
          FROM li_service_record_part p
          LEFT JOIN li_part pt ON pt.code = p.part_code
          WHERE btrim(p.sr_number) = ${number}
          ORDER BY p.line NULLS LAST, p.code
        `),
      this.prisma.$queryRaw<MachineRow[]>(Prisma.sql`
          SELECT btrim(coalesce(model_num, '')) AS model_num,
                 btrim(coalesce(serial_num, '')) AS serial_num,
                 btrim(coalesce(position, '')) AS position,
                 btrim(coalesce(equ_num, '')) AS extra
          FROM li_service_record_onloan_lend
          WHERE btrim(sr_number) = ${number}
          ORDER BY line NULLS LAST, code
        `),
      this.prisma.$queryRaw<MachineRow[]>(Prisma.sql`
          SELECT btrim(coalesce(model_num, '')) AS model_num,
                 btrim(coalesce(serial_num, '')) AS serial_num,
                 btrim(coalesce(position, '')) AS position,
                 btrim(coalesce(equ_num, '')) AS extra
          FROM li_service_record_onloan_ret
          WHERE btrim(sr_number) = ${number}
          ORDER BY line NULLS LAST, code
        `),
      this.prisma.$queryRaw<MachineRow[]>(Prisma.sql`
          SELECT btrim(coalesce(model_num, '')) AS model_num,
                 btrim(coalesce(serial_num, '')) AS serial_num,
                 btrim(coalesce(position, '')) AS position,
                 btrim(concat_ws(' / ',
                   nullif(btrim(coalesce(inhouse_num, '')), ''),
                   nullif(btrim(coalesce(remark, '')), '')
                 )) AS extra
          FROM li_service_record_inhouse_col
          WHERE btrim(sr_number) = ${number}
          ORDER BY line NULLS LAST, code
        `),
      this.prisma.$queryRaw<MachineRow[]>(Prisma.sql`
          SELECT btrim(coalesce(model_num, '')) AS model_num,
                 btrim(coalesce(serial_num, '')) AS serial_num,
                 btrim(coalesce(position, '')) AS position,
                 btrim(concat_ws(' / ',
                   nullif(btrim(coalesce(inhouse_num, '')), ''),
                   nullif(btrim(coalesce(remark, '')), '')
                 )) AS extra
          FROM li_service_record_inhouse_ret
          WHERE btrim(sr_number) = ${number}
          ORDER BY line NULLS LAST, code
        `),
      this.prisma.appSignature.findUnique({ where: { srNo: number } }),
    ]);

    const signatureImage = signature?.imageUrl
      ? await this.readSignature(signature.imageUrl)
      : null;

    return {
      srNo: number,
      jobNo: header.job_number || null,
      clientName: header.client_name ?? header.office_name,
      district: header.region?.trim() || null,
      dateText: dateWallClock(header.create_datetime ?? header.arr_datetime),
      arrival: formatWallClock(header.arr_datetime),
      departure: formatWallClock(header.dept_datetime),
      loanOut,
      loanReturn,
      collected,
      returned,
      dnNo: header.dn_num || null,
      paid: header.pay_received === true,
      problems: devices.map((device) => {
        const detail = [
          device.problem,
          device.problem_set,
          device.problem_cause,
        ]
          .filter((item): item is string => Boolean(item))
          .join(' / ');
        const machine = [device.model_num, device.sn].filter(Boolean).join(' ');
        return `${machine ? `${machine}：` : ''}${detail || '—'}${device.remark ? `（${device.remark}）` : ''}`;
      }),
      parts,
      signature: signature
        ? {
            signerName: signature.signerName,
            signerRole: signature.signerRole,
            imageDataUrl: signatureImage,
          }
        : null,
      total: header.charge_amt,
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

/** 空白模板：只印 SR 单号，其余栏目留空（校对版面用） */
export function blankDocument(srNo: string): DocData {
  return {
    srNo,
    jobNo: null,
    clientName: null,
    district: null,
    dateText: null,
    arrival: null,
    departure: null,
    loanOut: [],
    loanReturn: [],
    collected: [],
    returned: [],
    dnNo: null,
    paid: false,
    problems: [],
    parts: [],
    signature: null,
    total: null,
  };
}

/** 按纸质单打印模板版面生成 SVG */
export function buildSvg(data: DocData): string {
  const p: string[] = [];

  // Ref / Job No 两行左对齐同一列，整块靠右（Ref 行右边缘贴 REF_X）
  const jobLine = `Job No.: ${data.jobNo ?? ''}`;
  // Times New Roman 字宽（1/1000 em）：R e f : 空格 = 1972，数字 500，M 889，其余大写 667
  const refLabelWidth = (1972 / 1000) * 14;
  let refNumberUnits = 0;
  for (const ch of data.srNo) {
    refNumberUnits += /[0-9]/.test(ch) ? 500 : ch === 'M' ? 889 : 667;
  }
  const refX = REF_X - refLabelWidth - (refNumberUnits / 1000) * 22;

  p.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`);
  p.push(box(L, T, R - L, B - T, 1.4));

  // ── 表头 ─────────────────────────────────────────────
  p.push(
    text(CL, 107, '深圳世通电脑有限公司', { size: 27, weight: 700 }),
    text(CL, 137, '深圳市福田区华强北路卓越世纪中心3号楼B座1015-1016', {
      size: 14,
    }),
    text(CL, 161, '电话： 0755-2382 2000', { size: 15 }),
    text(CL, 184, '销售热线：400 881 2383', { size: 15, fill: BLUE }),
    text(CL, 207, '维修热线：400 884 0202', { size: 15, fill: BLUE }),
    text(424, 181, 'seito.com.hk/sc', {
      size: 14,
      italic: true,
      anchor: 'middle',
      fill: BLUE,
    }),
    text(940, 137, 'SEITO', {
      size: 38,
      weight: 700,
      fill: BLUE,
      spacing: 2,
      family: FONT_SANS,
    }),
    seitoCjk(1062, 106, 72, 37, BLUE),
    `<text x="${refX}" y="181" font-size="14" fill="${INK}">Ref: <tspan font-size="22" fill="${RED}">${esc(data.srNo)}</tspan></text>`,
    text(refX, 212, jobLine, { size: 14 }),
    text(WIDTH / 2, 221, 'Service Record 上门维修检查服务记录', {
      size: 24,
      weight: 700,
      anchor: 'middle',
    }),
  );

  // ── 客户资料（纸质单只有横线，无竖分隔） ─────────────
  p.push(
    box(CL, Y_CLIENT, CR - CL, Y_SEITO - Y_CLIENT),
    hline(CL, CR, Y_CLIENT_MID, 1),
    field(CL + 10, 247, 265, '客户名称', 'Client Name', data.clientName, 483),
    field(CL + 386, 247, 265, '地区', 'District', data.district, 722),
    field(CL + 640, 247, 265, '日期', 'Date', data.dateText, CR - 12),
    field(CL + 10, 299, 317, '到达时间', 'Arrival', data.arrival, 722),
    field(CL + 640, 299, 317, '离开时间', 'Departure', data.departure, CR - 12),
  );

  // ── 世通机器（暂借 / 收回） ──────────────────────────
  p.push(
    box(CL, Y_SEITO, CR - CL, Y_CUST - Y_SEITO),
    text(CL + 8, 356, '世通机器:', { size: FS_MACHINE }),
    text(263, 356, 'Model No.型号/Parts Name 零件名称', { size: FS_HEAD }),
    text(505, 356, 'Serial No. 机身编号', { size: FS_HEAD }),
    text(754, 356, 'Position 位置', { size: FS_HEAD }),
    text(908, 356, 'Equipment No. 世通编号', { size: FS_HEAD }),
    checkbox(CL + 8, 380, data.loanOut.length > 0),
    text(CL + 26, 384, '暂借', { size: FS_MACHINE }),
    text(CL + 26, 404, 'On-Loan', { size: FS_MACHINE }),
    machineLines(390),
    machineLines(424),
    machineRow(390, data.loanOut[0] ?? null),
    machineRow(424, data.loanOut[1] ?? null),
    checkbox(CL + 8, 444, data.loanReturn.length > 0),
    text(CL + 26, 450, '收回', { size: FS_MACHINE }),
    text(CL + 26, 468, 'Returned', { size: FS_MACHINE }),
    text(CL + 26, 486, 'from user', { size: FS_MACHINE }),
    machineLines(458),
    machineLines(492),
    machineRow(458, data.loanReturn[0] ?? null),
    machineRow(492, data.loanReturn[1] ?? null),
  );

  // ── 客户机器（取走维修 / 送回 / 送货单 / 已收款） ────
  p.push(
    box(CL, Y_CUST, CR - CL, Y_PROBLEM - Y_CUST),
    text(CL + 8, 533, '客户机器:', { size: FS_MACHINE }),
    text(400, 533, 'Model No.型号', { size: FS_HEAD, anchor: 'middle' }),
    text(615, 533, 'Serial No. 机身编号', { size: FS_HEAD, anchor: 'middle' }),
    text(823, 533, 'Position 位置', { size: FS_HEAD, anchor: 'middle' }),
    text(908, 533, 'Inhouse No.硬件维修编号/Remark 备注', { size: 11 }),
    checkbox(CL + 8, 556, data.collected.length > 0),
    text(CL + 26, 563, '取走维修', { size: FS_MACHINE }),
    text(CL + 26, 581, 'Collected', { size: FS_MACHINE }),
    text(CL + 26, 599, 'from user', { size: FS_MACHINE }),
    machineLines(571),
    machineLines(605),
    machineRow(571, data.collected[0] ?? null),
    machineRow(605, data.collected[1] ?? null),
    checkbox(CL + 8, 628, data.returned.length > 0),
    text(CL + 26, 636, '送回', { size: FS_MACHINE }),
    text(CL + 26, 654, 'Returned', { size: FS_MACHINE }),
    text(CL + 26, 672, 'to user', { size: FS_MACHINE }),
    machineLines(643),
    machineLines(677),
    machineRow(643, data.returned[0] ?? null),
    machineRow(677, data.returned[1] ?? null),
    checkbox(CL + 8, 698, Boolean(data.dnNo)),
    text(CL + 26, 700, '送货单号码', { size: FS_MACHINE }),
    text(CL + 26, 718, 'Delivery Note No.', { size: FS_MACHINE }),
    writeLine(263, 819, 722),
    data.dnNo
      ? text(268, 717, fit(data.dnNo, 541, FS_VALUE), { size: FS_VALUE })
      : '',
    checkbox(760, 696, data.paid),
    text(780, 702, '已收款', { size: FS_MACHINE }),
    text(780, 720, 'Cheque / Cash', { size: FS_MACHINE }),
    writeLine(915, CR - 10, 724),
    text(CL + 8, 736, '* 在正常情况下，印机是不会连同变压器收回维修的。', {
      size: 9.5,
    }),
    text(
      CL + 8,
      748,
      'Under normal circumstances, the printer and the transformer will not be collected for repair at the same time.',
      { size: 9.5, italic: true },
    ),
  );

  // ── 维修问题 / 解决方案（8 条填写线，无竖分隔） ──────
  const problemLines = [779, 810, 842, 873, 905, 936, 968, 999];
  p.push(box(CL, Y_PROBLEM, CR - CL, Y_PARTS - Y_PROBLEM));
  problemLines.forEach((y) => p.push(writeLine(263, CR - 10, y)));
  p.push(
    text(CL + 8, 765, '维修问题', { size: 17 }),
    text(CL + 8, 780, 'Problem(s)', { size: 14 }),
    text(CL + 8, 888, '解决方案', { size: 17 }),
    text(CL + 8, 903, 'Solution(s)', { size: 14 }),
  );
  const problemRows: string[] = [];
  for (const line of data.problems) {
    if (problemRows.length >= problemLines.length) {
      break;
    }
    problemRows.push(...wrapText(line, CR - 290, FS_VALUE));
  }
  problemRows.slice(0, problemLines.length).forEach((line, index) => {
    p.push(text(270, problemLines[index] - 6, line, { size: FS_VALUE }));
  });

  // ── 零件表 ───────────────────────────────────────────
  p.push(
    box(CL, Y_PARTS, CR - CL, Y_SURVEY - Y_PARTS),
    text(
      CL + 8,
      1046,
      'Parts,Consumables and/or Labour Charges 零件，消耗品及/或人工收费',
      {
        size: 15,
      },
    ),
    hline(CL, CR, Y_PARTS_TITLE, 1),
    text(265, 1078, 'Parts Name 零件名称', { size: FS_HEAD, anchor: 'middle' }),
    text(531, 1078, 'Model No. 型号', { size: FS_HEAD, anchor: 'middle' }),
    text(732, 1078, 'Serial No. 机身编号', { size: FS_HEAD, anchor: 'middle' }),
    text(868, 1078, 'Qty 数量', { size: 11, anchor: 'middle' }),
    text(993, 1078, 'Unit Price 单价(RMB)', {
      size: FS_HEAD,
      anchor: 'middle',
    }),
    text(1085, 1070, 'Abnormal', { size: 7.5 }),
    text(1085, 1078, 'Damages', { size: 7.5 }),
    text(1085, 1086, '非正常损坏', { size: 7.5 }),
    hline(CL, CR, Y_PARTS_HEAD, 1),
  );

  const partRowTops = [Y_PARTS_HEAD, 1118, 1152, 1186];
  const partRowBottoms = [1118, 1152, 1186, 1219];
  PART_COLS.slice(1, -1).forEach((x) =>
    p.push(vline(x, Y_PARTS_TITLE, 1219, 1)),
  );
  partRowBottoms.forEach((y) => p.push(hline(CL, CR, y, 0.9, RULE)));

  const partCells = (row: PartRow | undefined, baseline: number): string => {
    if (!row) {
      return '';
    }

    return [
      text(
        PART_COLS[0] + 8,
        baseline,
        fit(
          row.part_name || row.part_code,
          PART_COLS[1] - PART_COLS[0] - 16,
          FS_VALUE,
        ),
        { size: FS_VALUE },
      ),
      text(
        PART_COLS[1] + 8,
        baseline,
        fit(row.model, PART_COLS[2] - PART_COLS[1] - 16, FS_VALUE),
        { size: FS_VALUE },
      ),
      text(
        PART_COLS[2] + 8,
        baseline,
        fit(row.sn, PART_COLS[3] - PART_COLS[2] - 16, FS_VALUE),
        { size: FS_VALUE },
      ),
      text(
        PART_COLS[3] + 8,
        baseline,
        row.qty === null ? '' : String(row.qty),
        {
          size: FS_VALUE,
        },
      ),
      text(PART_COLS[4] + 8, baseline, money(row.price), { size: FS_VALUE }),
      checkbox(PART_COLS[5] + 8, baseline - 12, row.human_damage === true, 12),
    ].join('');
  };

  partRowTops.forEach((top, index) => {
    p.push(partCells(data.parts[index], partRowBottoms[index] - 8));
  });

  // 页脚：坏件退回 / 客户签署（同一栏）/ 合计 / 款项已收
  const partsNote = 'Malfunctioned parts returned to client';
  p.push(
    vline(PART_FOOT_COLS[1], 1219, Y_SURVEY, 1),
    checkbox(CL + 8, 1228, false),
    text(CL + 26, 1236, '坏零件已退回客户。', { size: 13 }),
    text(CL + 26, 1252, partsNote, { size: 13 }),
    writeLine(CL + 34 + textWidth(partsNote, 13), PART_FOOT_COLS[1] - 10, 1256),
    text(PART_FOOT_COLS[1] + 8, 1236, '客户签署', { size: 13 }),
    text(PART_FOOT_COLS[1] + 8, 1252, 'Client Signature', { size: 13 }),
    hline(CL, CR, 1264, 0.9, RULE),
    checkbox(CL + 8, 1272, data.paid),
    text(CL + 26, 1280, '款项已收 （此为临时收据，正式发票稍后发出。）', {
      size: 13,
    }),
    text(
      CL + 26,
      1296,
      'Payment received (This is a temporary receipt only, original invoice will be issued later.)',
      { size: 13 },
    ),
    text(787, 1298, 'Total 合计 RMB', { size: 14 }),
    text(CR - 10, 1300, money(data.total), {
      size: 20,
      weight: 700,
      anchor: 'end',
    }),
  );

  // ── 客户专用（维修员表现 / 态度 / 联络 / 意见） ─────
  p.push(
    hline(CL, CR, Y_SURVEY, 1.4),
    text(WIDTH / 2, 1333, 'For Customer Use Only 客户专用', {
      size: 16,
      weight: 700,
      anchor: 'middle',
    }),
    hline(CL, CR, Y_SURVEY_BAND, 1),
    box(CL, Y_SURVEY_BAND, CR - CL, Y_SURVEY_B - Y_SURVEY_BAND),
    vline(846, Y_SURVEY_BAND, Y_SURVEY_B, 1),
    text(CL + 8, 1362, '维修员表现', { size: FS_SURVEY }),
    text(CL + 8, 1381, 'Serviceman Performance', { size: FS_SURVEY }),
    text(330, 1381, ':', { size: FS_SURVEY }),
    text(CL + 8, 1420, '维修员态度', { size: FS_SURVEY }),
    text(CL + 8, 1439, 'Serviceman Attitude', { size: FS_SURVEY }),
    text(330, 1439, ':', { size: FS_SURVEY }),
    checkbox(CL + 8, 1474, false),
    text(CL + 26, 1486, '请与我联络', { size: FS_SURVEY }),
    text(CL + 26, 1505, 'Please contact me', { size: FS_SURVEY }),
    text(350, 1478, '姓名', { size: FS_SURVEY }),
    text(350, 1497, 'Name:', { size: FS_SURVEY }),
    writeLine(415, 535, 1501),
    text(570, 1478, '电话', { size: FS_SURVEY }),
    text(570, 1497, 'Tel:', { size: FS_SURVEY }),
    writeLine(630, 800, 1501),
    text(CL + 8, 1530, '客户意见', { size: FS_SURVEY }),
    text(CL + 8, 1549, 'Client Comments :', { size: FS_SURVEY }),
    writeLine(300, 838, 1553),
    hline(846, CR, 1360, 0.9),
    text(856, 1381, '时间 Time', { size: FS_SURVEY }),
    hline(846, CR, 1524, 0.9),
    text(856, 1546, '客户签署及盖印', { size: 14 }),
    text(856, 1565, 'Client Signature & Chop', { size: 14 }),
  );

  [
    ['Good', '好', 395],
    ['Average', '一般', 585],
    ['Bad', '差', 745],
  ].forEach(([en, zh, x]) => {
    [1381, 1439].forEach((y) => {
      p.push(
        checkbox(x as number, y - 12, false),
        text((x as number) + 20, y, `${en} ${zh}`, { size: FS_SURVEY }),
      );
    });
  });

  if (data.signature?.imageDataUrl) {
    p.push(
      `<image x="856" y="1390" width="270" height="120" xlink:href="${data.signature.imageDataUrl}"/>`,
    );
  }

  if (data.signature) {
    p.push(
      text(856, 1500, fit(data.signature.signerName, 270, FS_SURVEY), {
        size: FS_SURVEY,
      }),
      text(856, 1518, fit(data.signature.signerRole, 270, FS_SURVEY), {
        size: FS_SURVEY,
      }),
    );
  }

  // ── 投诉热线 + 职员专用 ─────────────────────────────
  p.push(
    hline(CL, CR, Y_SURVEY_B, 1.4),
    text(
      CL + 8,
      1596,
      'Complaint Hotline 投诉热线: 0755-23822000 Ext.内线 11 (Mon - Fri 0900-1800) or 或 Email 电邮: complaint@seitopos.com',
      { size: 14.5, weight: 700, italic: true, fill: BLUE },
    ),
    hline(CL, CR, Y_COMPLAINT_B, 1.4),
    box(CL, Y_COMPLAINT_B, CR - CL, Y_OFFICE_B - Y_COMPLAINT_B),
    text(CL + 8, 1630, 'For Office Use Only 职员专用', {
      size: 13,
      weight: 700,
    }),
    hline(CL, CR, 1638, 0.9),
  );

  [
    ['Handled by:', CL + 8],
    ['Input by:', 361],
    ['Checked by:', 606],
    ['Reviewed by:', 834],
  ].forEach(([label, x]) => {
    p.push(
      text(x as number, 1662, label as string, { size: 13 }),
      writeLine(
        (x as number) + textWidth(label as string, 13) + 6,
        (x as number) + 230,
        1666,
      ),
    );
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${WIDTH}" height="${HEIGHT}" font-family="${FONT_STACK}">${p.join('')}</svg>`;
}
