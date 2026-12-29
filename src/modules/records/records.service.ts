import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessException,
  JobNotFoundException,
  JobNotOpenException,
  ModelNotFoundException,
  PartNotFoundException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { hktWallClock } from '../../common/legacy-time.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SrDocumentPhoneService } from '../delivery/sr-document-phone.service.js';
import type { PhoneFeeLine } from '../delivery/sr-document-phone.service.js';
import { GeofenceService } from '../geofence/geofence.service.js';
import type { RecordSubmitPayload } from './record-submit.schema.js';

export interface RecordSubmitResult {
  srNo: string;
  jobNo: string;
  pages: number;
  sizeBytes: number;
  generatedAt: string;
}

interface JobRow {
  job_number: string;
  client_code: string | null;
  act_staff: string | null;
  status: string | null;
}

const MIME_EXT = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
]);

/** 特别费用类别（App 小写）→ JPG 显示文案（繁体，与手机端单据一致） */
const FEE_LABELS: Record<string, string> = {
  non_ma_client: '非保養客戶費用',
  non_ma_time: '非保養時間費用',
  transport: '運輸費',
  loan: '借機費',
  misc: '其他',
};

const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

/**
 * `record.submit`：App 一次提交维修记录（multipart：payload + 签名 + 照片），
 * 服务端写旧表（桌面端可读）+ 新表 `li_app_sr_device`（App/JPG 读），
 * 然后生成手机端电子维修单 JPG。契约见 `docs/record-submit-contract.md`。
 */
@Injectable()
export class RecordsService {
  private readonly logger = new Logger(RecordsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly geofence: GeofenceService,
    private readonly documents: SrDocumentPhoneService,
  ) {}

