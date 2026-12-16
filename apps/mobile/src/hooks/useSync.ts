/**
 * Sync hook — triggers queue drain and reports results.
 */
import { useState, useCallback } from 'react';
import { syncQueue, type SyncResult } from '../api/sync';
import { pendingCount } from '../db/queue';
import { useAuth } from '../context/AuthContext';

export function useSync() {
  const { token } = useAuth();
  const [syncing, setSyncing]       = useState(false);
  const [lastResult, setLastResult] = useState<SyncResult | null>(null);
  const [queueSize, setQueueSize]   = useState(() => pendingCount());

  const sync = useCallback(async () => {
    if (!token) return;
    setSyncing(true);
    try {
      const result = await syncQueue(token);
      setLastResult(result);
      setQueueSize(pendingCount());
    } finally {
      setSyncing(false);
    }
  }, [token]);

  const refreshCount = useCallback(() => {
    setQueueSize(pendingCount());
  }, []);

  return { syncing, lastResult, queueSize, sync, refreshCount };
}
