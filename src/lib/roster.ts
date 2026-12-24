import type { RosterStudent, Submission } from '@/types/zangrade';

export function normalizeRosterNim(val?: string | null): string {
  if (!val) return '';
  const cleaned = val.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return cleaned.length >= 4 ? cleaned : '';
}

export function normalizeRosterName(val?: string | null): string {
  if (!val) return '';
  const cleaned = val
    .replace(/\(\?\)/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned === 'mahasiswa tanpa nama' || cleaned.length < 3) {
    return '';
  }
  return cleaned;
}

export interface RosterMatchIndex {
  byNim: Map<string, RosterStudent>;
  byName: Map<string, RosterStudent>;
}

export function buildRosterIndex(roster?: RosterStudent[]): RosterMatchIndex {
  const byNim = new Map<string, RosterStudent>();
  const byName = new Map<string, RosterStudent>();
  for (const r of roster || []) {
    const nk = normalizeRosterNim(r.nim);
    if (nk && !byNim.has(nk)) byNim.set(nk, r);
    const mk = normalizeRosterName(r.name);
    if (mk && !byName.has(mk)) byName.set(mk, r);
  }
  return { byNim, byName };
}

export function matchSubmissionToRoster(
  submission: Submission,
  index: RosterMatchIndex
): RosterStudent | null {
  const nk = normalizeRosterNim(submission.student.studentId);
  if (nk) {
    const hit = index.byNim.get(nk);
    if (hit) return hit;
  }
  const mk = normalizeRosterName(submission.student.name);
  if (mk) {
    const hit = index.byName.get(mk);
    if (hit) return hit;
  }
  return null;
}

export function getRosterProgress(
  roster: RosterStudent[] | undefined,
  submissions: Submission[]
): {
  total: number;
  matchedCount: number;
  unmatchedSubmissions: Submission[];
  missingStudents: RosterStudent[];
  matchBySubmissionId: Map<string, RosterStudent>;
  groups: string[];
} {
  const list = roster || [];
  if (list.length === 0) {
    return {
      total: 0,
      matchedCount: 0,
      unmatchedSubmissions: [],
      missingStudents: [],
      matchBySubmissionId: new Map(),
      groups: [],
    };
  }

  const index = buildRosterIndex(list);
  const matchBySubmissionId = new Map<string, RosterStudent>();
  const matchedRosterNims = new Set<string>();
  const unmatchedSubmissions: Submission[] = [];

  for (const sub of submissions) {
    const hit = matchSubmissionToRoster(sub, index);
    if (hit) {
      matchBySubmissionId.set(sub.id, hit);
      matchedRosterNims.add(normalizeRosterNim(hit.nim));
    } else {
      unmatchedSubmissions.push(sub);
    }
  }

  const missingStudents = list.filter(
    (r) => !matchedRosterNims.has(normalizeRosterNim(r.nim))
  );
  const groupSet = new Set<string>();
  for (const r of list) {
    if (r.group) groupSet.add(r.group);
  }

  return {
    total: list.length,
    matchedCount: list.length - missingStudents.length,
    unmatchedSubmissions,
    missingStudents,
    matchBySubmissionId,
    groups: Array.from(groupSet).sort(),
  };
}
