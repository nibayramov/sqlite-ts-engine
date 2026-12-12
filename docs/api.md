# `bun:sqlite` API Reference

`sqlite-ts-engine` implements a drop-in `bun:sqlite`-compatible API across Node.js, Bun, Deno, Edge runtimes, and browsers.

## Opening & Deserializing

```ts
import { Database, constants } from 'sqlite-ts-engine';

const mem = new Database(':memory:', { strict: true, safeIntegers: false });
const fromBytes = Database.deserialize(sqliteBytes);
const readOnly = Database.deserialize(sqliteBytes, { readonly: true });

const flagged = new Database(
  ':memory:',
  constants.SQLITE_OPEN_READWRITE | constants.SQLITE_OPEN_CREATE,
);
```

## Statements & Execution Modes

- `db.query(sql)` — Compiles and caches the `Statement` in an LRU cache (`Database.MAX_QUERY_CACHE_SIZE`). Flush with `db.clearQueryCache()`.
- `db.prepare(sql, initialParams?)` — Compiles an uncached `Statement`.
- `db.run(sql, ...params)` / `db.exec(sql, ...params)` — Executes one or more SQL statements and returns `{ changes, lastInsertRowid }`.

```ts
const stmt = db.query('SELECT id, name FROM users WHERE id = ?');

stmt.all(1);     // [{ id: 1, name: "Ada" }]
stmt.get(1);     // { id: 1, name: "Ada" } | null
stmt.values(1);  // [[1, "Ada"]]
stmt.raw(1);     // [[Uint8Array, Uint8Array]]
for (const row of stmt.iterate(1)) { /* lazy iterator */ }

// Metadata
stmt.columnNames;   // ["id", "name"]
stmt.columnTypes;   // ["INTEGER", "TEXT"]
stmt.declaredTypes; // ["INTEGER", "TEXT"]
stmt.paramsCount;   // 1
stmt.reader;        // true
stmt.readonly;      // true
```

## Parameter Binding & `strict` Mode

Supports positional (`?`, `?1`) and named (`$name`, `:name`, `@name`) placeholders, plus `ArrayBuffer`, `TypedArray`, and `DataView` BLOBs.

```ts
// Default: prefixed keys
db.query('SELECT * FROM users WHERE id = $id').get({ $id: 1 });

// Strict: bare keys allowed, throws on missing parameters
const strictDb = new Database(':memory:', { strict: true });
strictDb.query('SELECT $a + $b AS sum').get({ a: 10, b: 32 }); // { sum: 42 }
```

## Class Hydration (`stmt.as(Class)`)

```ts
class User {
  id!: number;
  name!: string;
  label() { return `${this.name} (#${this.id})`; }
}

const users = db.query('SELECT id, name FROM users').as(User).all();
```

## 64-Bit Safe Integers (`BigInt`)

```ts
const db = new Database(':memory:', { safeIntegers: true });
const row = db.query('SELECT 9007199254740993 AS big').get() as { big: bigint };

// Or per statement:
const stmt = db.prepare('SELECT id FROM users').safeIntegers(true);
```

## Transactions & Nested Savepoints

Auto-commits on return, rolls back on throw, and uses nested `SAVEPOINT`s when called recursively:

```ts
const transfer = db.transaction((fromId: number, toId: number, amount: number) => {
  db.run('UPDATE accounts SET balance = balance - ? WHERE id = ?', amount, fromId);
  db.run('UPDATE accounts SET balance = balance + ? WHERE id = ?', amount, toId);
});

transfer(1, 2, 100);           // DEFERRED
transfer.deferred(1, 2, 100);
transfer.immediate(1, 2, 100);
transfer.exclusive(1, 2, 100);
```

## Custom Scalar, Aggregate & Window Functions

```ts
db.function('slugify', { deterministic: true }, (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
);

db.aggregate('sum_squares', {
  start: 0,
  step: (acc: number, x: number) => acc + x * x,
  inverse: (acc: number, x: number) => acc - x * x,
  result: (acc: number) => acc,
});
```

## Row Change Hooks & `Symbol.dispose`

```ts
db.onInsert = (database, table, rowid, schema) => { /* ... */ };
db.onUpdate = (database, table, rowid) => { /* ... */ };
db.onDelete = (database, table, rowid) => { /* ... */ };

{
  using tempDb = new Database(':memory:');
  using stmt = tempDb.prepare('SELECT 1');
  stmt.get();
}
```
