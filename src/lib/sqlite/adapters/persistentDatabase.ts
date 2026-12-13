import type {
  Changes,
  QueryResult,
  SchemaItem,
  SQLQueryBindings,
} from '../core/types';
import { Database } from '../engine/database';
import type { Statement } from '../engine/statement';
import type { OpenPersistentOptions, SqliteStorageAdapter } from './types';

/**
 * High-level wrapper pairing an in-memory `Database` with an async `SqliteStorageAdapter`
 * for automatic or manual persistence, page-level incremental saves, and locking.
 */
export class PersistentSqliteDatabase {
  private _db: Database;
  /** Backing storage adapter used to load and persist database bytes. */
  readonly adapter: SqliteStorageAdapter;
  /** Whether this database was opened in read-only mode. */
  readonly readonly: boolean;
  private readonly autoSave: boolean;
  private readonly autoSaveDebounceMs: number;
  private persistedByteLength: number | null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightSave: Promise<boolean> | null = null;
  private pendingResave = false;
  private closed = false;

  private constructor(
    db: Database,
    adapter: SqliteStorageAdapter,
    options: OpenPersistentOptions,
    persistedByteLength: number | null,
  ) {
    this._db = db;
    this.adapter = adapter;
    this.readonly = options.readonly ?? false;
    this.autoSave = options.autoSave ?? false;
    this.autoSaveDebounceMs = Math.max(0, options.autoSaveDebounceMs ?? 0);
    this.persistedByteLength = persistedByteLength;
  }

  /**
   * Load an existing SQLite database from `adapter`, or create a new empty one
   * when `options.create` is `true` (default).
   */
  static async open(
    adapter: SqliteStorageAdapter,
    options: OpenPersistentOptions = {},
  ): Promise<PersistentSqliteDatabase> {
    const create = options.create ?? true;
    const existing = await adapter.load();

    let db: Database;
    let persistedByteLength: number | null = null;
    if (existing && existing.byteLength > 0) {
      db = new Database(existing);
      persistedByteLength = existing.byteLength;
    } else if (create) {
      db = Database.createEmpty();
    } else {
      throw new Error('SQLite database does not exist and create is false.');
    }

    return new PersistentSqliteDatabase(
      db,
      adapter,
      options,
      persistedByteLength,
    );
  }

  /** Underlying in-memory `Database` instance. */
  get db(): Database {
    return this._db;
  }

