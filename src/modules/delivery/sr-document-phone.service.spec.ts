import { describe, expect, it } from 'vitest';
import {
  blankPhoneDocument,
  buildPages,
  type PhoneDevice,
  type PhoneDocData,
} from './sr-document-phone.service.js';

const device: PhoneDevice = {
  model: 'I1118',
  sn: 'F6KA08010020',
  problem: '打印模糊',
  problemSet: '打印机问题',
  problemCause: '其他',
  solution: null,
  remark: '调整托架后正常',
};

const data: PhoneDocData = {
  srNo: 'SR300011',
  clientName: '海底捞集团',
  dateText: '2026-12-24',
  weekday: '星期四',
  arrival: '2026-12-24 10:00',
  departure: '2026-12-24 11:30',
  staffName: '陈师傅',
  devices: [device],
  fees: [
    {
      label: 'IBM Cutter',
      detail: 'I1118 / F6KA08010020',
      qty: 1,
      unitPrice: 1215,
      amount: 1215,
      currency: 'CNY',
    },
    {
      label: '運輸費',
      detail: '来回',
      qty: null,
      unitPrice: null,
      amount: 300,
      currency: 'HKD',
    },
  ],
  total: 2900,
  signature: {
    name: '陈先生',
    role: '店长',
    imageDataUrl: 'data:image/png;base64,abc',
  },
};

describe('buildPages（电子维修单 PRD 6.4）', () => {
  it('表头包含标题、单号、客户、日期星期、到场/离场时间与负责员工', () => {
    const [svg] = buildPages(data);

    expect(svg).toContain('Seito Licence 電子維修單');
    expect(svg).toContain('SR300011');
    expect(svg).toContain('海底捞集团');
    expect(svg).toContain('2026-12-24');
    expect(svg).toContain('星期四');
    expect(svg).toContain('>10:00</text>');
    expect(svg).toContain('>11:30</text>');
    expect(svg).toContain('陈师傅');
  });

  it('设备区块包含型号、SN 和 5 个问题字段，不渲染相片', () => {
    const [svg] = buildPages({ ...data, signature: null });

    expect(svg).toContain('I1118');
    expect(svg).toContain('SN F6KA08010020');
    ['問題', '問題分類', '問題原因', '解決方案', '備註'].forEach((label) => {
      expect(svg).toContain(`>${label}</text>`);
    });
    expect(svg).toContain('打印模糊');
    expect(svg).toContain('打印机问题');
    expect(svg).toContain('调整托架后正常');
    expect(svg).not.toContain('<image');
  });

  it('设备区块显示 Solution 内容（App 提交的 5 个字段完整）', () => {
    const [svg] = buildPages({
      ...data,
      signature: null,
      devices: [{ ...device, solution: '更換電源板，重新測試正常' }],
    });

    expect(svg).toContain('更換電源板，重新測試正常');
  });

  it('表尾包含费用明细、合计与签署信息', () => {
    const [svg] = buildPages(data);

    expect(svg).toContain('維修費用明細');
    expect(svg).toContain('IBM Cutter');
    expect(svg).toContain('運輸費');
    expect(svg).toContain('合計 RMB');
    expect(svg).toContain('2900.00');
    expect(svg).toContain('陈先生');
    expect(svg).toContain('店长');
    expect(svg).toContain('第 1/1 頁');
  });

  it('有签名图片时嵌入 <image>', () => {
    const [svg] = buildPages(data);

    expect(svg).toContain('<image');
  });

  it('设备过多时自动分页，费用表尾只出现在最后一页', () => {
    const devices = Array.from({ length: 12 }, (_, index) => ({
      ...device,
      sn: `SN${index}`,
    }));
    const pages = buildPages({ ...data, devices });

    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((svg, index) => {
      expect(svg).toContain(`第 ${index + 1}/${pages.length} 頁`);
    });
    expect(pages[0]).not.toContain('維修費用明細');
    expect(pages[pages.length - 1]).toContain('維修費用明細');
  });

  it('空白模板只有表头/表尾与占位符', () => {
    const [svg] = buildPages(blankPhoneDocument('SR999001'));

    expect(svg).toContain('Seito Licence 電子維修單');
    expect(svg).toContain('SR999001');
    expect(svg).toContain('暫無設備記錄');
    expect(svg).toContain('第 1/1 頁');
  });
});
