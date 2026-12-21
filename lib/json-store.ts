import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import type { Store } from './types';
import { upgradeDemo } from './demo-upgrade';
import { reconcileAssignments } from './eligibility';

export function storePath() {
  return process.env.DEMO_DATA_FILE || (process.env.VERCEL ? path.join(tmpdir(), 'cat-demo', 'store.json') : path.join(process.cwd(), 'data', 'runtime', 'store.json'));
}
function write(data: Store) {
  const destination = storePath(); mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.${randomUUID()}.tmp`;
  writeFileSync(temporary, JSON.stringify(data, null, 2), 'utf8');
  // Windows scanners/editors can briefly hold the destination without allowing rename.
  // Retry the atomic replacement; never delete the existing data to work around a lock.
  for (let attempt = 0; ; attempt++) {
    try { renameSync(temporary, destination); break; }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '') || attempt >= 7) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15 * (attempt + 1));
    }
  }
}
export function readStore(): Store {
  const destination = storePath();
  if (!existsSync(destination)) write(JSON.parse(readFileSync(path.join(process.cwd(), 'data', 'demo.json'), 'utf8')));
  const data = JSON.parse(readFileSync(destination, 'utf8')) as Store;
  if (upgradeDemo(data)) { reconcileAssignments(data); write(data); }
  return data;
}
/** Synchronous read/modify/atomic-rename: no interleaving between requests in one Node process.
 * Demo only: /tmp is per instance on Vercel, not a durable multi-instance datastore. */
export function changeStore<T>(work: (data: Store) => T): T { const data = readStore(); const result = work(data); write(data); return result; }