  /** Whether there are unsaved in-memory modifications pending persistence. */
  get isDirty(): boolean {
    return this._db.isDirty;
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new Error('Database is closed.');
    }
  }

  /** Execute one or more raw SQL statements and schedule an auto-save if enabled. */
  exec(sql: string): QueryResult[] {
    this.assertOpen();
    const res = this._db.execRaw(sql);
    if (
      this.autoSave &&
      !this.readonly &&
      this._db.isDirty &&
      this._db.txBaseSnapshot === null
    ) {
      this.scheduleSave();
    }
    return res;
  }

  /** Execute a parameterized SQL statement, returning change counts and scheduling an auto-save if enabled. */
  run<ParamsType extends SQLQueryBindings[]>(
    sql: string,
    ...params: ParamsType
  ): Changes {
    this.assertOpen();
    const res = this._db.run(sql, ...params);
    if (
      this.autoSave &&
      !this.readonly &&
      this._db.isDirty &&
      this._db.txBaseSnapshot === null
    ) {
      this.scheduleSave();
    }
    return res;
  }

  /** Compile an uncached prepared `Statement` on the underlying database. */
  prepare<
    ReturnType = unknown,
    ParamsType extends
      | SQLQueryBindings
      | SQLQueryBindings[] = SQLQueryBindings[],
  >(
    sql: string,
    params?: ParamsType,
  ): Statement<
    ReturnType,
    ParamsType extends SQLQueryBindings[] ? ParamsType : [ParamsType]
  > {
    this.assertOpen();
    return this._db.prepare(sql, params);
  }

  /** Compile or retrieve a cached prepared `Statement` on the underlying database. */
  query<
    ReturnType = unknown,
    ParamsType extends
      | SQLQueryBindings
      | SQLQueryBindings[] = SQLQueryBindings[],
  >(
    sql: string,
  ): Statement<
    ReturnType,
    ParamsType extends SQLQueryBindings[] ? ParamsType : [ParamsType]
  > {
    this.assertOpen();
    return this._db.query(sql);
  }

  /** Wrap `fn` in a SQLite transaction and trigger auto-save on commit if enabled. */
  transaction<T extends (...args: never[]) => unknown>(fn: T): T {
    this.assertOpen();
    const wrapped = this._db.transaction(fn);
    const self = this;
    return function (this: unknown, ...args: Parameters<T>): ReturnType<T> {
      const result = wrapped.apply(this, args);
      if (
        self.autoSave &&
        !self.readonly &&
        self._db.isDirty &&
        self._db.txBaseSnapshot === null
      ) {
        self.scheduleSave();
      }
      return result as ReturnType<T>;
    } as T;
  }

  /** Return all user tables, views, indexes, and triggers in the database schema. */
  getSchema(): SchemaItem[] {
    this.assertOpen();
    return this._db.getSchema();
  }

  /** Serialize the current database state into a SQLite 3 binary buffer. */
  serialize(): Uint8Array {
    this.assertOpen();
    return this._db.serialize();
  }

  /** Export the database as a `Uint8Array`, optionally forcing a full B-Tree rebuild. */
  exportBytes(forceFullRebuild = false): Uint8Array {
    this.assertOpen();
    return this._db.exportBytes(forceFullRebuild);
  }

  /**
   * Persist dirty changes to the backing adapter.
   * Uses random-access 4 KB page-level writes (`adapter.savePages`) when possible,
   * wraps writes in `adapter.withLock` when supported, and coalesces concurrent calls.
   * Returns true if bytes were written, false if skipped because DB was clean.
   */
  async save(force = false): Promise<boolean> {
    this.assertOpen();
    if (this.readonly) {
      throw new Error('Cannot save a read-only database.');
    }
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (this.inFlightSave) {
      if (force || this._db.isDirty) {
        this.pendingResave = true;
      }
      await this.inFlightSave;
      if (this.pendingResave && !this.closed) {
        this.pendingResave = false;
        return this.save(force);
      }
      return false;
    }

    if (!force && !this._db.isDirty) {
      return false;
    }

    const doSave = async (): Promise<boolean> => {
      const delta = this._db.exportDelta(false);
      const writeOp = async (): Promise<void> => {
        if (
          delta.kind === 'pages' &&
          delta.writes &&
          delta.writes.length > 0 &&
          typeof this.adapter.savePages === 'function' &&
          this.persistedByteLength === delta.totalBytes
        ) {
          try {
            await this.adapter.savePages(delta.writes, delta.totalBytes);
            return;
          } catch {
            // Fall back to full atomic save if underlying file was removed or resized externally
          }
        }
        await this.adapter.save(delta.bytes);
        this.persistedByteLength = delta.totalBytes;
      };

      if (typeof this.adapter.withLock === 'function') {
        await this.adapter.withLock(writeOp);
      } else {
        await writeOp();
      }
      return true;
    };

    this.inFlightSave = doSave();
    try {
      const wrote = await this.inFlightSave;
      this.inFlightSave = null;
      if (this.pendingResave && !this.closed) {
        this.pendingResave = false;
        await this.save(false);
      }
      return wrote;
    } catch (err) {
      this.inFlightSave = null;
      this.pendingResave = false;
      throw err;
    }
  }

  /**
   * Schedule a debounced background save (no-op in readonly mode).
   */
  scheduleSave(): void {
    if (this.closed || this.readonly) return;
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (!this.closed) {
        void this.save(false);
      }
    }, this.autoSaveDebounceMs);
  }

  /**
   * Discard unsaved in-memory edits and reload the database from storage.
   */
  async reload(): Promise<void> {
    this.assertOpen();
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.inFlightSave) {
      await this.inFlightSave;
    }
    const bytes = await this.adapter.load();
    this._db.close();
    if (bytes && bytes.byteLength > 0) {
      this._db = new Database(bytes);
      this.persistedByteLength = bytes.byteLength;
    } else {
      this._db = Database.createEmpty();
      this.persistedByteLength = null;
    }
  }

  /**
   * Close the database, optionally flushing dirty changes to storage first.
   */
  async close(options: { save?: boolean } = {}): Promise<void> {
    if (this.closed) return;
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const shouldSave = options.save ?? (this.autoSave && !this.readonly);
    if (shouldSave && !this.readonly && this._db.isDirty) {
      await this.save(false);
    } else if (this.inFlightSave) {
      await this.inFlightSave;
    }
    this.closed = true;
    this._db.close();
  }
}
