![sqlite-ts-engine — Pure TypeScript SQLite 3 Binary Engine](./docs/images/hero.png)

Pure TypeScript SQLite 3 binary engine with a drop-in **`bun:sqlite`-compatible API**. Reads and writes standard `.sqlite` / `.db` files directly (`PRAGMA integrity_check = ok`) across **Node.js**, **Bun**, **Deno**, **Edge**, and **browsers** — zero runtime dependencies, zero WASM, zero native bindings.

**[Live Browser Playground](https://nibayramov.github.io/sqlite-ts-engine/)** · [API Reference](./docs/api.md) · [Full Benchmarks](./docs/benchmarks.md)

## Install & Quick Start

```bash
bun add sqlite-ts-engine
# or
npm install sqlite-ts-engine
```

```ts
// Swap a single import from "bun:sqlite":
import { Database } from "sqlite-ts-engine";

const db = new Database(":memory:", { strict: true });

db.exec(`
  CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, score REAL);
  CREATE INDEX idx_users_score ON users (score);
`);

const insert = db.prepare(
    "INSERT INTO users (name, score) VALUES ($name, $score)",
);
db.transaction((rows: Array<{ name: string; score: number }>) => {
    for (const row of rows) insert.run(row);
})([
    { name: "Ada", score: 98.5 },
    { name: "Grace", score: 95.0 },
]);

const top = db
    .query<
        { id: number; name: string; score: number },
        [{ min: number }]
    >("SELECT id, name, score FROM users WHERE score >= $min ORDER BY score DESC")
    .all({ min: 90 });

// Export standard SQLite 3 binary readable by sqlite3 / bun:sqlite
const bytes: Uint8Array = db.serialize();
db.close();
```

## Entrypoints

| Entrypoint                 | Size (gz) | Target            | Includes                                                                                        |
| -------------------------- | --------: | ----------------- | ----------------------------------------------------------------------------------------------- |
| `sqlite-ts-engine`         |   ~149 KB | Any JS runtime    | `Database`, `Statement`, `SQLiteError`, `constants`, `PersistentSqliteDatabase`, `serialize()`  |
| `sqlite-ts-engine/node`    |   ~150 KB | Node / Bun / Deno | Core + sync fs hooks for `new Database("app.db")`, `openFileDatabase` (4 KB `pwrite` + `.lock`) |
| `sqlite-ts-engine/browser` |   ~151 KB | Browsers / Worker | Core + `openBrowserDatabase` (OPFS, Worker `FileSystemSyncAccessHandle`, IndexedDB + Web Locks) |

## Persistence

**Node.js / Bun / Deno** — sync drop-in or async 4 KB page-level writes:

```ts
import { openFileDatabase } from "sqlite-ts-engine/node";

const db = await openFileDatabase("./data/app.db", {
    create: true,
    autoSave: true,
});
db.run("UPDATE users SET score = score + 1 WHERE id = ?", 1);
await db.save(); // writes only dirty 4 KB pages via pwrite + fsync
await db.close();
```

**Browsers & Web Workers** — OPFS with automatic IndexedDB fallback:

```ts
import { openBrowserDatabase } from "sqlite-ts-engine/browser";

const db = await openBrowserDatabase("app.sqlite", {
    prefer: "opfs-sync", // omit on main thread for async OPFS / IDB
    autoSave: true,
});
```

## API & SQL Coverage

- **`bun:sqlite` parity**: `Database`, `Statement`, `SQLiteError`, `constants`, `query()` (LRU-cached), `prepare()`, `run()`, `exec()`, `all/get/values/raw/iterate`, `transaction()` (`.deferred`/`.immediate`/`.exclusive` + nested `SAVEPOINT`), `as(Class)`, `safeIntegers`, `strict`, `function()`, `aggregate()`, `onInsert/onUpdate/onDelete`, `serialize()`/`deserialize()`, `Symbol.dispose`. See [docs/api.md](./docs/api.md).
- **SQL**: Joins (`INNER/LEFT/RIGHT/FULL/CROSS/NATURAL`), CTEs (`WITH RECURSIVE`), subqueries, `UNION/INTERSECT/EXCEPT`, window functions (`ROW_NUMBER`, `RANK`, `LAG/LEAD`, `ROWS/RANGE/GROUPS`), `ON CONFLICT`, `RETURNING`, triggers, views, generated columns, foreign keys, `JSON1`, date/time funcs, `VACUUM`, `PRAGMA`.
- **Trade-offs**: Working set lives in memory (lazy B-Tree page reads on open); first-time cold `serialize()` encodes the full B-Tree once, while subsequent saves patch dirty 4 KB pages incrementally; no WAL mode or multi-process concurrent writers.

## Benchmarks vs `bun:sqlite`

![Benchmarks vs native bun:sqlite](./docs/images/benchmarks.png)

| Workload                            | `bun:sqlite` | `sqlite-ts-engine` | Relative         |
| ----------------------------------- | -----------: | -----------------: | ---------------- |
| Open 24.7 MB Northwind DB (lazy)    |      0.89 ms |            0.06 ms | **15.2x faster** |
| Cold `COUNT(*)` (609k rows)         |      3.37 ms |            0.26 ms | **13.0x faster** |
| `GROUP BY ProductID` (609k rows)    |    191.96 ms |           27.36 ms | **7.0x faster**  |
| 3-way `JOIN` + `GROUP BY`           |    337.88 ms |           89.17 ms | **3.8x faster**  |
| Bulk `INSERT` 50k rows (tx)         |     27.32 ms |           13.43 ms | **2.0x faster**  |
| Incremental save (1-row edit, 609k) |      2.21 ms |            0.88 ms | **2.5x faster**  |

Full 33-benchmark breakdown, heap/RSS metrics, and integrity checks: [docs/benchmarks.md](./docs/benchmarks.md).

## Development

```bash
bun test                 # parity suite verified against native bun:sqlite
bun run typecheck        # strict tsc check
bun run build:lib        # build ESM bundles + .d.ts into dist-lib/
bun run bench            # query, write, and index benchmarks vs bun:sqlite
bun run bench:serialize  # cold vs incremental binary serialization benchmarks
```

## License

[MIT](./LICENSE)
