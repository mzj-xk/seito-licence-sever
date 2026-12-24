import { describe, expect, it } from 'vitest';
import { buildSvg } from './sr-document.service.js';

const data = {
  srNo: 'SR999001',
  jobNo: '2612-00001',
  clientName: '海底捞集团',
  staffId: '0001234',
  arrivedAt: '2026-12-24 10:00',
  departedAt: '2026-12-24 11:30',
  devices: [
    {
      model: 'I1118',
      sn: 'F6KA08010020',
      problem: 'Network cable problem',
      problemSet: 'Cabling Problem',
      problemCause: 'Cause not confirm',
      solution: null,
      remark: '更換打印頭後測試正常',
    },
  ],
  parts: [
    {
      part_code: '40N7344',
      part_name: 'IBM Cutter',
      qty: 1,
      price: 1215,
      model: 'I1118',
      sn: 'F6KA08010020',
    },
  ],
  fees: [
    { type: 'TRANSPORT', price: 300, currency: 'HKD', remark: '來回運輸' },
  ],
  signature: null,
  chargeAmt: 2900,
};

describe('buildSvg', () => {
  it('包含表头、设备、零件、费用与总额', () => {
    const svg = buildSvg(data);

    expect(svg).toContain('SR999001');
    expect(svg).toContain('海底捞集团');
    expect(svg).toContain('F6KA08010020');
    expect(svg).toContain('Network cable problem');
    expect(svg).toContain('40N7344');
    expect(svg).toContain('運輸費');
    expect(svg).toContain('2900.00');
    expect(svg).toContain('負責人簽署：—');
  });

  it('XML 特殊字符被转义', () => {
    const svg = buildSvg({
      ...data,
      clientName: 'A & B <Test>',
    });

    expect(svg).toContain('A &amp; B &lt;Test&gt;');
  });

  it('没有签名时不渲染图片节点', () => {
    const svg = buildSvg(data);

    expect(svg).not.toContain('<image');
  });
});
