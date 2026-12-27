import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;

/**
 * لایهٔ پایگاه‌دادهٔ نان تارت روی Postgres سرور شخصی (Liara).
 *
 * چرا این فایل وجود دارد: کل برنامه با یک query builder زنجیره‌ای نوشته شده
 * بود (‎`.from("products").select(...).eq(...)`‎). اینجا همان قالب روی
 * postgres.js پیاده شده است تا صفحه‌ها و APIها بدون هیچ سرویس بیرونی و فقط
 * با متغیر DATABASE_URL کار کنند؛ هیچ کلید یا پروژهٔ Supabase لازم نیست.
 */

export type DbError = { message: string; code?: string };
export type DbResult<T = any> = { data: T; error: DbError | null; count?: number | null };

type Filter = { column: string; op: string; value?: unknown };
type OrderTerm = { column: string; ascending: boolean; nullsFirst?: boolean };
type SelectPart = { kind: "column"; value: string } | { kind: "relation"; name: string; columns: string };
type Relation = { fk: string; target: string; many: boolean; countOnly?: boolean };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`نام ستون یا جدول نامعتبر است: ${name}`);
  return `"${name}"`;
}

function column(name: string): string {
  return name
    .split(".")
    .map((part) => ident(part))
    .join(".");
}

/** تاریخ‌ها ISO و bigintها عدد می‌شوند تا پاسخ مثل قبل JSON-friendly بماند. */
function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (typeof value === "object" && !Buffer.isBuffer(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) out[key] = normalizeValue(inner);
    return out;
  }
  return value;
}

function normalizeRows(rows: unknown[]): any[] {
  return rows.map((row) => normalizeValue(row) as any);
}

// ─── اتصال ───────────────────────────────────────────────────────────────────

type DbGlobal = typeof globalThis & { __tartSql?: Sql | null };

function createSql(): Sql | null {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) return null;
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false,
    onnotice: () => undefined,
    types: {
      int8: { to: 20, from: [20], serialize: (value: unknown) => String(value), parse: (value: string) => Number(value) },
      numeric: { to: 1700, from: [1700], serialize: (value: unknown) => String(value), parse: (value: string) => Number(value) },
      dateOnly: { to: 1082, from: [1082], serialize: (value: unknown) => String(value), parse: (value: string) => value }
    }
  });
}

function getSql(): Sql | null {
  const store = globalThis as DbGlobal;
  if (store.__tartSql === undefined) store.__tartSql = createSql();
  return store.__tartSql;
}

// ─── روابط تودرتو (معادل select تو در توی PostgREST) ─────────────────────────

const RELATIONS: Record<string, Relation> = {
  "products:categories": { fk: "category_id", target: "categories", many: false },
  "products:product_images": { fk: "product_id", target: "product_images", many: true },
  "categories:products": { fk: "category_id", target: "products", many: true, countOnly: true },
  "audit_log:admin_users": { fk: "admin_id", target: "admin_users", many: false },
  "order_status_history:admin_users": { fk: "changed_by", target: "admin_users", many: false },
  "product_reviews:products": { fk: "product_id", target: "products", many: false },
  "product_reviews:customers": { fk: "customer_id", target: "customers", many: false },
  "product_reviews:orders": { fk: "order_id", target: "orders", many: false }
};

/** تقسیم فهرست ستون‌ها روی ویرگول‌های سطح بالا (پرانتزها نادیده گرفته می‌شوند). */
function splitTopLevel(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of input) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts.filter(Boolean);
}

function parseSelect(columns: string): SelectPart[] {
  return splitTopLevel(columns).map((part) => {
    const relation = /^([A-Za-z_][A-Za-z0-9_]*)(?:![a-z_]+)?\s*\(([^)]*)\)$/.exec(part);
    if (relation) return { kind: "relation" as const, name: relation[1], columns: relation[2].trim() };
    return { kind: "column" as const, value: part };
  });
}

/** فهرست ستون‌ها برای SQL؛ اگر ستاره باشد «*» می‌شود. */
function selectList(parts: SelectPart[]): string {
  const columns = parts.filter((part): part is Extract<SelectPart, { kind: "column" }> => part.kind === "column").map((part) => part.value);
  if (!columns.length || columns.includes("*")) return "*";
  return columns.map((value) => column(value)).join(", ");
}

// ─── Query builder ───────────────────────────────────────────────────────────

type Mode = "select" | "insert" | "update" | "upsert" | "delete";