  async submit(
    payload: RecordSubmitPayload,
    files: {
      signature?: Express.Multer.File[];
      photos?: Express.Multer.File[];
    },
    staffId: string,
  ): Promise<RecordSubmitResult> {
    const jobNo = payload.jobNo.trim();
    const feeLines = this.feeLines(payload);

    // 1. 幂等：同一 submissionId 直接返回上次结果（不重复写库/生成 SR）
    const existing = await this.prisma.appSrDocument.findUnique({
      where: { submissionId: payload.submissionId },
    });

    if (existing) {
      const srNo = existing.srNo.trim();

      if (!existing.imageUrl) {
        // 上次写库成功但出图失败：补生成一次
        const doc = await this.documents.generate(srNo, { fees: feeLines });
        await this.prisma.appSrDocument.update({
          where: { srNo },
          data: { pages: doc.pages },
        });

        return {
          srNo,
          jobNo,
          pages: doc.pages,
          sizeBytes: doc.sizeBytes,
          generatedAt: doc.generatedAt,
        };
      }

      return {
        srNo,
        jobNo,
        pages: existing.pages ?? 1,
        sizeBytes: existing.sizeBytes ?? 0,
        generatedAt: existing.generatedAt.toISOString(),
      };
    }

    // 2. 工单校验：存在、开放、指派给当前工号
    const [job] = await this.prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT btrim(job_number) AS job_number, btrim(client_code) AS client_code,
             btrim(act_staff) AS act_staff, status
      FROM li_job_order
      WHERE btrim(job_number) = ${jobNo}
      LIMIT 1
    `);

    if (!job) {
      throw new JobNotFoundException(jobNo);
    }

    if (job.status?.trim() !== 'O') {
      throw new JobNotOpenException(jobNo, job.status?.trim() ?? null);
    }

    if (job.act_staff?.trim() !== staffId) {
      throw new BusinessException(
        403,
        ErrorCode.FORBIDDEN,
        'Job is not assigned to you',
      );
    }

    // 3. 提交位置围栏（与到场同一套 100m 校验）
    await this.geofence.assertArrival(jobNo, job.client_code ?? '', {
      lat: payload.submitLocation.lat,
      lng: payload.submitLocation.lng,
      coordSystem: payload.submitLocation.coordSystem,
    });

    // 4. 签名 / 照片落盘（签名必填）
    const signatureFile = files.signature?.[0];

    if (!signatureFile) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'signature image is required',
      );
    }

    const allFiles = [signatureFile, ...(files.photos ?? [])];
    const totalBytes = allFiles.reduce((sum, file) => sum + file.size, 0);

    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new BusinessException(
        413,
        ErrorCode.FILE_TOO_LARGE,
        'Uploaded files exceed 50MB',
      );
    }

    const signatureUrl = await this.saveFile(signatureFile);
    const photoUrls = new Map<string, string>();

    for (const file of files.photos ?? []) {
      const url = await this.saveFile(file);
      photoUrls.set(file.originalname, url);
    }

    // 5. 型号 / 零件校验（旧表有外键）+ 零件单价（旧表快照）
    const modelCodes = [
      ...new Set(
        [
          ...payload.hardwares.map((hw) => hw.modelNo?.trim()),
          ...payload.collectedCustomerHardware.map((item) =>
            item.modelNo?.trim(),
          ),
        ].filter((code): code is string => !!code),
      ),
    ];
    const modelRows = modelCodes.length
      ? await this.prisma.$queryRaw<{ code: string }[]>(Prisma.sql`
          SELECT btrim(code) AS code
          FROM li_model
          WHERE btrim(code) IN (${Prisma.join(modelCodes)})
        `)
      : [];
    const knownModels = new Set(modelRows.map((row) => row.code));

    for (const code of modelCodes) {
      if (!knownModels.has(code)) {
        throw new ModelNotFoundException(code);
      }
    }

    const partCodes = [
      ...new Set(
        payload.hardwares.flatMap((hw) => hw.parts.map((part) => part.partNo)),
      ),
    ];
    const partRows = partCodes.length
      ? await this.prisma.$queryRaw<{ code: string; price: number | null }[]>(
          Prisma.sql`
            SELECT btrim(code) AS code, standard_selling_price AS price
            FROM li_part
            WHERE btrim(code) IN (${Prisma.join(partCodes)})
          `,
        )
      : [];
    const priceOf = new Map(partRows.map((row) => [row.code, row.price ?? 0]));

    for (const code of partCodes) {
      if (!priceOf.has(code)) {
        throw new PartNotFoundException(code);
      }
    }

    // 6. 事务：生成 SR 号 + 写旧表 + 写 li_app_sr_device + 签名 + 关单
    const submittedAt = new Date(payload.submittedAt);
    const startedAt = new Date(payload.startedAt);
    const partTotal = payload.hardwares.reduce(
      (sum, hw) =>
        sum +
        hw.parts.reduce(
          (parts, part) => parts + part.qty * (priceOf.get(part.partNo) ?? 0),
          0,
        ),
      0,
    );

    let srNo: string;

    try {
      srNo = await this.prisma.$transaction(async (tx) => {
        // 旧系统没有 SR 号序列表；与工单号一样用最大号 +1，锁只在本后端进程间生效。
        // TODO: 桌面端 li_generate_number 的规则确认后改为调用它（见 docs/legacy-todo.md）
        await tx.$executeRaw(Prisma.sql`
          SELECT pg_advisory_xact_lock(hashtext('li_service_record:SR'))
        `);

        const next = await tx.$queryRaw<{ next: number }[]>(Prisma.sql`
          SELECT COALESCE(max(right(btrim(sr_number), 6)::int), 0) + 1 AS next
          FROM li_service_record
          WHERE btrim(sr_number) ~ '^SR[0-9]{6}$'
        `);
        const number = `SR${String(next[0]?.next ?? 1).padStart(6, '0')}`;

        await tx.$executeRaw(Prisma.sql`
          INSERT INTO li_service_record (
            sr_number, job_number, client_code, handle_staff,
            arr_datetime, dept_datetime, create_datetime,
            charge_amt, part_total, dn_num, charge_type
          ) VALUES (
            ${number}, ${jobNo}, ${job.client_code},
            ${staffId},
            ${hktWallClock(startedAt)}, ${hktWallClock(submittedAt)},
            ${hktWallClock(submittedAt)},
            ${payload.total}, ${partTotal},
            ${payload.deliveryNoteNo?.trim() || null}, 'HR'
          )
        `);

        let line = 1;

        for (const hardware of payload.hardwares) {
          const code = `P${String(line).padStart(7, '0')}`;

          // 旧表：桌面客户端读；问题代码列留空（App 是自由文本）
          await tx.$executeRaw(Prisma.sql`
            INSERT INTO li_service_record_problem (
              sr_number, code, model_num, serial_num, remark, line
            ) VALUES (
              ${number}, ${code}, ${hardware.modelNo?.trim() || null},
              ${hardware.sn.trim()}, ${hardware.remark?.trim() || null}, ${line}
            )
          `);

          // 新表：App / JPG 读，存 5 个文本字段（含 solution）与照片引用
          await tx.appSrDevice.create({
            data: {
              srNo: number,
              line,
              localId: hardware.localId,
              modelNo: hardware.modelNo?.trim() || null,
              name: hardware.name?.trim() || null,
              sn: hardware.sn.trim(),
              ownership: hardware.ownership ?? null,
              finished: hardware.finished === true,
              problem: hardware.problem?.trim() || null,
              problemSet: hardware.problemSet?.trim() || null,
              problemCause: hardware.problemCause?.trim() || null,
              solution: hardware.solution?.trim() || null,
              remark: hardware.remark?.trim() || null,
              note: hardware.note?.trim() || null,
              photos: this.photoRefs(hardware, photoUrls),
            },
          });

          let partLine = 1;

          for (const part of hardware.parts) {
            const price = priceOf.get(part.partNo) ?? 0;

            await tx.$executeRaw(Prisma.sql`
              INSERT INTO li_service_record_part (
                sr_number, code, model_num, serial_num, part_code, qty, price, line
              ) VALUES (
                ${number}, ${String(partLine).padStart(8, '0')},
                ${hardware.modelNo?.trim() || null}, ${hardware.sn.trim()},
                ${part.partNo}, ${part.qty}, ${price}, ${partLine}
              )
            `);
            partLine += 1;
          }

          let lendLine = 1;

          for (const lend of hardware.lends) {
            const lendCode = `L${String(lendLine).padStart(7, '0')}`;

            await tx.$executeRaw(Prisma.sql`
              INSERT INTO li_service_record_onloan_lend (
                sr_number, code, model_num, serial_num, line
              ) VALUES (
                ${number}, ${lendCode}, ${hardware.modelNo?.trim() || null},
                ${hardware.sn.trim()}, ${lendLine}
              )
            `);

            if (lend.returnedAt) {
              await tx.$executeRaw(Prisma.sql`
                INSERT INTO li_service_record_onloan_ret (
                  sr_number, code, model_num, serial_num, line
                ) VALUES (
                  ${number}, ${lendCode}, ${hardware.modelNo?.trim() || null},
                  ${hardware.sn.trim()}, ${lendLine}
                )
              `);
            }

            lendLine += 1;
          }

          line += 1;
        }

        // 收回客人機器（PRD 5.7）：写旧表 li_service_record_inhouse_col
        let inhouseLine = 1;

        for (const item of payload.collectedCustomerHardware) {
          await tx.$executeRaw(Prisma.sql`
            INSERT INTO li_service_record_inhouse_col (
              sr_number, code, model_num, serial_num, remark, line
            ) VALUES (
              ${number}, ${`I${String(inhouseLine).padStart(7, '0')}`},
              ${item.modelNo?.trim() || null}, ${item.sn.trim()},
              ${item.note?.trim() || null}, ${inhouseLine}
            )
          `);
          inhouseLine += 1;
        }

        await tx.appSignature.upsert({
          where: { srNo: number },
          create: {
            srNo: number,
            signerName: payload.signature.signeeName.trim(),
            signerRole: payload.signature.signeeRole.trim(),
            imageUrl: signatureUrl,
            staffCode: staffId,
            lat: payload.submitLocation.lat,
            lng: payload.submitLocation.lng,
            signedAt: submittedAt,
          },
          update: {
            signerName: payload.signature.signeeName.trim(),
            signerRole: payload.signature.signeeRole.trim(),
            imageUrl: signatureUrl,
            staffCode: staffId,
            lat: payload.submitLocation.lat,
            lng: payload.submitLocation.lng,
            signedAt: submittedAt,
          },
        });

        // 占位文档行：submissionId 与 SR 同事务落库，出图失败后重试可识别
        await tx.appSrDocument.create({
          data: {
            srNo: number,
            imageUrl: '',
            submissionId: payload.submissionId,
          },
        });

        // 关单：旧表状态 C + 负责人进度 COMPLETED + 删草稿（PRD 6.3）
        await tx.$executeRaw(Prisma.sql`
          UPDATE li_job_order
          SET status = 'C',
              last_modify_by = ${staffId},
              closed_by = ${staffId},
              closed_on = timezone('Asia/Hong_Kong', now())
          WHERE btrim(job_number) = ${jobNo}
        `);

        await tx.appJobStaffStatus.upsert({
          where: { jobNumber: jobNo },
          create: { jobNumber: jobNo, staffCode: staffId, status: 'COMPLETED' },
          update: { status: 'COMPLETED' },
        });

        await tx.appJobDraft.deleteMany({ where: { jobNumber: jobNo } });

        return number;
      });
    } catch (error) {
      // 并发重复提交：另一个请求已写入同一 submissionId → 返回它的结果
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const document = await this.prisma.appSrDocument.findUnique({
          where: { submissionId: payload.submissionId },
        });

        if (document) {
          return {
            srNo: document.srNo.trim(),
            jobNo,
            pages: document.pages ?? 1,
            sizeBytes: document.sizeBytes ?? 0,
            generatedAt: document.generatedAt.toISOString(),
          };
        }
      }

      throw error;
    }

    // 7. 出图（特别费用只在本次渲染使用，不落库）
    const document = await this.documents.generate(srNo, { fees: feeLines });

    await this.prisma.appSrDocument.update({
      where: { srNo },
      data: { pages: document.pages },
    });

    this.logger.log(
      `record.submit ${jobNo} → ${srNo} (${document.pages} page(s))`,
    );

    return {
      srNo,
      jobNo,
      pages: document.pages,
      sizeBytes: document.sizeBytes,
      generatedAt: document.generatedAt,
    };
  }

  /** App 的特别费用（不落库，只在 JPG 显示） */
  private feeLines(payload: RecordSubmitPayload): PhoneFeeLine[] {
    return payload.fees.map((fee) => ({
      label: FEE_LABELS[fee.category] ?? fee.category,
      detail: null,
      qty: null,
      unitPrice: null,
      amount: fee.amount,
      currency: 'CNY',
    }));
  }

  /** 把 payload 里的 photoId 映射成已上传文件的 URL */
  private photoRefs(
    hardware: RecordSubmitPayload['hardwares'][number],
    photoUrls: Map<string, string>,
  ): Record<string, Array<{ photoId: string; imageUrl: string }>> {
    const group = (refs: Array<{ photoId: string }>) =>
      refs.map((ref) => {
        const imageUrl = photoUrls.get(ref.photoId);

        if (!imageUrl) {
          throw new BusinessException(
            400,
            ErrorCode.VALIDATION_FAILED,
            `photo file missing: ${ref.photoId}`,
          );
        }

        return { photoId: ref.photoId, imageUrl };
      });

    return {
      machine: group(hardware.photos.machine),
      before: group(hardware.photos.before),
      after: group(hardware.photos.after),
      note: group(hardware.photos.note),
    };
  }

  private async saveFile(file: Express.Multer.File): Promise<string> {
    const ext = MIME_EXT.get(file.mimetype);

    if (!ext) {
      throw new BusinessException(
        415,
        ErrorCode.UNSUPPORTED_MEDIA_TYPE,
        'Only png/jpeg/webp images are supported',
      );
    }

    const dir =
      this.config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');
    const name = `${randomUUID()}${ext}`;

    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, name), file.buffer);

    return `/uploads/${name}`;
  }
}
