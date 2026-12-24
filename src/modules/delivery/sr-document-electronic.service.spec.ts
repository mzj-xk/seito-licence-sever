import { describe, expect, it } from 'vitest';
import {
  blankDocument,
  buildSvg,
  type DocData,
} from './sr-document-electronic.service.js';

const data: DocData = {
  srNo: 'SR999001',
  jobNo: '2612-00001',
  clientName: '海底捞集团',
  district: 'SW',
  dateText: '2026-12-24',
  arrival: '2026-12-24 10:00',
  departure: '2026-12-24 11:30',
  loanOut: [
    {
      model_num: 'I1118',
      serial_num: 'F6KA08010020',
      position: '廳面',
      extra: 'EQ0001',
    },
  ],
  loanReturn: [],
  collected: [],
  returned: [],
  dnNo: 'SD254651',
  paid: true,
  problems: ['F6KA08010020：Network cable problem / Cabling Problem'],
  parts: [
    {
      part_code: '40N7344',
      part_name: 'IBM Cutter',
      model: 'I1118',
      sn: 'F6KA08010020',
      qty: 1,
      price: 1215,
      human_damage: true,
    },
  ],
  signature: null,
  total: 2900,
};

describe('buildSvg（电子维修单版面，当前与纸质单一致）', () => {
  it('包含纸质单各区块标题与数据', () => {
    const svg = buildSvg(data);

    expect(svg).toContain('Service Record 上门维修检查服务记录');
    expect(svg).toContain('深圳世通电脑有限公司');
    expect(svg).toContain('Client Name');
    expect(svg).toContain('世通机器');
    expect(svg).toContain('客户机器');
    expect(svg).toContain('Problem(s)');
    expect(svg).toContain('Solution(s)');
    expect(svg).toContain('Parts,Consumables and/or Labour Charges');
    expect(svg).toContain('For Customer Use Only 客户专用');
    expect(svg).toContain('Complaint Hotline');
    expect(svg).toContain('For Office Use Only 职员专用');

    expect(svg).toContain('SR999001');
    expect(svg).toContain('2612-00001');
    expect(svg).toContain('海底捞集团');
    expect(svg).toContain('F6KA08010020');
    expect(svg).toContain('1215.00');
    expect(svg).toContain('2900.00');
    expect(svg).toContain('SD254651');
  });

  it('机器表按「暫借 / 收回 / 取走維修 / 送回」四类分别渲染', () => {
    const svg = buildSvg({
      ...data,
      loanReturn: [
        {
          model_num: 'S1177',
          serial_num: 'FLUF285092',
          position: '廚房',
          extra: 'EQ0002',
        },
      ],
      collected: [
        {
          model_num: 'I1118',
          serial_num: 'F6KA08010020',
          position: '廳面',
          extra: 'IH0001',
        },
      ],
      returned: [
        {
          model_num: 'S1177',
          serial_num: 'FLUF285092',
          position: '廚房',
          extra: 'IH0002',
        },
      ],
    });

    expect(svg).toContain('暂借');
    expect(svg).toContain('On-Loan');
    expect(svg).toContain('EQ0001');
    expect(svg).toContain('EQ0002');
    expect(svg).toContain('IH0001');
    expect(svg).toContain('IH0002');
  });

  it('SR 号红色渲染，Ref / Job No 标签左对齐（Job No 为空也对齐）', () => {
    const svg = buildSvg({ ...data, jobNo: null });

    expect(svg).toMatch(/<tspan[^>]*fill="#c62828"[^>]*>SR999001<\/tspan>/);

    const refX = svg.match(/<text x="([\d.]+)" y="181"[^>]*>Ref/)?.[1];
    const jobX = svg.match(/<text x="([\d.]+)" y="212"[^>]*>Job No/)?.[1];

    expect(refX).toBeDefined();
    expect(jobX).toBe(refX);
  });

  it('三色印刷：左上角热线与网址用蓝色，世通为手写 logo 路径', () => {
    const svg = buildSvg(data);

    expect(svg).toMatch(/fill="#2f6fb5"[^>]*>销售热线/);
    expect(svg).toMatch(/fill="#2f6fb5"[^>]*>维修热线/);
    expect(svg).toMatch(/fill="#2f6fb5"[^>]*>seito\.com\.hk\/sc/);
    expect(svg).toMatch(/fill="#2f6fb5"[^>]*>Complaint Hotline/);
    expect(svg).toContain('skewX(-8)');
  });

  it('客户资料栏不画竖分隔线（纸质单只有横线）', () => {
    const svg = buildSvg(blankDocument('SR999001'));

    expect(svg).not.toContain('<line x1="493"');
    expect(svg).not.toContain('<line x1="732"');
  });

  it('空白模板只保留 SR 单号', () => {
    const svg = buildSvg(blankDocument('SR999001'));

    expect(svg).toContain('SR999001');
    expect(svg).not.toContain('2900.00');
    expect(svg).not.toContain('SD254651');
    expect(svg).not.toContain('海底捞集团');
  });

  it('XML 特殊字符被转义一次', () => {
    const svg = buildSvg({ ...data, clientName: 'A & B <Test>' });

    expect(svg).toContain('A &amp; B &lt;Test&gt;');
    expect(svg).not.toContain('&amp;amp;');
  });

  it('有签名时渲染图片节点', () => {
    const svg = buildSvg({
      ...data,
      signature: {
        signerName: '陳先生',
        signerRole: '店長',
        imageDataUrl: 'data:image/png;base64,abc',
      },
    });

    expect(svg).toContain('<image');
    expect(svg).toContain('陳先生');
  });
});
