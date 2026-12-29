import { z } from 'zod';

/** 照片引用：文件随 multipart 上传，文件名 = photoId */
const photoRefSchema = z.object({
  photoId: z.string().min(1).max(64),
});

const photosSchema = z.object({
  machine: z.array(photoRefSchema).default([]),
  before: z.array(photoRefSchema).default([]),
  after: z.array(photoRefSchema).default([]),
  note: z.array(photoRefSchema).default([]),
});

const partSchema = z.object({
  partNo: z.string().min(1).max(16),
  nameZh: z.string().max(200).optional().nullable(),
  nameEn: z.string().max(200).optional().nullable(),
  qty: z.number().int().positive(),
});

/** 借机：PRD 未要求日期/备注，后端只写旧表 model/sn，其余字段接收后丢弃 */
const lendSchema = z.object({
  lendId: z.string().max(64).optional(),
  lentAt: z.iso.datetime({ offset: true }).optional(),
  expectedReturnAt: z.iso.datetime({ offset: true }).optional().nullable(),
  returnedAt: z.iso.datetime({ offset: true }).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

const hardwareSchema = z.object({
  localId: z.string().min(1).max(64),
  sn: z.string().min(1).max(100),
  modelNo: z.string().max(32).optional().nullable(),
  name: z.string().max(100).optional().nullable(),
  ownership: z.enum(['customer', 'seito']).optional(),
  finished: z.boolean().optional(),
  photos: photosSchema.default({
    machine: [],
    before: [],
    after: [],
    note: [],
  }),
  problem: z.string().max(2000).optional().nullable(),
  problemSet: z.string().max(2000).optional().nullable(),
  problemCause: z.string().max(2000).optional().nullable(),
  solution: z.string().max(2000).optional().nullable(),
  remark: z.string().max(2000).optional().nullable(),
  note: z.string().max(2000).optional().nullable(),
  parts: z.array(partSchema).default([]),
  lends: z.array(lendSchema).default([]),
});

/** 收回客人機器（PRD 5.7）：写旧表 li_service_record_inhouse_col */
const inhouseCollectionSchema = z.object({
  modelNo: z.string().max(32).optional().nullable(),
  sn: z.string().min(1).max(100),
  note: z.string().max(2000).optional().nullable(),
});

const feeSchema = z.object({
  feeId: z.string().max(64).optional(),
  category: z.enum([
    'non_ma_client',
    'non_ma_time',
    'transport',
    'loan',
    'misc',
  ]),
  amount: z.number().nonnegative(),
});

/** `record.submit` 的 payload（multipart 里的 `payload` 字段，JSON 字符串） */
export const recordSubmitSchema = z.object({
  submissionId: z.uuid(),
  jobNo: z.string().min(1).max(10),
  startedAt: z.iso.datetime({ offset: true }),
  submittedAt: z.iso.datetime({ offset: true }),
  submitLocation: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    coordSystem: z.enum(['WGS84', 'GCJ02']).default('WGS84'),
  }),
  deliveryNoteNo: z.string().max(50).optional().nullable(),
  total: z.number().nonnegative(),
  hardwares: z.array(hardwareSchema).min(1),
  fees: z.array(feeSchema).default([]),
  /** 收回客人機器：每台一条，随单写旧表 inhouse_col */
  collectedCustomerHardware: z.array(inhouseCollectionSchema).default([]),
  signature: z.object({
    signeeName: z.string().min(1).max(100),
    signeeRole: z.string().min(1).max(100),
  }),
});

export type RecordSubmitPayload = z.infer<typeof recordSubmitSchema>;
export type RecordSubmitHardware = z.infer<typeof hardwareSchema>;
