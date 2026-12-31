import { describe, expect, it } from 'vitest';
import { pushTargets } from './jobs-db-events.service.js';

describe('pushTargets', () => {
  it('去重、过滤空工号、跳过前台', () => {
    expect(
      pushTargets(
        ['0001018', '0001018', null, undefined, '0001234'],
        (id) => id === '0001018',
      ),
    ).toEqual(['0001234']);
  });

  it('全部前台时返回空（不推送）', () => {
    expect(pushTargets(['0001018'], () => true)).toEqual([]);
  });

  it('没有前台状态时全部推送（多实例兜底）', () => {
    expect(pushTargets(['0001018', '0001234'], () => false)).toEqual([
      '0001018',
      '0001234',
    ]);
  });
});
