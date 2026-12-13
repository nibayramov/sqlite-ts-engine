import type { Database } from '../engine/database';

/** Kind of object stored in `sqlite_master` / `sqlite_schema`. */
export type SchemaObjectType = 'table' | 'view' | 'index' | 'trigger';

/** Built-in SQLite text collation sequence name. */
export type CollationName = 'BINARY' | 'NOCASE' | 'RTRIM';

/** Metadata describing a single column in a table or view. */
export interface ColumnInfo {
  /** Zero-based column ordinal within the table. */
  cid: number;
  /** Column name. */
  name: string;
  /** Declared SQL type affinity string (e.g. `'INTEGER'`, `'TEXT'`). */
  type: string;
  /** Whether the column has a `NOT NULL` constraint. */
  notnull: boolean;
  /** Raw SQL default value expression, or `null` if none. */
  dflt_value: string | null;
  /** Whether the column is part of the primary key. */
  pk: boolean;
  /** Explicit column collation sequence, if specified. */
  collation?: CollationName;
  /** Whether the column is declared with `AUTOINCREMENT`. */
  autoincrement?: boolean;
  /** Expression string for a generated column, if applicable. */
  generatedExpr?: string;
  /** `true` if a generated column is `STORED`, `false` if `VIRTUAL`. */
  generatedStored?: boolean;
}

/** Draft column definition used by UI/schema-builder helpers like `createTable` and `addColumn`. */
export interface NewColumnDraft {
  /** Column name. */
  name: string;
  /** Declared SQL type string. */
  type: string;
  /** Whether the column is a primary key. */
  pk: boolean;
  /** Whether the column disallows `NULL` values. */
  notnull: boolean;
  /** Default value expression string (empty string for none). */
  dflt_value: string;
}

/** Metadata describing a single column or expression entry in an index definition. */
export interface IndexColumnInfo {
  /** Indexed column name or expression text. */
  name: string;
  /** Sort direction for this index key (`'ASC'` or `'DESC'`). */
  order?: 'ASC' | 'DESC';
  /** Collation sequence applied to this index key, if specified. */
  collation?: string;
  /** Whether this index key is an expression rather than a plain column reference. */
  isExpression?: boolean;
}

/** High-level schema catalog entry returned by `Database.getSchema()` and `readSchema()`. */
export interface SchemaItem {
  /** Object name. */
  name: string;
  /** Schema object kind (`'table'`, `'view'`, `'index'`, or `'trigger'`). */
  type: SchemaObjectType;
  /** Original `CREATE` DDL statement, or `null` for internal autoindexes. */
  sql: string | null;
  /** Associated table name for indexes and triggers. */
  tableName?: string;
  /** Whether an index enforces uniqueness. */
  unique?: boolean;
  /** `WHERE` filter expression for a partial index, if present. */
  partialWhere?: string;
  /** Indexed column definitions for index items. */
  indexColumns?: IndexColumnInfo[];
  /** Cached row count for table items. */
  rowCount?: number;
  /** Column definitions for table and view items. */
  columns?: ColumnInfo[];
}

/** JavaScript value stored in a SQLite result cell. */
export type CellValue = string | number | bigint | Uint8Array | null;

/** Result of executing a single SQL statement via `execRaw()` or `executeSql()`. */
export interface QueryResult {
  /** Result column names in order. */
  columns: string[];
  /** Result rows as arrays of cell values aligned with `columns`. */
  values: CellValue[][];
  /** Optional zero-based source row indices corresponding to each row in `values`. */
  rowIndices?: number[];
  /** Execution duration in milliseconds. */
  executionTimeMs: number;
  /** Number of rows inserted, updated, or deleted by a DML statement. */
  rowsAffected?: number;
  /** Internal flag indicating `values` contains freshly allocated row arrays. */
  freshRows?: boolean;
}

/** Materialized column names and row matrix for a table or view. */
export interface TableData {
  /** Column names in table definition order. */
  columns: string[];
  /** All rows as arrays of cell values. */
  rows: CellValue[][];
}

export type RowScope = Record<string, CellValue>;

export type RowTuple = (CellValue[] | null)[];

export interface CompiledSource {
  alias: string;
  tableName: string;
  columns: string[];
  colMap: Map<string, number>;
  collations?: (CollationName | undefined)[];
}

