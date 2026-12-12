import { existsSync, readFileSync } from 'node:fs';
import { writeFileAtomicSync } from './adapters/nodeFile';
import { registerSyncFileHooks } from './engine/database';

registerSyncFileHooks({
  existsSync(path: string): boolean {
    return existsSync(path);
  },
  readFileSync(path: string): Uint8Array {
    const buf = readFileSync(path);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  },
  writeFileSync(path: string, bytes: Uint8Array): void {
    writeFileAtomicSync(path, bytes);
  },
});

export {
  NodeFileStorageAdapter,
  type NodeFileStorageOptions,
  openFileDatabase,
  openFileDatabaseSync,
  saveFileDatabaseSync,
} from './adapters/nodeFile';
export * from './index';
export { default } from './index';
