import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ServiceRecordNotFoundException } from '../../common/http/business.exception.js';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';

export interface SrDocumentResult {
  srNo: string;
  sizeBytes: number;
  generatedAt: string;
}

interface PartRow {
  part_code: string | null;
  part_name: string | null;
  qty: number | null;
  price: number | null;
  model: string | null;
  sn: string | null;
}

interface AmountRow {
  charge_amt: number | null;
  part_total: number | null;
  charge_hours: number | null;
}

interface HeaderRow {
  sr_number: string;
  job_number: string | null;
  client_name: string | null;
  office_name: string | null;
  handle_staff: string | null;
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

interface DocData {
  srNo: string;
  jobNo: string | null;
  clientName: string | null;
  staffId: string | null;
  arrivedAt: string | null;
  departedAt: string | null;
  devices: {
    model: string | null;
    sn: string;
    problem: string | null;
    problemSet: string | null;
    problemCause: string | null;
    solution: string | null;
    remark: string | null;
  }[];
  parts: PartRow[];
  fees: { type: string; price: number; currency: string; remark: string | null }[];
  signature: {
    signerName: string;
    signerRole: string;
    imageDataUrl: string | null;
  } | null;
  chargeAmt: number | null;
}

const WIDTH = 1240;
const MARGIN = 40;

const FEE_LABELS: Record<string, string> = {
  NON_MA_CLIENT: '非保養客戶費用',
  NON_MA_TIME: '非保養時間費用',
  TRANSPORT: '運輸費',
  LOAN: '借機費',
  OTHER: '其他',
};

function esc(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncate(value: string | null | undefined, max: number): string {
  const text = value ?? '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function formatHkt(value: Date | null): string | null {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value);
}

function money(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toFixed(2);
}

/**
 * SR 电子工单 JPG 渲染（PRD P24）：SVG 模板 → sharp → JPEG。
 * 文件存私有目录（SR_DOCUMENT_DIR，默认 <repo>/private/sr-docs），
 * 记录写入 li_app_sr_document；同一 SR 重复生成会覆盖文件与记录。
 */
@Injectable()
export class SrDocumentService {
  private readonly logger = new Logger(SrDocumentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async generate(srNo: string): Promise<SrDocumentResult> {
    const number = srNo.trim();

    const [headers, devices, parts, amounts, fees, signature] = await Promise.all([
      this.prisma.$queryRaw<HeaderRow[]>(Prisma.sql`
        SELECT btrim(sr.sr_number) AS sr_number, btrim(sr.job_number) AS job_number,
               c.name1 AS client_name, oc.name1 AS office_name,
               btrim(sr.handle_staff) AS handle_staff,
               sr.arr_datetime, sr.dept_datetime, sr.charge_amt
        FROM li_service_record sr
        LEFT JOIN li_client c ON c.code = sr.client_code
        LEFT JOIN li_client oc ON oc.code = c.office_code
        WHERE btrim(sr.sr_number) = ${number}
        LIMIT 1
      `),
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
        SELECT btrim(p.part_code) AS part_code,
               coalesce(pt.desc1, '') AS part_name,
               p.qty, p.price,
               btrim(coalesce(p.model_num, '')) AS model,
               btrim(coalesce(p.serial_num, '')) AS sn
        FROM li_service_record_part p
        LEFT JOIN li_part pt ON pt.code = p.part_code
        WHERE btrim(p.sr_number) = ${number}
        ORDER BY p.line NULLS LAST, p.code
      `),
      this.prisma.$queryRaw<AmountRow[]>(Prisma.sql`
        SELECT charge_amt, part_total, charge_hours
        FROM li_service_record WHERE btrim(sr_number) = ${number} LIMIT 1
      `),
      this.prisma.appSrFee.findMany({ where: { srNo: number } }),
      this.prisma.appSignature.findUnique({ where: { srNo: number } }),
    ]);

    const header = headers[0];

    if (!header) {
      throw new ServiceRecordNotFoundException(number);
    }

    const signatureImage = signature?.imageUrl
      ? await this.readSignature(signature.imageUrl)
      : null;

    const data: DocData = {
      srNo: number,
      jobNo: header.job_number || null,
      clientName: header.client_name ?? header.office_name,
      staffId: header.handle_staff,
      arrivedAt: formatHkt(header.arr_datetime),
      departedAt: formatHkt(header.dept_datetime),
      devices: devices.map((device) => ({
        model: device.model_num,
        sn: device.sn ?? '',
        problem: device.problem,
        problemSet: device.problem_set,
        problemCause: device.problem_cause,
        solution: null,
        remark: device.remark,
      })),
      parts,
      fees: fees.map((fee) => ({
        type: fee.type,
        price: Number(fee.price),
        currency: fee.currency,
        remark: fee.remark,
      })),
      signature: signature
        ? {
            signerName: signature.signerName,
            signerRole: signature.signerRole,
            imageDataUrl: signatureImage,
          }
        : null,
      chargeAmt: header.charge_amt ?? amounts[0]?.charge_amt ?? null,
    };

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

    this.logger.log(`SR document generated: ${number} (${jpeg.byteLength} bytes)`);

    return {
      srNo: number,
      sizeBytes: jpeg.byteLength,
      generatedAt: generatedAt.toISOString(),
    };
  }

  /** 签名图（/uploads/... 公开路径）→ data URI，嵌进 SVG */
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

/** 按 PRD P24 的紧凑版面生成 SVG（表头 / 设备卡片 / 零件表 / 费用 / 签署） */
export function buildSvg(data: DocData): string {
  const parts: string[] = [];
  let y = MARGIN;

  parts.push(
    `<rect width="${WIDTH}" height="100%" fill="#ffffff"/>`,
    `<text x="${MARGIN}" y="${y + 26}" font-size="26" font-weight="700" fill="#0f3557">Seito Licence 電子維修單</text>`,
    `<text x="${WIDTH - MARGIN}" y="${y + 26}" font-size="20" font-weight="600" fill="#0f3557" text-anchor="end">${esc(data.srNo)}</text>`,
  );
  y += 52;

  // 这里只拼原始文本，统一由下面的 map(esc) 转义一次
  const headerLine = [
    `客戶：${truncate(data.clientName, 28)}`,
    `工單：${data.jobNo ?? '—'}`,
    `到場：${data.arrivedAt ?? '—'}`,
    `離場：${data.departedAt ?? '—'}`,
    `負責員工：${data.staffId ?? '—'}`,
  ];
  parts.push(
    `<text x="${MARGIN}" y="${y}" font-size="15" fill="#333">${headerLine.map(esc).join('　　')}</text>`,
    `<line x1="${MARGIN}" y1="${y + 12}" x2="${WIDTH - MARGIN}" y2="${y + 12}" stroke="#0f3557" stroke-width="2"/>`,
  );
  y += 36;

  const deviceHeight = 132;

  data.devices.forEach((device, index) => {
    parts.push(
      `<rect x="${MARGIN}" y="${y}" width="${WIDTH - MARGIN * 2}" height="${deviceHeight}" fill="#f7f9fb" stroke="#c9d6e2"/>`,
      `<text x="${MARGIN + 16}" y="${y + 24}" font-size="15" font-weight="600" fill="#0f3557">設備 ${index + 1}：${esc(truncate(device.model, 24))}　SN：${esc(device.sn || '—')}</text>`,
    );

    const fields: [string, string | null][] = [
      ['Problem', device.problem],
      ['Problem set', device.problemSet],
      ['Problem cause', device.problemCause],
      ['Solution', device.solution],
      ['Remark', device.remark],
    ];

    fields.forEach(([label, value], fieldIndex) => {
      const col = fieldIndex % 2;
      const row = Math.floor(fieldIndex / 2);
      const x = MARGIN + 16 + col * ((WIDTH - MARGIN * 2) / 2);
      const fy = y + 52 + row * 26;
      parts.push(
        `<text x="${x}" y="${fy}" font-size="13" fill="#666">${esc(label)}：</text>`,
        `<text x="${x + 96}" y="${fy}" font-size="13" fill="#111">${esc(truncate(value ?? '—', 32))}</text>`,
      );
    });

    y += deviceHeight + 12;
  });

  if (data.parts.length > 0) {
    y += 6;
    parts.push(
      `<text x="${MARGIN}" y="${y}" font-size="15" font-weight="600" fill="#0f3557">零件</text>`,
    );
    y += 30;
    parts.push(
      `<text x="${MARGIN}" y="${y}" font-size="13" fill="#666">零件編號</text>`,
      `<text x="${MARGIN + 160}" y="${y}" font-size="13" fill="#666">名稱</text>`,
      `<text x="${MARGIN + 520}" y="${y}" font-size="13" fill="#666">型號</text>`,
      `<text x="${MARGIN + 700}" y="${y}" font-size="13" fill="#666">SN</text>`,
      `<text x="${MARGIN + 900}" y="${y}" font-size="13" fill="#666">數量</text>`,
      `<text x="${WIDTH - MARGIN}" y="${y}" font-size="13" fill="#666" text-anchor="end">金額</text>`,
    );
    y += 8;

    data.parts.forEach((part) => {
      y += 24;
      parts.push(
        `<text x="${MARGIN}" y="${y}" font-size="13" fill="#111">${esc(truncate(part.part_code, 18))}</text>`,
        `<text x="${MARGIN + 160}" y="${y}" font-size="13" fill="#111">${esc(truncate(part.part_name, 36))}</text>`,
        `<text x="${MARGIN + 520}" y="${y}" font-size="13" fill="#111">${esc(truncate(part.model, 18))}</text>`,
        `<text x="${MARGIN + 700}" y="${y}" font-size="13" fill="#111">${esc(truncate(part.sn, 16))}</text>`,
        `<text x="${MARGIN + 900}" y="${y}" font-size="13" fill="#111">${part.qty ?? 0}</text>`,
        `<text x="${WIDTH - MARGIN}" y="${y}" font-size="13" fill="#111" text-anchor="end">${money((part.qty ?? 0) * (part.price ?? 0))}</text>`,
      );
    });
  }

  if (data.fees.length > 0) {
    y += 40;
    parts.push(
      `<text x="${MARGIN}" y="${y}" font-size="15" font-weight="600" fill="#0f3557">特別費用</text>`,
    );
    data.fees.forEach((fee, index) => {
      const label = FEE_LABELS[fee.type] ?? fee.type;
      parts.push(
        `<text x="${MARGIN}" y="${y + 22 + index * 22}" font-size="13" fill="#111">${esc(label)}：${fee.price.toFixed(2)} ${esc(fee.currency)}${fee.remark ? `（${esc(truncate(fee.remark, 24))}）` : ''}</text>`,
      );
    });
    y += 22 + data.fees.length * 22;
  }

  // 表尾：签署区
  y += 24;
  parts.push(
    `<line x1="${MARGIN}" y1="${y}" x2="${WIDTH - MARGIN}" y2="${y}" stroke="#c9d6e2"/>`,
  );
  y += 26;
  parts.push(
    `<text x="${MARGIN}" y="${y}" font-size="14" fill="#333">應收總額：HK$ ${money(data.chargeAmt)}</text>`,
  );

  if (data.signature) {
    parts.push(
      `<text x="${MARGIN}" y="${y + 28}" font-size="14" fill="#333">負責人：${esc(data.signature.signerName)}　崗位：${esc(data.signature.signerRole)}</text>`,
    );

    if (data.signature.imageDataUrl) {
      parts.push(
        `<image x="${WIDTH - MARGIN - 260}" y="${y - 10}" width="260" height="90" xlink:href="${data.signature.imageDataUrl}"/>`,
      );
    }
    y += 110;
  } else {
    parts.push(
      `<text x="${MARGIN}" y="${y + 28}" font-size="14" fill="#999">負責人簽署：—</text>`,
    );
    y += 60;
  }

  const height = y + 40;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${WIDTH}" height="${height}" font-family="PingFang TC, Noto Sans CJK TC, Noto Sans CJK SC, Microsoft JhengHei, sans-serif">${parts.join('')}</svg>`;
}
