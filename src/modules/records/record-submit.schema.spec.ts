import { describe, expect, it } from 'vitest';
import { recordSubmitSchema } from './record-submit.schema.js';

const example = {
  submissionId: '8f0d5b0e-1234-4abc-9def-0123456789ab',
  jobNo: '2612-01017',
  startedAt: '2026-12-23T09:12:33+08:00',
  submittedAt: '2026-12-23T11:47:05+08:00',
  submitLocation: { lat: 22.2989, lng: 114.1723, coordSystem: 'WGS84' },
  deliveryNoteNo: 'DN-2026-0042',
  total: 230,
  hardwares: [
    {
      localId: 'hw-8f3a1c2e',
      sn: 'PP975500W003260043',
      modelNo: 'PP-9755W',
      name: '輕觸電腦',
      ownership: 'customer',
      finished: true,
      photos: {
        machine: [{ photoId: 'ph-m1' }],
        before: [{ photoId: 'ph-b1' }],
        after: [{ photoId: 'ph-a1' }, { photoId: 'ph-a2' }],
        note: [],
      },
      problem: '開機無顯示，電源燈不亮',
      problemSet: '電源問題',
      problemCause: '電源板電容老化',
      solution: '更換電源板，重新測試正常',
      remark: '客戶要求加急處理',
      note: '機身有明顯刮痕（備註相片）',
      parts: [{ partNo: 'PWR-BD-9755', nameZh: '電源板', qty: 1 }],
      lends: [],
    },
  ],
  fees: [
    { feeId: 'fee-01', category: 'transport', amount: 150 },
    { feeId: 'fee-02', category: 'misc', amount: 80 },
  ],
  collectedCustomerHardware: [
    { modelNo: 'I1139', sn: 'CUST-SN-001', note: '客機取回' },
  ],
  signature: { signeeName: '陳大文', signeeRole: '店長' },
};

describe('recordSubmitSchema', () => {
  it('接受 App 的示例 payload', () => {
    const parsed = recordSubmitSchema.safeParse(example);

    expect(parsed.success).toBe(true);

    if (parsed.success) {
      expect(parsed.data.hardwares).toHaveLength(1);
      expect(parsed.data.hardwares[0]?.solution).toContain('更換電源板');
      expect(parsed.data.fees).toHaveLength(2);
      expect(parsed.data.collectedCustomerHardware).toHaveLength(1);
    }
  });

  it('缺少 submissionId / 费用类别非法时拒绝', () => {
    expect(
      recordSubmitSchema.safeParse({ ...example, submissionId: undefined })
        .success,
    ).toBe(false);

    expect(
      recordSubmitSchema.safeParse({
        ...example,
        fees: [{ category: 'unknown', amount: 1 }],
      }).success,
    ).toBe(false);
  });

  it('收回客人機器缺少 sn 时拒绝', () => {
    expect(
      recordSubmitSchema.safeParse({
        ...example,
        collectedCustomerHardware: [{ modelNo: 'I1139' }],
      }).success,
    ).toBe(false);
  });

  it('hardwares 为空时拒绝', () => {
    expect(
      recordSubmitSchema.safeParse({ ...example, hardwares: [] }).success,
    ).toBe(false);
  });
});
