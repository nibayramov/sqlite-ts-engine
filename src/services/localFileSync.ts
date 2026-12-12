/**
 * Client-side File System Access API & IndexedDB session handle helpers
 * for Hybrid (OPFS + local OS file sync) persistence.
 */

interface WritableFileStreamLike {
  write(data: Uint8Array | Blob): Promise<void>;
  seek?(position: number): Promise<void>;
  truncate?(size: number): Promise<void>;
  close(): Promise<void>;
}

export interface LocalFileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(options?: {
    keepExistingData?: boolean;
  }): Promise<WritableFileStreamLike>;
  queryPermission?: (descriptor?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<PermissionState>;
}

interface PickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface WindowWithFsAccess {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: PickerAcceptType[];
  }) => Promise<LocalFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: PickerAcceptType[];
  }) => Promise<LocalFileHandleLike>;
}

interface DataTransferItemWithHandle extends DataTransferItem {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
}

interface PersistedSessionMeta {
  fileName: string;
  fileSize: number;
  updatedAt: number;
  handle: LocalFileHandleLike | null;
}

const SQLITE_PICKER_TYPES: PickerAcceptType[] = [
  {
    description: 'SQLite Database',
    accept: {
      'application/x-sqlite3': ['.sqlite', '.sqlite3', '.db', '.db3'],
    },
  },
];

const IDB_NAME = 'sqlite_lens_hybrid_sync_v1';
const IDB_STORE = 'sessions';
const ACTIVE_SESSION_KEY = 'active';

export const FS_ACCESS_FLAG_URL = 'chrome://flags/#file-system-access-api';

type FileSystemAccessStatus =
  | { supported: true }
  | {
      supported: false;
      reason: 'insecure-context' | 'disabled-or-unsupported';
      flagUrl: string;
    };

export function supportsFileSystemAccess(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as WindowWithFsAccess;
  return (
    typeof win.showOpenFilePicker === 'function' &&
    typeof win.showSaveFilePicker === 'function'
  );
}

export function getFileSystemAccessStatus(): FileSystemAccessStatus {
  if (supportsFileSystemAccess()) {
    return { supported: true };
  }
  const isInsecure =
    typeof window !== 'undefined' && window.isSecureContext === false;
  return {
    supported: false,
    reason: isInsecure ? 'insecure-context' : 'disabled-or-unsupported',
    flagUrl: FS_ACCESS_FLAG_URL,
  };
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export async function pickLocalSqliteFile(): Promise<{
  file: File;
  handle: LocalFileHandleLike;
} | null> {
  if (!supportsFileSystemAccess()) return null;
  const win = window as unknown as WindowWithFsAccess;
  if (!win.showOpenFilePicker) return null;
  const handles = await win.showOpenFilePicker({
    multiple: false,
  });
  const handle = handles[0];
  if (!handle) return null;
  const file = await handle.getFile();
  return { file, handle };
}

export async function pickSaveLocalSqliteFile(
  suggestedName: string,
): Promise<LocalFileHandleLike | null> {
  if (!supportsFileSystemAccess()) return null;
  const win = window as unknown as WindowWithFsAccess;
  if (!win.showSaveFilePicker) return null;
  const handle = await win.showSaveFilePicker({
    suggestedName,
    types: SQLITE_PICKER_TYPES,
  });
  return handle ?? null;
}

export async function extractDroppedFile(
  dataTransfer: DataTransfer,
): Promise<{ file: File; handle: LocalFileHandleLike | null } | null> {
  const items = dataTransfer.items;
  if (items && items.length > 0) {
    const firstItem = items[0] as DataTransferItemWithHandle;
    if (typeof firstItem.getAsFileSystemHandle === 'function') {
      try {
        const fsHandle = await firstItem.getAsFileSystemHandle();
        if (fsHandle && fsHandle.kind === 'file') {
          const handle = fsHandle as unknown as LocalFileHandleLike;
          const file = await handle.getFile();
          return { file, handle };
        }
      } catch {
        // Fall through to standard DataTransfer.files
      }
    }
  }

  const file = dataTransfer.files?.[0];
  if (!file) return null;
  return { file, handle: null };
}

export async function ensureHandleWritePermission(
  handle: LocalFileHandleLike,
  requestIfNeeded: boolean,
): Promise<boolean> {
  const opts = { mode: 'readwrite' as const };
  if (typeof handle.queryPermission === 'function') {
    const current = await handle.queryPermission(opts);
    if (current === 'granted') return true;
  }
  if (!requestIfNeeded) return false;
  if (typeof handle.requestPermission === 'function') {
    const next = await handle.requestPermission(opts);
    return next === 'granted';
  }
  return true;
}

function openSessionDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function runSessionTx<T>(
  mode: IDBTransactionMode,
  fallback: T,
  op: (store: IDBObjectStore) => IDBRequest | undefined,
): Promise<T> {
  const idb = await openSessionDb();
  if (!idb) return fallback;
  return new Promise<T>((resolve) => {
    const finish = (value: T) => {
      idb.close();
      resolve(value);
    };
    try {
      const tx = idb.transaction(IDB_STORE, mode);
      const req = op(tx.objectStore(IDB_STORE));
      if (mode === 'readonly' && req) {
        req.onsuccess = () => finish((req.result as T | undefined) ?? fallback);
        req.onerror = () => finish(fallback);
      } else {
        tx.oncomplete = () => finish(fallback);
        tx.onerror = () => finish(fallback);
      }
    } catch {
      finish(fallback);
    }
  });
}

export function savePersistedSessionMeta(
  meta: PersistedSessionMeta,
): Promise<void> {
  return runSessionTx('readwrite', undefined, (store) => {
    store.put(meta, ACTIVE_SESSION_KEY);
    return undefined;
  });
}

export function loadPersistedSessionMeta(): Promise<PersistedSessionMeta | null> {
  return runSessionTx<PersistedSessionMeta | null>('readonly', null, (store) =>
    store.get(ACTIVE_SESSION_KEY),
  );
}

export function clearPersistedSessionMeta(): Promise<void> {
  return runSessionTx('readwrite', undefined, (store) => {
    store.delete(ACTIVE_SESSION_KEY);
    return undefined;
  });
}
