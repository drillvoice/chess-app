import { mergeRepertoireCopies, sameRepertoire } from '../../opening-trainer/merge-copies';
import type {
  OpeningMoveNode,
  OpeningMoveStats,
  OpeningRepertoire,
} from '../../opening-trainer/types';

// Opening repertoires sync as whole documents, but two copies of one are merged
// move by move (see mergeRepertoireCopies) rather than the newest replacing the
// other, which would discard whatever was drilled on the losing device. Deletes
// propagate as tombstones, mirroring how training sessions reconcile. The move tree and stats are stored as JSON
// strings in the cloud document so arbitrary node-id map keys never collide
// with Firestore field-name restrictions.

/** Dispatched on `window` when sync has changed the stored repertoires. */
export const REPERTOIRES_UPDATED_EVENT = 'cloud-sync:repertoires-updated';

export interface RemoteRepertoire extends OpeningRepertoire {
  /** ISO timestamp present only on tombstoned (deleted) cloud documents. */
  deletedAt?: string;
}

export interface SerializedRepertoire {
  id: string;
  name: string;
  side: OpeningRepertoire['side'];
  createdAt: string;
  updatedAt: string;
  nodesUpdatedAt?: string;
  rootNodeId: string;
  nodes: string;
  stats: string;
}

export function repertoireRecency(repertoire: { updatedAt?: string }): number {
  const parsed = repertoire.updatedAt ? Date.parse(repertoire.updatedAt) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Coerce a value that may be an ISO string or a Firestore Timestamp to ISO. */
function toIsoString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === 'function') {
      return candidate.toDate().toISOString();
    }
    if (typeof candidate.seconds === 'number') {
      return new Date(candidate.seconds * 1000).toISOString();
    }
  }
  return undefined;
}

function parseJsonRecord<T>(value: unknown): Record<string, T> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
    } catch {
      return {};
    }
  }
  if (value && typeof value === 'object') {
    return value as Record<string, T>;
  }
  return {};
}

export function serializeRepertoireForCloud(repertoire: OpeningRepertoire): SerializedRepertoire {
  return {
    id: repertoire.id,
    name: repertoire.name,
    side: repertoire.side,
    createdAt: repertoire.createdAt,
    updatedAt: repertoire.updatedAt,
    // Left out when absent: Firestore rejects undefined.
    ...(repertoire.nodesUpdatedAt ? { nodesUpdatedAt: repertoire.nodesUpdatedAt } : {}),
    rootNodeId: repertoire.rootNodeId,
    nodes: JSON.stringify(repertoire.nodes),
    stats: JSON.stringify(repertoire.stats),
  };
}

export function deserializeRepertoireFromCloud(data: Record<string, unknown>): RemoteRepertoire {
  const nowIso = new Date().toISOString();
  const createdAt = toIsoString(data.createdAt) ?? nowIso;
  const updatedAt = toIsoString(data.updatedAt) ?? createdAt;
  const nodesUpdatedAt = toIsoString(data.nodesUpdatedAt);
  const deletedAt = toIsoString(data.deletedAt);

  return {
    id: String(data.id ?? ''),
    name: typeof data.name === 'string' ? data.name : 'Repertoire',
    side: data.side === 'black' ? 'black' : 'white',
    createdAt,
    updatedAt,
    ...(nodesUpdatedAt ? { nodesUpdatedAt } : {}),
    rootNodeId: typeof data.rootNodeId === 'string' ? data.rootNodeId : 'root',
    nodes: parseJsonRecord<OpeningMoveNode>(data.nodes),
    stats: parseJsonRecord<OpeningMoveStats>(data.stats),
    ...(deletedAt ? { deletedAt } : {}),
  };
}

function stripTombstone(repertoire: RemoteRepertoire): OpeningRepertoire {
  const { deletedAt: _deletedAt, ...rest } = repertoire;
  return rest;
}

export interface RepertoireReconciliation {
  nextLocal: OpeningRepertoire[];
  repertoiresToUpload: OpeningRepertoire[];
  tombstonedIds: string[];
}

/**
 * Merge a realtime cloud snapshot with the local store. A repertoire held on
 * both sides keeps the latest progress of each move from either; cloud tombstones remove local copies unless the local copy was edited
 * after the delete (in which case it is resurrected and re-uploaded).
 *
 * `repertoiresToUpload` covers every copy the cloud's differs from as well as the ones the
 * cloud has never seen — the same reason `reconcileRealtimeSnapshot` does. A
 * repertoire edit reaches Firestore through one fire-and-forget write that is
 * skipped when it runs before Firebase auth resolves, and nothing retries it;
 * restricting the upload set to documents missing from the cloud left such an
 * edit sitting locally forever, because the document itself was already there.
 */
export function reconcileRepertoireSnapshot(
  localRepertoires: OpeningRepertoire[],
  remoteRepertoires: RemoteRepertoire[],
): RepertoireReconciliation {
  const tombstoneRecencyById = new Map<string, number>();
  for (const remote of remoteRepertoires) {
    if (!remote.deletedAt) continue;
    const deletedTs = Date.parse(remote.deletedAt);
    tombstoneRecencyById.set(
      remote.id,
      Number.isNaN(deletedTs) ? repertoireRecency(remote) : deletedTs,
    );
  }

  const tombstonedIdSet = new Set(tombstoneRecencyById.keys());
  const remoteActive = remoteRepertoires.filter((remote) => !tombstonedIdSet.has(remote.id));

  const localSurviving = localRepertoires.filter((local) => {
    const tombstoneRecency = tombstoneRecencyById.get(local.id);
    if (tombstoneRecency == null) return true;
    // A local edit newer than the delete resurrects the repertoire.
    return repertoireRecency(local) > tombstoneRecency;
  });

  const resurrectedIdSet = new Set(
    localSurviving.filter((local) => tombstoneRecencyById.has(local.id)).map((local) => local.id),
  );
  const tombstonedIds = Array.from(tombstoneRecencyById.keys()).filter(
    (id) => !resurrectedIdSet.has(id),
  );

  const byId = new Map<string, OpeningRepertoire>();
  for (const local of localSurviving) {
    byId.set(local.id, local);
  }
  for (const remote of remoteActive) {
    const existing = byId.get(remote.id);
    const cloudCopy = stripTombstone(remote);
    if (!existing) {
      byId.set(remote.id, cloudCopy);
    } else if (repertoireRecency(cloudCopy) >= repertoireRecency(existing)) {
      byId.set(remote.id, mergeRepertoireCopies(cloudCopy, existing));
    } else {
      byId.set(remote.id, mergeRepertoireCopies(existing, cloudCopy));
    }
  }

  const nextLocal = Array.from(byId.values()).sort(
    (a, b) => repertoireRecency(b) - repertoireRecency(a),
  );

  const cloudCopyById = new Map(remoteActive.map((remote) => [remote.id, stripTombstone(remote)]));
  // Compared by content, not `updatedAt`: a merge can hold progress the cloud
  // lacks even when the cloud's copy is the newer one. The echo of an upload is
  // identical, so it does not queue another; ties above go to the cloud so that
  // two devices settle on one version instead of taking turns.
  const repertoiresToUpload = nextLocal.filter((repertoire) => {
    const cloudCopy = cloudCopyById.get(repertoire.id);
    return !cloudCopy || !sameRepertoire(repertoire, cloudCopy);
  });

  return { nextLocal, repertoiresToUpload, tombstonedIds };
}
