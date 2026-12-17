import { HttpStatus } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { DbBrowserService } from './db-browser.service.js';

interface FakeQuery {
  /** SQL 里包含该片段时返回对应结果 */
  match: string;
  rows: unknown[];
}

function createService(
  queries: FakeQuery[],
  env: Record<string, unknown> = { NODE_ENV: 'development' },
) {
  const queryRaw = vi.fn((sql: string) => {
    const query = queries.find((item) => sql.includes(item.match));
    return Promise.resolve(query?.rows ?? []);
  });

  const service = new DbBrowserService(
    { $queryRawUnsafe: queryRaw } as unknown as PrismaService,
    { get: (key: string) => env[key] } as unknown as ConfigService,
  );

  return { service, queryRaw };
}

const tableNames = [
  { name: '_prisma_migrations', comment: null },
  { name: 'li_staff', comment: '员工（现场支援工程师）' },
  { name: 'li_job', comment: null },
];

const columns = [
  {
    table: 'li_staff',
    name: 'staffId',
    dataType: 'text',
    nullable: false,
    primaryKey: true,
  },
  {
    table: 'li_staff',
    name: 'active',
    dataType: 'boolean',
    nullable: false,
    primaryKey: false,
  },
];

function staffQueries(rows: unknown[]): FakeQuery[] {
  return [
    { match: 'FROM pg_class', rows: tableNames },
    { match: 'information_schema.columns', rows: columns },
    { match: 'SELECT * FROM "li_staff"', rows },
    { match: 'count(*) AS "count" FROM "li_staff"', rows: [{ count: 2n }] },
    { match: 'count(*) AS "count" FROM "li_job"', rows: [{ count: 7n }] },
  ];
}

describe('DbBrowserService', () => {
  it('列出所有表：表注释 + 列定义 + 精确行数', async () => {
    const { service } = createService(staffQueries([]));

    const result = await service.listTables();

    expect(result.tables).toEqual([
      {
        name: 'li_staff',
        comment: '员工（现场支援工程师）',
        rowCount: 2,
        columns: [
          {
            name: 'staffId',
            dataType: 'text',
            nullable: false,
            primaryKey: true,
          },
          {
            name: 'active',
            dataType: 'boolean',
            nullable: false,
            primaryKey: false,
          },
        ],
      },
      { name: 'li_job', comment: null, rowCount: 7, columns: [] },
    ]);
  });

  it('屏蔽下划线开头的内部表（_prisma_migrations）', async () => {
    const { service } = createService(staffQueries([]));

    const result = await service.listTables();

    expect(result.tables.map((table) => table.name)).toEqual([
      'li_staff',
      'li_job',
    ]);
    await expect(
      service.listRows('_prisma_migrations', 50, 0),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
  });

  it('按主键排序并序列化 bigint / 日期 / Decimal / jsonb / 二进制', async () => {
    const { service, queryRaw } = createService(
      staffQueries([
        {
          staffId: 'S001',
          active: true,
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
          balance: { toJSON: () => '12.50' },
          profile: { a: 1 },
          blob: Buffer.from('hi'),
          empty: null,
        },
      ]),
    );

    const result = await service.listRows('li_staff', 50, 0);

    expect(result.rows).toEqual([
      {
        staffId: 'S001',
        active: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        balance: '12.50',
        profile: '{"a":1}',
        blob: Buffer.from('hi').toString('base64'),
        empty: null,
      },
    ]);
    expect(result.total).toBe(2);

    const selectSql = queryRaw.mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('SELECT *'));
    expect(selectSql).toBe(
      'SELECT * FROM "li_staff" ORDER BY "staffId" LIMIT 50 OFFSET 0',
    );
  });

  it('表名不在白名单时返回 404，且不执行 SELECT', async () => {
    const { service, queryRaw } = createService(staffQueries([]));

    await expect(service.listRows('li_secret', 50, 0)).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });

    const sqls = queryRaw.mock.calls.map(([sql]) => sql as string);
    expect(sqls.some((sql) => sql.includes('li_secret'))).toBe(false);
  });

  it('production 下默认关闭，显式 true 才可用', async () => {
    const disabled = createService(staffQueries([]), {
      NODE_ENV: 'production',
    }).service;
    await expect(disabled.listTables()).rejects.toBeInstanceOf(
      BusinessException,
    );
    await expect(disabled.listTables()).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
      code: ErrorCode.FORBIDDEN,
    });

    const enabled = createService(staffQueries([]), {
      NODE_ENV: 'production',
      DB_BROWSER_ENABLED: true,
    }).service;
    await expect(enabled.listTables()).resolves.toBeDefined();
  });

  it('显式 false 时即使在开发环境也关闭', async () => {
    const service = createService(staffQueries([]), {
      NODE_ENV: 'development',
      DB_BROWSER_ENABLED: false,
    }).service;

    await expect(service.listTables()).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });
});
