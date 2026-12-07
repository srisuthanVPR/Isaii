import { openDB } from 'idb';

const DB_NAME = 'gramaforge_offline_db';
const DB_VERSION = 1;

/**
 * Offline-first IndexedDB store for Artisan PWA.
 * Stores ONLY non-sensitive operational data (assigned tasks, queued attendance/production logs, sync timestamps).
 * Never stores passwords, long-lived auth tokens, or sensitive payroll bank records.
 */
async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('tasks')) {
        db.createObjectStore('tasks', { keyPath: '_id' });
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        db.createObjectStore('syncQueue', { keyPath: 'idempotencyKey' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    },
  });
}

export async function cacheAssignedTasks(tasks = []) {
  const db = await getDb();
  const tx = db.transaction(['tasks', 'meta'], 'readwrite');
  await tx.objectStore('tasks').clear();
  for (const t of tasks) {
    await tx.objectStore('tasks').put(t);
  }
  await tx.objectStore('meta').put({ key: 'lastSyncedAt', value: new Date().toISOString() });
  await tx.done;
}

export async function getCachedTasks() {
  const db = await getDb();
  return db.getAll('tasks');
}

export async function enqueueOfflineOperation(type, payload) {
  const db = await getDb();
  const idempotencyKey = `offline-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item = {
    idempotencyKey,
    type,
    payload,
    createdAt: new Date().toISOString(),
    retries: 0,
  };
  await db.put('syncQueue', item);
  return item;
}

export async function getPendingQueue() {
  const db = await getDb();
  return db.getAll('syncQueue');
}

export async function clearSyncedQueueItems(keys = []) {
  const db = await getDb();
  const tx = db.transaction('syncQueue', 'readwrite');
  for (const k of keys) {
    await tx.store.delete(k);
  }
  await tx.done;
}

export async function getLastSyncedAt() {
  const db = await getDb();
  const row = await db.get('meta', 'lastSyncedAt');
  return row?.value || null;
}