export type CompiledExprFn = (
  tuple: RowTuple,
  outVals?: CellValue[],
  aggVals?: CellValue[],
  winVals?: CellValue[],
) => CellValue;

/** Any binary `ArrayBufferView` accepted as a SQLite BLOB binding or function result. */
export type TypedArrayLike =
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array
  | Float32Array
  | Float64Array
  | BigInt64Array
  | BigUint64Array
  | DataView;

/** Primitive or binary value accepted for a single SQL query parameter. */
export type SQLQueryBindingValue =
  | string
  | bigint
  | TypedArrayLike
  | ArrayBufferLike
  | number
  | boolean
  | null;

/** Positional parameter value or named parameter map passed to `Database.run()` / `Statement` methods. */
export type SQLQueryBindings =
  | SQLQueryBindingValue
  | Record<string, SQLQueryBindingValue>;

/** Return value accepted from custom SQL scalar and aggregate functions. */
export type SQLFunctionResult =
  | string
  | bigint
  | TypedArrayLike
  | ArrayBufferLike
  | number
  | boolean
  | null
  | undefined;

/** Options for opening a `Database` connection (compatible with `bun:sqlite`). */
export interface DatabaseOptions {
  /** Open the database in read-only mode. Cannot be combined with `create` or `readwrite`. */
  readonly?: boolean | undefined;
  /** Create the database file if it does not already exist. Default: `true`. */
  create?: boolean | undefined;
  /** Open the database for reading and writing. */
  readwrite?: boolean | undefined;
  /** Return 64-bit integers as `bigint` instead of `number`. Default: `false`. */
  safeIntegers?: boolean | undefined;
  /** Throw on missing/unused named parameters and allow binding without prefix characters (`$`, `:`, `@`). Default: `false`. */
  strict?: boolean | undefined;
}

/** Summary of mutations performed by `Database.run()`, `Database.exec()`, or `Statement.run()`. */
export interface Changes {
  /** Total number of rows modified by the executed statement(s). */
  changes: number;
  /** Rowid of the most recently inserted row (`bigint` when `safeIntegers` is enabled). */
  lastInsertRowid: number | bigint;
}

/** Configuration options for custom SQL functions registered via `Database.function()` or `Database.aggregate()`. */
export interface FunctionOptions {
  /** Allow the function to accept any number of arguments instead of matching `fn.length`. */
  varargs?: boolean | undefined;
  /** Mark the function as deterministic (always returning the same output for identical inputs). */
  deterministic?: boolean | undefined;
  /** Restrict the function to top-level SQL statements (disallowing use inside triggers/views). */
  directOnly?: boolean | undefined;
  /** Pass 64-bit integer arguments to the callback as `bigint`. */
  safeIntegers?: boolean | undefined;
}

export type BivariantCallback<Args extends unknown[], R> = {
  bivarianceHack(...args: Args): R;
}['bivarianceHack'];

/** Options and callbacks defining a custom SQL aggregate or window function registered via `Database.aggregate()`. */
export interface AggregateOptions<T = unknown> extends FunctionOptions {
  /** Initial accumulator value, or a factory function invoked for each aggregate group. */
  start?: T | (() => T) | undefined;
  /** Called for each row in the group to fold row arguments into the accumulator. */
  step: BivariantCallback<[accumulator: T, ...args: unknown[]], T | undefined>;
  /** Optional inverse callback used when sliding window frames remove a row from the group. */
  inverse?:
    | BivariantCallback<[accumulator: T, ...args: unknown[]], T | undefined>
    | null
    | undefined;
  /** Optional finalizer that transforms the accumulator into the SQL result value. */
  result?:
    | BivariantCallback<[accumulator: T], SQLFunctionResult>
    | null
    | undefined;
}

/** Callback invoked when a row is inserted, updated, or deleted via `Database.onInsert`, `onUpdate`, or `onDelete`. */
export type UpdateHook = (
  this: Database,
  database: Database,
  tableName: string,
  rowid: number | bigint,
  schemaName: string,
) => void;

/** Runtime SQLite storage class name returned by `Statement.columnTypes`. */
export type ColumnTypeName =
  | 'INTEGER'
  | 'FLOAT'
  | 'TEXT'
  | 'BLOB'
  | 'NULL'
  | null;
