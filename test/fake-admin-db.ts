/**
 * An in-memory stand-in for the service client the admin pages read with. It
 * applies filters, ordering and ranges for real, and records every column list
 * so a test can assert what was never selected.
 */
type Row = Record<string, unknown>;
type DbError = { message: string; code?: string };

export type FakeDb = {
  tables: Record<string, Row[]>;
  errors: Record<string, DbError>;
  users: { id: string; email: string | null }[];
  usersError: DbError | null;
  selects: { table: string; columns: string }[];
  writes: string[];
};

export function fakeDb(): FakeDb {
  return {
    tables: {},
    errors: {},
    users: [],
    usersError: null,
    selects: [],
    writes: [],
  };
}

export function resetFakeDb(db: FakeDb): void {
  Object.assign(db, fakeDb());
}

function cell(db: FakeDb, row: Row, column: string): unknown {
  const [head, tail] = column.split(".");
  if (!tail) return row[head];
  const joined = db.tables[head]?.find((t) => t.id === row.transaction_id);
  return joined?.[tail];
}

function query(db: FakeDb, table: string) {
  const filters: ((row: Row) => boolean)[] = [];
  const orders: { column: string; ascending: boolean }[] = [];
  let counting = false;
  let head = false;
  let max = Infinity;

  const matched = () => {
    const rows = (db.tables[table] ?? []).filter((row) =>
      filters.every((keep) => keep(row)),
    );
    return rows.sort((a, b) => {
      for (const { column, ascending } of orders) {
        const diff = String(a[column]).localeCompare(String(b[column]));
        if (diff !== 0) return ascending ? diff : -diff;
      }
      return 0;
    });
  };
  const answer = (from: number, to: number) => {
    const error = db.errors[table];
    if (error) return { data: null, error, count: null };
    const all = matched();
    if (counting && from > 0 && from >= all.length) {
      const rejected = { code: "PGRST103", message: "range not satisfiable" };
      return { data: null, error: rejected, count: null };
    }
    return {
      data: head ? null : all.slice(from, Math.min(to + 1, from + max)),
      error: null,
      count: counting ? all.length : null,
    };
  };
  const where = (column: string, keep: (value: unknown) => boolean) => {
    // A row that does not carry the column is not filtered by it.
    filters.push((row) => {
      const value = cell(db, row, column);
      return value === undefined || keep(value);
    });
    return builder;
  };

  const builder = {
    select(columns: string, options?: { count?: string; head?: boolean }) {
      db.selects.push({ table, columns });
      counting = options?.count === "exact";
      head = options?.head === true;
      return builder;
    },
    eq: (column: string, expected: unknown) =>
      where(column, (v) => v === expected),
    in: (column: string, values: unknown[]) =>
      where(column, (v) => values.includes(v)),
    gte: (column: string, floor: string | number) =>
      where(column, (v) => (v as string | number) >= floor),
    lt: (column: string, ceiling: string) =>
      where(column, (v) => (v as string) < ceiling),
    or(expression: string) {
      const parts = expression.split(",").map((part) => part.split(".eq."));
      filters.push((row) =>
        parts.some(([column, value]) => row[column] === value),
      );
      return builder;
    },
    order(column: string, options?: { ascending?: boolean }) {
      orders.push({ column, ascending: options?.ascending !== false });
      return builder;
    },
    limit(n: number) {
      max = n;
      return builder;
    },
    range: (from: number, to: number) => Promise.resolve(answer(from, to)),
    maybeSingle() {
      const res = answer(0, Infinity);
      return Promise.resolve({ ...res, data: res.data?.[0] ?? null });
    },
    then: (resolve: (value: ReturnType<typeof answer>) => unknown) =>
      Promise.resolve(answer(0, Infinity)).then(resolve),
    insert: () => db.writes.push(`insert ${table}`),
    update: () => db.writes.push(`update ${table}`),
    upsert: () => db.writes.push(`upsert ${table}`),
    delete: () => db.writes.push(`delete ${table}`),
  };
  return builder;
}

export function fakeClient(db: FakeDb) {
  const from = (table: string) => query(db, table);
  return {
    from,
    schema: () => ({ from }),
    rpc: (name: string) => db.writes.push(`rpc ${name}`),
    auth: {
      admin: {
        listUsers: async () =>
          db.usersError
            ? { data: { users: [] }, error: db.usersError }
            : { data: { users: db.users }, error: null },
        getUserById: async (id: string) => ({
          data: { user: db.users.find((u) => u.id === id) ?? null },
          error: db.usersError,
        }),
      },
    },
  };
}