export class QueryBuilder<T = any> implements PromiseLike<DbResult<T>> {
  private mode: Mode = "select";
  private readonly table: string;
  private parsed: SelectPart[] = [{ kind: "column", value: "*" }];
  private wantCount = false;
  private headOnly = false;
  private filters: Filter[] = [];
  private orGroups: string[] = [];
  private orders: OrderTerm[] = [];
  private maxRows: number | null = null;
  private offsetRows = 0;
  private payload: unknown = null;
  private conflictTarget: string | null = null;
  private singleMode: "none" | "single" | "maybe" = "none";

  constructor(table: string) {
    this.table = table;
  }

  select(columns = "*", options: { count?: "exact" | "planned" | "estimated"; head?: boolean } = {}) {
    this.parsed = parseSelect(columns);
    this.wantCount = options.count === "exact";
    this.headOnly = Boolean(options.head);
    return this;
  }

  insert(values: unknown) {
    this.mode = "insert";
    this.payload = values;
    return this;
  }

  update(values: unknown) {
    this.mode = "update";
    this.payload = values;
    return this;
  }

  upsert(values: unknown, options: { onConflict?: string } = {}) {
    this.mode = "upsert";
    this.payload = values;
    this.conflictTarget = options.onConflict ?? null;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  eq(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: "=", value });
    return this;
  }
  neq(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: "<>", value });
    return this;
  }
  gt(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: ">", value });
    return this;
  }
  gte(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: ">=", value });
    return this;
  }
  lt(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: "<", value });
    return this;
  }
  lte(columnName: string, value: unknown) {
    this.filters.push({ column: columnName, op: "<=", value });
    return this;
  }
  like(columnName: string, pattern: string) {
    this.filters.push({ column: columnName, op: "like", value: pattern });
    return this;
  }
  ilike(columnName: string, pattern: string) {
    this.filters.push({ column: columnName, op: "ilike", value: pattern });
    return this;
  }
  is(columnName: string, value: null | boolean) {
    this.filters.push({ column: columnName, op: "is", value: value === null ? null : value ? "true" : "false" });
    return this;
  }
  in(columnName: string, values: unknown[]) {
    this.filters.push({ column: columnName, op: "in", value: values });
    return this;
  }
  /** منفی شرط؛ قالب PostgREST برای در: «(a,b)» */
  not(columnName: string, op: string, value: unknown) {
    this.filters.push({ column: columnName, op: `not-${op}`, value });
    return this;
  }
  /** قالب PostgREST: «a.ilike.%x%,b.eq.1» — شرط‌ها با OR به هم وصل می‌شوند. */
  or(expression: string) {
    this.orGroups.push(expression);
    return this;
  }
  order(columnName: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    this.orders.push({
      column: columnName,
      ascending: options.ascending !== false,
      nullsFirst: options.nullsFirst
    });
    return this;
  }
  limit(count: number) {
    this.maxRows = count;
    return this;
  }
  range(from: number, to: number) {
    this.offsetRows = from;
    this.maxRows = Math.max(0, to - from + 1);
    return this;
  }
  single() {
    this.singleMode = "single";
    return this;
  }
  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }

  // ─── ساخت شرط‌ها ───────────────────────────────────────────────────────────

  /** WHERE با پارامترهای شماره‌دار؛ مقادیر در values جمع می‌شوند. */
  private buildWhere(values: unknown[]): string {
    const parts: string[] = [];
    const param = (value: unknown): string => {
      values.push(value);
      return `$${values.length}`;
    };
    for (const filter of this.filters) {
      const target = column(filter.column);
      if (filter.op === "is") {
        parts.push(filter.value === null ? `${target} is null` : `${target} is ${filter.value}`);
        continue;
      }
      if (filter.op === "in") {
        const list = (filter.value as unknown[]) ?? [];
        if (!list.length) {
          parts.push("false");
          continue;
        }
        parts.push(`${target} in (${list.map((item) => param(item)).join(", ")})`);
        continue;
      }
      if (filter.op === "not-is") {
        const value = filter.value;
        if (value === null || value === undefined) parts.push(`${target} is not null`);
        else parts.push(`${target} is not ${String(value)}`);
        continue;
      }
      if (filter.op === "not-in") {
        const list = String(filter.value ?? "").replace(/^\(|\)$/g, "").split(",").map((item) => item.trim()).filter(Boolean);
        if (!list.length) continue;
        parts.push(`${target} not in (${list.map((item) => param(item)).join(", ")})`);
        continue;
      }
      if (filter.op.startsWith("not-")) {
        const innerOp = filter.op.slice(4);
        parts.push(`not (${target} ${innerOp} ${param(filter.value)})`);
        continue;
      }
      parts.push(`${target} ${filter.op} ${param(filter.value)}`);
    }
    for (const group of this.orGroups) {
      const terms: string[] = [];
      for (const expression of group.split(",")) {
        const match = /^([A-Za-z_][A-Za-z0-9_]*)\.([a-zA-Z]+)\.(.*)$/.exec(expression.trim());
        if (!match) continue;
        const [, field, rawOp, raw] = match;
        const op = rawOp.toLowerCase();
        if (op === "in") {
          const list = raw.replace(/^\(|\)$/g, "").split(",").filter(Boolean);
          if (!list.length) continue;
          terms.push(`${column(field)} in (${list.map((item) => param(item)).join(", ")})`);
          continue;
        }
        if (op === "is") {
          const value = raw.trim().toLowerCase();
          if (value === "null" || value === "true" || value === "false") {
            terms.push(`${column(field)} is ${value}`);
          }
          continue;
        }
        const sqlOp = op === "eq" ? "=" : op === "neq" ? "<>" : op;
        terms.push(`${column(field)} ${sqlOp} ${param(raw)}`);
      }
      if (terms.length) parts.push(`(${terms.join(" or ")})`);
    }
    return parts.length ? ` where ${parts.join(" and ")}` : "";
  }

  private buildOrder(): string {
    if (!this.orders.length) return "";
    return ` order by ${this.orders.map((term) => {
      const nulls = term.nullsFirst === true ? " nulls first" : term.nullsFirst === false ? " nulls last" : "";
      return `${column(term.column)} ${term.ascending ? "asc" : "desc"}${nulls}`;
    }).join(", ")}`;
  }

  private buildLimit(): string {
    const limit = this.maxRows === null ? "" : ` limit ${this.maxRows}`;
    const offset = this.offsetRows ? ` offset ${this.offsetRows}` : "";
    return limit + offset;
  }

  private returning(): string {
    return selectList(this.parsed);
  }

  // ─── اجرا ──────────────────────────────────────────────────────────────────

  private async run(): Promise<DbResult<T>> {
    const sql = getSql();
    if (!sql) {
      return { data: null as unknown as T, error: { message: "پایگاه‌داده متصل نیست؛ متغیر DATABASE_URL را تنظیم کنید." } };
    }
    try {
      if (this.mode === "select") return await this.runSelect(sql);
      if (this.mode === "insert") return await this.runInsert(sql);
      if (this.mode === "upsert") return await this.runUpsert(sql);
      if (this.mode === "update") return await this.runUpdate(sql);
      return await this.runDelete(sql);
    } catch (error) {
      return { data: null as unknown as T, error: { message: error instanceof Error ? error.message : "خطای پایگاه‌داده" } };
    }
  }

  private async runSelect(sql: Sql): Promise<DbResult<T>> {
    let count: number | null = null;
    if (this.wantCount) {
      const countValues: unknown[] = [];
      const where = this.buildWhere(countValues);
      const rows = (await sql.unsafe(
        `select count(*)::int as count from ${ident(this.table)}${where}`,
        countValues as never[]
      )) as unknown as { count: number }[];
      count = rows[0]?.count ?? 0;
    }
    if (this.headOnly) return { data: [] as unknown as T, error: null, count };

    const values: unknown[] = [];
    const where = this.buildWhere(values);
    const rows = (await sql.unsafe(
      `select ${selectList(this.parsed)} from ${ident(this.table)}${where}${this.buildOrder()}${this.buildLimit()}`,
      values as never[]
    )) as unknown as unknown[];
    let data = normalizeRows(rows);

    const relations = this.parsed.filter((part): part is Extract<SelectPart, { kind: "relation" }> => part.kind === "relation");
    if (relations.length && data.length) data = await attachRelations(sql, this.table, data, relations);
    return this.finish(data, count);
  }

  private finish(data: any[], count: number | null): DbResult<T> {
    if (this.singleMode === "none") return { data: data as unknown as T, error: null, count };
    if (data.length === 1) return { data: data[0] as unknown as T, error: null, count };
    if (!data.length) {
      /* مثل Supabase: maybeSingle در نبود ردیف خطا نمی‌دهد و فقط null برمی‌گرداند */
      if (this.singleMode === "maybe") return { data: null as unknown as T, error: null, count };
      return { data: null as unknown as T, error: { message: "نتیجه‌ای یافت نشد", code: "PGRST116" }, count };
    }
    return { data: null as unknown as T, error: { message: "بیش از یک نتیجه یافت شد" }, count };
  }

  private async writeRows(sql: Sql, statement: string, values: unknown[]): Promise<DbResult<T>> {
    const result = normalizeRows((await sql.unsafe(statement, values as never[])) as unknown as unknown[]);
    return this.finish(result, null);
  }

  private tuples(rowCount: number, columnsCount: number, suffix: string): string {
    const tuples: string[] = [];
    for (let row = 0; row < rowCount; row += 1) {
      const placeholders: string[] = [];
      for (let col = 0; col < columnsCount; col += 1) placeholders.push(`$${row * columnsCount + col + 1}`);
      tuples.push(`(${placeholders.join(", ")})`);
    }
    return tuples.join(", ") + suffix;
  }

  private async runInsert(sql: Sql): Promise<DbResult<T>> {
    const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
    if (!rows.length) return { data: [] as unknown as T, error: null };
    const columns = Object.keys(rows[0] ?? {});
    if (!columns.length) return { data: null as unknown as T, error: { message: "داده‌ای برای درج نیست" } };
    const values = rows.flatMap((row) => columns.map((name) => row[name] ?? null));
    const statement =
      `insert into ${ident(this.table)} (${columns.map(ident).join(", ")}) values ` +
      this.tuples(rows.length, columns.length, ` returning ${this.returning()}`);
    return this.writeRows(sql, statement, values);
  }

  private async runUpsert(sql: Sql): Promise<DbResult<T>> {
    const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
    if (!rows.length) return { data: [] as unknown as T, error: null };
    const columns = Object.keys(rows[0] ?? {});
    if (!columns.length) return { data: null as unknown as T, error: { message: "داده‌ای برای درج نیست" } };
    const conflict = (this.conflictTarget ?? "").split(",").map((part) => part.trim()).filter(Boolean);
    const target = conflict.length ? conflict : await primaryKey(sql, this.table);
    const updates = columns.filter((name) => !target.includes(name)).map((name) => `${ident(name)} = excluded.${ident(name)}`);
    const onConflict = target.length ? ` on conflict (${target.map(ident).join(", ")}) do ${updates.length ? `update set ${updates.join(", ")}` : "nothing"}` : "";
    const values = rows.flatMap((row) => columns.map((name) => row[name] ?? null));
    const statement =
      `insert into ${ident(this.table)} (${columns.map(ident).join(", ")}) values ` +
      this.tuples(rows.length, columns.length, `${onConflict} returning ${this.returning()}`);
    return this.writeRows(sql, statement, values);
  }

  private async runUpdate(sql: Sql): Promise<DbResult<T>> {
    const patch = (this.payload ?? {}) as Record<string, unknown>;
    const columns = Object.keys(patch);
    if (!columns.length) return { data: [] as unknown as T, error: null };
    const values: unknown[] = columns.map((name) => patch[name] ?? null);
    const assignments = columns.map((name, position) => `${ident(name)} = $${position + 1}`).join(", ");
    const where = this.buildWhere(values);
    const statement = `update ${ident(this.table)} set ${assignments}${where} returning ${this.returning()}`;
    return this.writeRows(sql, statement, values);
  }

  private async runDelete(sql: Sql): Promise<DbResult<T>> {
    const values: unknown[] = [];
    const where = this.buildWhere(values);
    const statement = `delete from ${ident(this.table)}${where} returning ${this.returning()}`;
    return this.writeRows(sql, statement, values);
  }

  then<R1 = DbResult<T>, R2 = never>(
    onfulfilled?: ((value: DbResult<T>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null
  ): Promise<R1 | R2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

/** کلید اصلی جدول را از کاتالوگ می‌خواند؛ برای upsert بدون onConflict. */
const PK_CACHE = new Map<string, string[]>();

async function primaryKey(sql: Sql, table: string): Promise<string[]> {
  const cached = PK_CACHE.get(table);
  if (cached) return cached;
  const rows = (await sql.unsafe(
    `select a.attname as name from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = $1::regclass and i.indisprimary`,
    [table] as never[]
  )) as unknown as { name: string }[];
  const columns = rows.map((row) => row.name);
  PK_CACHE.set(table, columns);
  return columns;
}

/** ستون‌های تودرتو را با کوئری دوم پر می‌کند (مثل select تو در توی PostgREST). */
async function attachRelations(
  sql: Sql,
  parentTable: string,
  rows: any[],
  parts: Extract<SelectPart, { kind: "relation" }>[]
): Promise<any[]> {
  for (const part of parts) {
    const relation = RELATIONS[`${parentTable}:${part.name}`];
    if (!relation) {
      for (const row of rows) row[part.name] = null;
      continue;
    }

    if (relation.countOnly) {
      const keys = [...new Set(rows.map((row) => row.id).filter(Boolean))];
      const counts = new Map<unknown, number>();
      if (keys.length) {
        const result = (await sql.unsafe(
          `select ${ident(relation.fk)} as key, count(*)::int as count from ${ident(relation.target)} where ${ident(relation.fk)} = any($1) group by ${ident(relation.fk)}`,
          [keys] as never[]
        )) as unknown as { key: unknown; count: number }[];
        for (const row of result) counts.set(row.key, Number(row.count));
      }
      for (const row of rows) row[part.name] = [{ count: counts.get(row.id) ?? 0 }];
      continue;
    }

    // برای روابط یک‌به‌چند، کلید والد «id» است و کلید فرزند در relation.fk می‌ماند.
    const parentKey = relation.many ? "id" : relation.fk;
    const keys = [...new Set(rows.map((row) => row[parentKey]).filter((value) => value !== null && value !== undefined))];
    const requested = splitTopLevel(part.columns);
    const selected = requested.length ? requested.map((value) => (value === "*" ? "*" : ident(value))).join(", ") : "*";

    if (relation.many) {
      const grouped = new Map<unknown, any[]>();
      if (keys.length) {
        const result = (await sql.unsafe(
          `select ${selected}, ${ident(relation.fk)} as __parent from ${ident(relation.target)} where ${ident(relation.fk)} = any($1)`,
          [keys] as never[]
        )) as unknown as any[];
        for (const row of normalizeRows(result)) {
          const parent = row.__parent;
          delete row.__parent;
          const list = grouped.get(parent) ?? [];
          list.push(row);
          grouped.set(parent, list);
        }
      }
      for (const row of rows) row[part.name] = grouped.get(row[parentKey]) ?? [];
      continue;
    }

    const byId = new Map<unknown, any>();
    if (keys.length) {
      const result = (await sql.unsafe(
        `select ${selected}, id as __id from ${ident(relation.target)} where id = any($1)`,
        [keys] as never[]
      )) as unknown as any[];
      for (const row of normalizeRows(result)) {
        const id = row.__id;
        delete row.__id;
        byId.set(id, row);
      }
    }
    for (const row of rows) row[part.name] = byId.get(row[parentKey]) ?? null;
  }
  return rows;
}

// ─── API عمومی ────────────────────────────────────────────────────────────────

export function dbFrom(table: string): QueryBuilder<any> {
  return new QueryBuilder(table);
}

/** فراخوانی تابع پایگاه‌داده؛ معادل rpc در PostgREST. */
export async function dbRpc<T = any>(name: string, params: Record<string, unknown> = {}): Promise<DbResult<T>> {
  const sql = getSql();
  if (!sql) return { data: null as unknown as T, error: { message: "پایگاه‌داده متصل نیست؛ متغیر DATABASE_URL را تنظیم کنید." } };
  if (!IDENT.test(name)) return { data: null as unknown as T, error: { message: "نام تابع نامعتبر است" } };
  const keys = Object.keys(params);
  /* پارامترها با نام پاس می‌شوند تا ترتیب کلیدها در فراخوانی مهم نباشد */
  const named = keys.every((key) => IDENT.test(key));
  const placeholders = keys
    .map((key, index) => (named ? `${ident(key)} => $${index + 1}` : `$${index + 1}`))
    .join(", ");
  /* مقادیر شیء و آرایه دست‌نخورده به postgres.js داده می‌شوند تا برای
     پارامترهای jsonb فقط یک‌بار JSON شوند؛ JSON.stringify پیش از این باعث
     دوباره‌کدشدن و دریافت رشتهٔ JSON به‌جای آرایه/شیء در تابع می‌شد. */
  const values = keys.map((key) => {
    const value = params[key];
    if (value === null || value === undefined) return null;
    return value;
  });
  try {
    const rows = (await sql.unsafe(
      `select ${ident(name)}(${placeholders}) as result`,
      values as never[]
    )) as unknown as unknown[];
    return { data: normalizeRows(rows)[0]?.result as T, error: null };
  } catch (error) {
    return { data: null as unknown as T, error: { message: error instanceof Error ? error.message : "خطای پایگاه‌داده" } };
  }
}

/** آیا DATABASE_URL تنظیم شده است؟ */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}