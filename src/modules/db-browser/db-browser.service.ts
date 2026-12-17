import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface DbColumnMeta {
  name: string;
  dataType: string;
  nullable: boolean;
  primaryKey: boolean;
}

export interface DbTableSummary {
  name: string;
  /** 表用途，来自 COMMENT ON TABLE；没写注释时为 null */
  comment: string | null;
  rowCount: number;
  columns: DbColumnMeta[];
}

/** 单元格值：日期转 ISO、bigint / Decimal 转字符串、jsonb 转 JSON 文本 */
export type DbCellValue = string | number | boolean | null;

export interface DbTablePage {
  table: string;
  columns: DbColumnMeta[];
  rows: Record<string, DbCellValue>[];
  total: number;
  limit: number;
  offset: number;
}

interface TableMetaRow {
  name: string;
  comment: string | null;
}

interface ColumnRow {
  table: string;
  name: string;
  dataType: string;
  nullable: boolean;
  primaryKey: boolean;
}

interface CountRow {
  count: bigint | number | string;
}

const TABLES_SQL = `
  SELECT
    c.relname AS "name",
    obj_description(c.oid, 'pg_class') AS "comment"
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  ORDER BY c.relname
`;

const COLUMNS_SQL = `
  SELECT
    c.table_name AS "table",
    c.column_name AS "name",
    -- 枚举等自定义类型在 information_schema 里只是 USER-DEFINED，用 udt_name 才能看到类型名
    (CASE WHEN c.data_type = 'USER-DEFINED' THEN c.udt_name ELSE c.data_type END) AS "dataType",
    (c.is_nullable = 'YES') AS "nullable",
    (pk.column_name IS NOT NULL) AS "primaryKey"
  FROM information_schema.columns c
  LEFT JOIN (
    SELECT tc.table_name, kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_schema = tc.constraint_schema
     AND kcu.constraint_name = tc.constraint_name
     AND kcu.table_name = tc.table_name
    WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public'
  ) pk ON pk.table_name = c.table_name AND pk.column_name = c.column_name
  WHERE c.table_schema = 'public'
  ORDER BY c.table_name, c.ordinal_position
`;

function quoteIdentifier(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function serializeValue(value: unknown): DbCellValue {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return value.toString('base64');
  }

  if (typeof value === 'object') {
    // Prisma.Decimal 等自带 toJSON 的类型先降级为原始值，避免显示成带引号的字符串
    if (typeof (value as { toJSON?: unknown }).toJSON === 'function') {
      return serializeValue((value as { toJSON: () => unknown }).toJSON());
    }

    return JSON.stringify(value);
  }

  return value as string | number | boolean;
}

function serializeRow(
  row: Record<string, unknown>,
): Record<string, DbCellValue> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, serializeValue(value)]),
  );
}

/**
 * 只读数据库浏览器（调试用）：列出 public schema 的表、列与数据。
 *
 * 安全约束：
 * - 表名只能取自 `information_schema` 的当前结果（白名单），标识符统一双引号转义；
 * - 只发 `SELECT`，没有任何写入路径；
 * - 默认只在非 production 开启，可用 `DB_BROWSER_ENABLED` 强制开关；
 * - 仍需通过 `SessionGuard`（除 `AUTH_ENFORCE=false` 的灰度期外）。
 */
@Injectable()
export class DbBrowserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async listTables(): Promise<{ tables: DbTableSummary[] }> {
    this.assertEnabled();

    const [metas, columns] = await Promise.all([
      this.tableMetas(),
      this.columnsByTable(),
    ]);

    const tables = await Promise.all(
      metas.map(async (meta) => ({
        name: meta.name,
        comment: meta.comment,
        rowCount: await this.countRows(meta.name),
        columns: columns.get(meta.name) ?? [],
      })),
    );

    return { tables };
  }

  async listRows(
    table: string,
    limit: number,
    offset: number,
  ): Promise<DbTablePage> {
    this.assertEnabled();

    const metas = await this.tableMetas();
    if (!metas.some((meta) => meta.name === table)) {
      throw new BusinessException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        `Table ${table} not found`,
      );
    }

    const columns = (await this.columnsByTable()).get(table) ?? [];
    const orderBy = columns
      .filter((column) => column.primaryKey)
      .map((column) => quoteIdentifier(column.name))
      .join(', ');

    const rows = await this.prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM ${quoteIdentifier(table)}${orderBy ? ` ORDER BY ${orderBy}` : ''} LIMIT ${limit} OFFSET ${offset}`,
    );

    return {
      table,
      columns,
      rows: rows.map(serializeRow),
      total: await this.countRows(table),
      limit,
      offset,
    };
  }

  private assertEnabled(): void {
    const explicit = this.config.get<boolean | undefined>('DB_BROWSER_ENABLED');
    const enabled =
      explicit ?? this.config.get<string>('NODE_ENV') !== 'production';

    if (!enabled) {
      throw new BusinessException(
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'Database browser is disabled',
      );
    }
  }

  private async tableMetas(): Promise<TableMetaRow[]> {
    const rows = await this.prisma.$queryRawUnsafe<TableMetaRow[]>(TABLES_SQL);

    // 下划线开头的是 Prisma 等工具的内部表（如 _prisma_migrations），不属于业务数据，屏蔽
    return rows.filter((row) => !row.name.startsWith('_'));
  }

  private async columnsByTable(): Promise<Map<string, DbColumnMeta[]>> {
    const rows = await this.prisma.$queryRawUnsafe<ColumnRow[]>(COLUMNS_SQL);
    const result = new Map<string, DbColumnMeta[]>();

    for (const row of rows) {
      const columns = result.get(row.table) ?? [];
      columns.push({
        name: row.name,
        dataType: row.dataType,
        nullable: row.nullable,
        primaryKey: row.primaryKey,
      });
      result.set(row.table, columns);
    }

    return result;
  }

  private async countRows(table: string): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<CountRow[]>(
      `SELECT count(*) AS "count" FROM ${quoteIdentifier(table)}`,
    );

    return Number(rows[0]?.count ?? 0);
  }
}
