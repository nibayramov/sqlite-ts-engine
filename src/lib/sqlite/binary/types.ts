import type { CellValue, SchemaObjectType } from '../core/types';

/** Parsed 100-byte SQLite 3 database file header metadata. */
export interface SqliteHeader {
  /** Database page size in bytes (512–65536). */
  pageSize: number;
  /** File format write version (`1` for legacy, `2` for WAL). */
  writeVersion: number;
  /** File format read version (`1` for legacy, `2` for WAL). */
  readVersion: number;
  /** Bytes of unused reserved space at the end of each page. */
  reservedSpace: number;
  /** Usable bytes per page (`pageSize - reservedSpace`). */
  usablePageSize: number;
  /** File change counter incremented on each modifying transaction. */
  fileChangeCounter: number;
  /** Total number of pages in the database file. */
  databaseSizePages: number;
  /** Schema cookie incremented whenever the database schema changes. */
  schemaCookie: number;
  /** Schema format number (1–4). */
  schemaFormat: number;
  /** Database text encoding. */
  textEncoding: 'UTF-8' | 'UTF-16le' | 'UTF-16be';
  /** Application-defined `PRAGMA user_version` integer. */
  userVersion: number;
  /** Application-defined `PRAGMA application_id` integer. */
  applicationId: number;
  /** SQLite version number that last wrote the database file. */
  sqliteVersionNumber: number;
}

/** Row from the `sqlite_master` / `sqlite_schema` catalog table. */
export interface MasterRow {
  /** Schema object kind (`'table'`, `'view'`, `'index'`, or `'trigger'`). */
  type: SchemaObjectType;
  /** Unique name of the schema object. */
  name: string;
  /** Name of the table this object is associated with. */
  tbl_name: string;
  /** 1-based root B-Tree page number (`0` for views and triggers). */
  rootpage: number;
  /** Original `CREATE` SQL statement, or `null` for internal autoindexes. */
  sql: string | null;
}

export interface BTreeRow {
  rowid: number;
  values: CellValue[];
}
