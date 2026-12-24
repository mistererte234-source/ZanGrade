import type { PresenceOperator } from '@/types/zangrade';

const PRESENCE_TTL_MS = 25_000;

declare global {
  var __zangradePresenceMap: Map<string, PresenceOperator> | undefined;
}

function getPresenceMap(): Map<string, PresenceOperator> {
  if (!globalThis.__zangradePresenceMap) {
    globalThis.__zangradePresenceMap = new Map<string, PresenceOperator>();
  }
  return globalThis.__zangradePresenceMap;
}

function pruneExpired(map: Map<string, PresenceOperator>, now: number): void {
  for (const [key, entry] of map.entries()) {
    if (now - entry.lastSeenAt > PRESENCE_TTL_MS) {
      map.delete(key);
    }
  }
}

export function upsertPresence(
  input: Omit<PresenceOperator, 'lastSeenAt'>
): PresenceOperator[] {
  const map = getPresenceMap();
  const now = Date.now();
  pruneExpired(map, now);

  const key = `${input.userId}:${input.operatorId}`;
  map.set(key, {
    ...input,
    lastSeenAt: now,
  });

  return listExamPresence(input.userId, input.examId);
}

export function removePresence(userId: string, operatorId: string): void {
  const map = getPresenceMap();
  map.delete(`${userId}:${operatorId}`);
}

export function listExamPresence(
  userId: string,
  examId: string
): PresenceOperator[] {
  const map = getPresenceMap();
  const now = Date.now();
  pruneExpired(map, now);

  const active: PresenceOperator[] = [];
  for (const entry of map.values()) {
    if (entry.userId === userId && entry.examId === examId) {
      active.push(entry);
    }
  }
  return active.sort((a, b) => a.operatorName.localeCompare(b.operatorName));
}
