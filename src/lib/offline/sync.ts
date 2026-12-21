import { supabase } from "@/integrations/supabase/client";
import { archiveSynced, outboxAdd, outboxList, outboxRemove, outboxUpdate, type OutboxOp } from "./store";
import { bootstrapOfflineData, getBootstrapProgress } from "./bootstrap";

export type SyncState = {
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSyncAt: string | null;
  lastError: string | null;
};

let state: SyncState = {
  online: typeof window !== "undefined" && window.conetecDesktop ? false : typeof navigator === "undefined" ? true : navigator.onLine,
  syncing: false,
  pending: 0,
  lastSyncAt: null,
  lastError: null,
};
let syncPromise: Promise<{ sent: number; failed: number }> | null = null;
let syncRequestedWhileRunning = false;
let forceDownloadQueued = false;

const listeners = new Set<() => void>();

function emit(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSyncState(): SyncState {
  return state;
}

export function isOffline(): boolean {
  if (typeof window !== "undefined" && window.conetecDesktop) return true;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  return state.online === false;
}

async function refreshPending() {
  const list = await outboxList();
  emit({ pending: list.length });
}

/** Met une opération en file d'attente (utilisée hors ligne). */
export async function queueOperation(
  kind: OutboxOp["kind"],
  label: string,
  payload: Record<string, unknown>,
  id?: string,
): Promise<OutboxOp> {
  if (typeof window !== "undefined" && window.conetecDesktop) {
    const operationId = id ?? crypto.randomUUID();
    const { error } = await supabase.rpc("sync_apply_operation", {
      _client_op_id: operationId,
      _kind: kind,
      _payload: payload as never,
    });
    if (error) throw error;
    return { id: operationId, kind, label, payload, createdAt: new Date().toISOString(), tries: 0 };
  }
  const op = await outboxAdd({ kind, label, payload }, id);
  await refreshPending();
  void syncNow();
  return op;
}

async function pushOne(op: OutboxOp): Promise<boolean> {
  const { error } = await supabase.rpc("sync_apply_operation", {
    _client_op_id: op.id,
    _kind: op.kind,
    _payload: op.payload as never,
  });
  if (error) {
    // Erreur métier définitive (stock, droits) : on garde l'opération avec le message.
    await outboxUpdate(op.id, { tries: op.tries + 1, error: error.message });
    return false;
  }
  await archiveSynced(op);
  await outboxRemove(op.id);
  return true;
}

/** Rejoue la file d'attente. Sans réseau ou sans session, ne fait rien. */
export function syncNow(forceDownload = false): Promise<{ sent: number; failed: number }> {
  if (typeof window !== "undefined" && window.conetecDesktop) {
    emit({ online: false, syncing: false });
    return Promise.resolve({ sent: 0, failed: 0 });
  }
  if (syncPromise) {
    syncRequestedWhileRunning = true;
    if (forceDownload) forceDownloadQueued = true;
    return syncPromise;
  }
  forceDownloadQueued = forceDownload;
  syncPromise = (async () => {
    let result = { sent: 0, failed: 0 };
    do {
      syncRequestedWhileRunning = false;
      const force = forceDownloadQueued;
      forceDownloadQueued = false;
      result = await runSync(force);
    } while (syncRequestedWhileRunning);
    return result;
  })().finally(() => {
    syncPromise = null;
  });
  return syncPromise;
}

async function runSync(forceDownload: boolean): Promise<{ sent: number; failed: number }> {
  if (state.syncing) return { sent: 0, failed: 0 };
  if (isOffline() && !forceDownload) {
    emit({ online: false });
    await refreshPending();
    return { sent: 0, failed: 0 };
  }
  emit({ syncing: true, lastError: null });
  let sent = 0;
  let failed = 0;
  try {
    const list = await outboxList();
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) {
      emit({ lastError: "Session expirée : reconnectez-vous pour synchroniser." });
      return { sent: 0, failed: list.length };
    }
    for (const op of list) {
      try {
        const ok = await pushOne(op);
        if (ok) sent += 1;
        else failed += 1;
      } catch (e) {
        failed += 1;
        await outboxUpdate(op.id, { tries: op.tries + 1, error: (e as Error).message });
      }
    }
    // Push first, then pull, including launches with an empty queue.
    await bootstrapOfflineData(session.session.user.id, forceDownload || sent > 0);
    const download = getBootstrapProgress();
    emit({
      lastSyncAt: download.ready && !download.error ? new Date().toISOString() : state.lastSyncAt,
      lastError: failed > 0 ? `${failed} opération(s) en échec` : download.error,
    });
  } catch (error) {
    emit({ lastError: error instanceof Error ? error.message : String(error) });
  } finally {
    await refreshPending();
    emit({ syncing: false });
  }
  return { sent, failed };
}

/** Réessaie immédiatement une opération précise de la file d'attente. */
export async function retryOperation(id: string): Promise<boolean> {
  if (typeof window !== "undefined" && window.conetecDesktop) return false;
  const list = await outboxList();
  if (!list.some((op) => op.id === id)) return false;
  if (isOffline()) return false;
  await syncNow();
  return !(await outboxList()).some((op) => op.id === id);
}

/** Abandonne définitivement une opération en échec. */
export async function discardOperation(id: string): Promise<void> {
  await outboxRemove(id);
  await refreshPending();
}

let started = false;

/** Vérifie réellement la disponibilité du serveur (navigator.onLine ment souvent). */
async function probeConnectivity(): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const { error } = await supabase.from("shop_settings")
      .select("shop_id", { head: true }).limit(1).abortSignal(controller.signal);
    return !error;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Démarre la surveillance réseau et la synchronisation automatique en arrière-plan
 * (montée une seule fois au niveau de l'application, quelle que soit la page ouverte).
 */
export function startSyncEngine(): () => void {
  if (typeof window === "undefined" || started) return () => {};
  if (window.conetecDesktop) {
    emit({ online: false, syncing: false });
    return () => {};
  }
  started = true;

  const onOnline = () => {
    void tick(true);
  };
  const onOffline = () => emit({ online: false });
  const onWake = () => { if (!document.hidden) void tick(); };

  async function tick(reconnected = false) {
    const reachable = await probeConnectivity();
    const wasOffline = !state.online;
    if (reachable !== state.online) emit({ online: reachable });
    if (reachable) {
      await syncNow(wasOffline || reconnected);
    }
  }

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  window.addEventListener("focus", onWake);
  document.addEventListener("visibilitychange", onWake);
  const timer = window.setInterval(() => void tick(), 30_000);

  void refreshPending();
  void tick();

  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("focus", onWake);
    document.removeEventListener("visibilitychange", onWake);
    window.clearInterval(timer);
    started = false;
  };
}

