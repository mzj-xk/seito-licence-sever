import { writeFile } from 'node:fs/promises';
import pg from 'pg';

const DB = process.env.LEGACY_DATABASE_URL ?? 'postgresql://mzj@localhost:5432/seito_licence_legacy';
const OUT = new URL('../docs/db/seitoLicence_schema.md', import.meta.url);

const client = new pg.Client({ connectionString: DB });
await client.connect();

const q = async (sql, params = []) => (await client.query(sql, params)).rows;

const tables = await q(`
  SELECT c.relname AS name,
         obj_description(c.oid, 'pg_class') AS comment,
         c.reltuples::bigint AS rows
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
  ORDER BY c.relname
`);

const columns = await q(`
  SELECT table_name, column_name, data_type, udt_name,
         character_maximum_length, numeric_precision, numeric_scale,
         is_nullable, column_default, ordinal_position
  FROM information_schema.columns
  WHERE table_schema = 'public'
  ORDER BY table_name, ordinal_position
`);

const columnComments = await q(`
  SELECT c.relname AS table_name, a.attname AS column_name,
         col_description(c.oid, a.attnum) AS comment
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  WHERE n.nspname = 'public' AND c.relkind = 'r'
`);

const constraints = await q(`
  SELECT conrelid::regclass::text AS table_name,
         contype,
         conname,
         (SELECT array_agg(a.attname ORDER BY k.ord)
          FROM unnest(con.conkey) WITH ORDINALITY k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum) AS cols,
         pg_get_constraintdef(con.oid) AS def
  FROM pg_constraint con
  WHERE con.connamespace = 'public'::regnamespace AND contype IN ('p', 'u', 'f')
`);

const indexes = await q(`
  SELECT t.relname AS table_name, i.relname AS index_name,
         ix.indisunique AS is_unique, ix.indisprimary AS is_primary,
         array_agg(a.attname ORDER BY k.ord) AS cols
  FROM pg_index ix
  JOIN pg_class i ON i.oid = ix.indexrelid
  JOIN pg_class t ON t.oid = ix.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY k(attnum, ord)
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
  WHERE n.nspname = 'public' AND t.relkind = 'r'
  GROUP BY 1, 2, 3, 4
  ORDER BY 1, 2
`);

const views = await q(`
  SELECT table_name FROM information_schema.views
  WHERE table_schema = 'public' ORDER BY table_name
`);

const sequences = await q(`
  SELECT sequence_name FROM information_schema.sequences
  WHERE sequence_schema = 'public' ORDER BY sequence_name
`);

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  return value.replace(/^\{|\}$/g, '').split(',').map((part) => part.replace(/^"|"$/g, '').trim()).filter(Boolean);
}

const byTable = (rows) => {
  const map = new Map();
  for (const row of rows) {
    const key = row.table_name;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
};

const colsByTable = byTable(columns);
const commentsByTable = byTable(columnComments);
const consByTable = byTable(constraints);
const idxByTable = byTable(indexes);

function prismaType(col) {
  const { data_type: t, udt_name: udt, character_maximum_length: len,
    numeric_precision: p, numeric_scale: s } = col;
  const r = (base, native = '') => ({ base, native });
  switch (t) {
    case 'character varying': return r('String', len ? `@db.VarChar(${len})` : '');
    case 'character': return r('String', `@db.Char(${len})`);
    case 'text': return r('String');
    case 'uuid': return r('String', '@db.Uuid');
    case 'boolean': return r('Boolean');
    case 'smallint': return r('Int', '@db.SmallInt');
    case 'integer': return r('Int');
    case 'bigint': return r('BigInt');
    case 'numeric': return r('Decimal', p ? `@db.Decimal(${p}, ${s})` : '');
    case 'double precision': return r('Float');
    case 'real': return r('Float', '@db.Real');
    case 'timestamp without time zone': return r('DateTime', '@db.Timestamp(6)');
    case 'timestamp with time zone': return r('DateTime', '@db.Timestamptz(6)');
    case 'date': return r('DateTime', '@db.Date');
    case 'time without time zone': return r('DateTime', '@db.Time(6)');
    case 'bytea': return r('Bytes');
    case 'json':
    case 'jsonb': return r('Json');
    case 'ARRAY': return r(`Unsupported("${udt}[]")`);
    case 'USER-DEFINED': return r(`Unsupported("${udt}")`);
    default: return r(`Unsupported("${t}")`);
  }
}

function prismaDefault(value) {
  if (!value) return null;
  const v = String(value).trim();
  if (/^nextval\(/i.test(v)) return `@default(dbgenerated("${v.replaceAll('"', '\\"')}"))`;
  if (/^now\(\)/i.test(v)) return '@default(now())';
  if (v === 'true') return '@default(true)';
  if (v === 'false') return '@default(false)';
  if (v === 'NULL') return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return `@default(${v})`;
  if (/^'.*'::/.test(v)) return `@default(dbgenerated("${v.replaceAll('"', '\\"')}"))`;
  return `@default(dbgenerated("${v.replaceAll('"', '\\"')}"))`;
}

function modelName(table, used) {
  let name = table.split('_').filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1)).join('');
  if (!/^[A-Za-z]/.test(name)) name = `T${name}`;
  let candidate = name;
  let n = 2;
  while (used.has(candidate)) candidate = `${name}${n++}`;
  used.add(candidate);
  return candidate;
}

function groupOf(table) {
  if (table.startsWith('li_')) return 'li_* 业务表';
  if (table.startsWith('mn_')) return 'mn_* 人事/基础表';
  return '其他表';
}

const usedModels = new Set();
const groups = new Map();

