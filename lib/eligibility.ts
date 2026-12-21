import type { AssignmentRule, Attempt, Store, User } from './types';

// These values are demo configuration, not an official credit threshold.
export const defaultAssignmentRule: AssignmentRule = { ukomId: 'UKOM-DEMO-2026', minimumCredit: 100 };

export function evaluateEligibility(user: User, rule: AssignmentRule) {
  const reasons: string[] = [];
  if (user.role !== 'peserta') reasons.push('Akun bukan peserta');
  if (typeof user.creditPoints !== 'number' || !Number.isFinite(user.creditPoints) || user.creditPoints < 0) reasons.push('Angka kredit belum tersedia');
  else if (user.creditPoints < rule.minimumCredit) reasons.push(`Angka kredit ${user.creditPoints} belum mencapai ${rule.minimumCredit}`);
  if (!user.ukomInvitations?.includes(rule.ukomId.trim())) reasons.push(`Belum mendapat undangan ${rule.ukomId.trim()}`);
  return { eligible: reasons.length === 0, reasons };
}

export function eligibleParticipantIds(users: User[], rule: AssignmentRule) {
  return users.filter(user => evaluateEligibility(user, rule).eligible).map(user => user.id);
}

/** participantIds is a derived cache. Existing attempts keep access to their session/history. */
export function reconcileAssignments(store: Store) {
  let changed = false;
  const startedByPackage = new Map<string, Set<string>>();
  for (const attempt of store.attempts) {
    if (!startedByPackage.has(attempt.slug)) startedByPackage.set(attempt.slug, new Set());
    startedByPackage.get(attempt.slug)!.add(attempt.userId);
  }
  for (const exam of store.packages) {
    if (!exam.assignmentRule) { exam.assignmentRule = { ...defaultAssignmentRule }; changed = true; }
    const ids = [...new Set([...eligibleParticipantIds(store.users, exam.assignmentRule), ...(startedByPackage.get(exam.slug) ?? [])])];
    if (JSON.stringify(ids) !== JSON.stringify(exam.participantIds)) { exam.participantIds = ids; changed = true; }
  }
  return changed;
}

export function assignmentPreview(store: { users: User[]; attempts: Pick<Attempt, 'userId' | 'slug'>[] }, rule: AssignmentRule, slug?: string) {
  const started = new Set(store.attempts.filter(a => a.slug === slug).map(a => a.userId));
  const rows = store.users.filter(u => u.role === 'peserta').map(user => {
    const evaluation = evaluateEligibility(user, rule);
    return { id: user.id, name: user.name, nip: user.nip, institution: user.institution, creditPoints: user.creditPoints ?? null,
      invited: user.ukomInvitations?.includes(rule.ukomId.trim()) ?? false, ...evaluation, retained: !evaluation.eligible && started.has(user.id) };
  });
  return { rows, total: rows.length, eligibleCount: rows.filter(r => r.eligible).length, retainedCount: rows.filter(r => r.retained).length,
    excludedCount: rows.filter(r => !r.eligible && !r.retained).length };
}
export type AssignmentPreview = ReturnType<typeof assignmentPreview>;
