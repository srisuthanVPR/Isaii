import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import {
  cacheAssignedTasks,
  clearSyncedQueueItems,
  enqueueOfflineOperation,
  getLastSyncedAt,
  getPendingQueue,
} from '../services/offlineDb';
import { useAuth } from '../context/AuthContext';

export function useOfflineSync() {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      const [queue, ts] = await Promise.all([getPendingQueue(), getLastSyncedAt()]);
      setPendingCount(queue.length);
      setLastSyncedAt(ts);
    } catch {
      // Ignore IndexedDB unavailability in restricted environments
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!user || !navigator.onLine) return;
    setSyncing(true);
    try {
      const queue = await getPendingQueue();
      if (queue.length > 0) {
        const res = await api.post('/sync/batch', { operations: queue });
        const results = res.data?.data?.results || [];
        const doneKeys = results
          .filter((r) => ['synced', 'deduplicated', 'conflict_resolved_existing'].includes(r.status))
          .map((r) => r.idempotencyKey);
        if (doneKeys.length > 0) {
          await clearSyncedQueueItems(doneKeys);
        }
      }

      if (user.role === 'artisan') {
        const boot = await api.get('/sync/bootstrap');
        await cacheAssignedTasks(boot.data?.data?.tasks || []);
      }
      await refreshStatus();
    } catch {
      // Retain queue items for next retry
    } finally {
      setSyncing(false);
    }
  }, [user, refreshStatus]);

  useEffect(() => {
    refreshStatus();
    const onOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshStatus, syncNow]);

  const queueAction = async (type, payload) => {
    const item = await enqueueOfflineOperation(type, payload);
    await refreshStatus();
    return item;
  };

  return { isOnline, pendingCount, lastSyncedAt, syncing, syncNow, queueAction, refreshStatus };
}