const lines = [];
lines.push('# seitoLicence 数据库结构（只读参考）');
lines.push('');
lines.push('> 由本地副本 `seito_licence_legacy` 自动生成，结构来自 RDS `seitoLicence` 的 `pg_dump --schema-only`。');
lines.push('> 仅作阅读参考：**不要**把它当作 Prisma 迁移源，旧表任何字段都不允许修改。');
lines.push('> 本地副本只有结构、没有数据，行数显示为「未知」属正常。');
lines.push('>');
lines.push('> 阅读方式：');
lines.push('> - `## 表名` 下面是 Prisma 风格的模型；模型名是自动 PascalCase，真实表名看 `@@map`');
lines.push('> - 外键单独列在模型下方（Prisma relation 需要命名，自动生成容易误导）');
lines.push('> - `Unsupported(...)` 表示 Prisma 不原生支持的类型（如 `interval`），以 PostgreSQL 类型为准');
lines.push('> - 重新生成：`node scripts/generate-legacy-schema-md.mjs`');
lines.push(`> 生成时间：${new Date().toISOString()}`);
lines.push('');
lines.push('## 总览');
lines.push('');
lines.push('| 项 | 数量 |');
lines.push('| --- | --- |');
lines.push(`| 表 | ${tables.length} |`);
lines.push(`| 视图 | ${views.length} |`);
lines.push(`| 序列 | ${sequences.length} |`);
lines.push('');

for (const table of tables) {
  const group = groupOf(table.name);
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push(table.name);
}

lines.push('## 表目录');
lines.push('');
const groupOrder = ['li_* 业务表', 'mn_* 人事/基础表', '其他表'];
for (const group of groupOrder) {
  const names = groups.get(group) ?? [];
  if (!names.length) continue;
  lines.push(`### ${group}（${names.length}）`);
  lines.push('');
  lines.push(names.map((name) => `- [${name}](#${name})`).join('\n'));
  lines.push('');
}

for (const table of tables) {
  const name = table.name;
  const model = modelName(name, usedModels);
  const cols = colsByTable.get(name) ?? [];
  const colComments = new Map((commentsByTable.get(name) ?? []).map((c) => [c.column_name, c.comment]));
  const cons = consByTable.get(name) ?? [];
  const pk = cons.find((c) => c.contype === 'p');
  const uniques = cons.filter((c) => c.contype === 'u');
  const fks = cons.filter((c) => c.contype === 'f');
  const idxs = (idxByTable.get(name) ?? []).filter((i) => !i.is_primary && !i.is_unique);

  const pkCols = new Set(toArray(pk?.cols));
  const uniqueSingle = new Set(uniques.filter((u) => toArray(u.cols).length === 1).map((u) => toArray(u.cols)[0]));

  lines.push(`## ${name}`);
  lines.push('');
  const rowText = table.rows >= 0 ? `约 ${Number(table.rows).toLocaleString('en-US')} 行` : '行数未知';
  const pkColsList = toArray(pk?.cols);
  const pkText = pkColsList.length ? `主键 \`${pkColsList.join(', ')}\`` : '无主键';
  lines.push(`> ${rowText} · ${cols.length} 列 · ${pkText}${table.comment ? ` · ${table.comment}` : ''}`);
  lines.push('');
  lines.push('```prisma');
  lines.push(`model ${model} {`);

  const nameWidth = Math.max(...cols.map((c) => c.column_name.length), 8);
  const rendered = cols.map((col) => {
    const { base, native } = prismaType(col);
    const nullable = col.is_nullable === 'YES' && !pkCols.has(col.column_name);
    return { col, base, native, type: base + (nullable ? '?' : '') };
  });
  const typeWidth = Math.max(...rendered.map((r) => r.type.length), 8);
  const nativeWidth = Math.max(...rendered.map((r) => r.native.length), 0);

  for (const { col, native, type } of rendered) {
    const comment = colComments.get(col.column_name);
    if (comment) lines.push(`  /// ${comment}`);
    const attrs = [];
    if (pkCols.has(col.column_name) && pkColsList.length === 1) attrs.push('@id');
    if (uniqueSingle.has(col.column_name)) attrs.push('@unique');
    const def = prismaDefault(col.column_default);
    if (def && !attrs.includes('@id')) attrs.push(def);
    const nativePart = native ? native.padEnd(nativeWidth) : ' '.repeat(nativeWidth);
    lines.push(`  ${col.column_name.padEnd(nameWidth)} ${type.padEnd(typeWidth)} ${nativePart}${attrs.length ? ` ${attrs.join(' ')}` : ''}`.trimEnd());
  }

  if (pkColsList.length > 1) lines.push(`  @@id([${pkColsList.join(', ')}])`);
  for (const u of uniques.filter((x) => toArray(x.cols).length > 1)) {
    lines.push(`  @@unique([${toArray(u.cols).join(', ')}])`);
  }
  for (const idx of idxs) {
    lines.push(`  @@index([${toArray(idx.cols).join(', ')}])`);
  }
  lines.push(`  @@map("${name}")`);
  lines.push('}');
  lines.push('```');

  if (fks.length) {
    lines.push('');
    lines.push('**外键**');
    lines.push('');
    for (const fk of fks) lines.push(`- \`${fk.def}\``);
  }

  if (table.comment) {
    lines.push('');
    lines.push(`**表说明**：${table.comment}`);
  }
  lines.push('');
}

lines.push('## 视图');
lines.push('');
lines.push(views.map((v) => `- ${v.table_name}`).join('\n'));
lines.push('');
lines.push('## 序列');
lines.push('');
lines.push(sequences.map((s) => `- ${s.sequence_name}`).join('\n'));
lines.push('');

await writeFile(OUT, lines.join('\n'), 'utf8');
await client.end();

console.log(`written ${OUT.pathname}`);
console.log(`tables=${tables.length} views=${views.length} sequences=${sequences.length}`);
