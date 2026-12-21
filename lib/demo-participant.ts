import { questionBank } from './mock-data';
import { calculateResult } from './scoring';
import type { Attempt, Package, Store, StoredQuestion } from './types';

export const participantDemoEmail = 'saeful.assegaf@cat.go.id';
export const participantPracticeSlug = 'demo-latihan-ukom-saeful-assegaf';
export const participantHistorySlug = 'demo-riwayat-ukom-saeful-assegaf';
const invitation = 'UKOM-DEMO-SAEFUL';

export function seedParticipantDemo(store: Store, now = Date.now()) {
  const user = store.users.find(u => u.email === participantDemoEmail && u.role === 'peserta');
  if (!user) return;
  user.name = 'Saeful Assegaf';
  // Demo qualification data; existing account ID, email and password remain intact.
  user.creditPoints = Math.max(user.creditPoints ?? 0, 150);
  user.ukomInvitations = [...new Set([...(user.ukomInvitations ?? []), 'UKOM-DEMO-2026', invitation])];
  const questions: StoredQuestion[] = questionBank.map((q, i) => ({ ...structuredClone(q), key: q.id, bankNumber: i + 1,
    mode: q.category === 'TKP' ? 'weighted' : 'binary', status: 'aktif', version: 1 }));
  const createPackage = (slug: string, history: boolean): Package => ({
    slug, title: history ? '[DEMO] Riwayat UKOM Saeful Assegaf' : '[DEMO] Latihan UKOM Saeful Assegaf',
    level: 'Ahli Pertama', description: history ? 'Contoh hasil ujian dan sertifikat pada akun demo Saeful Assegaf.' : 'Paket latihan yang dapat langsung dikerjakan oleh akun demo Saeful Assegaf.',
    startsAt: Date.parse('2026-01-01T00:00:00+07:00'), endsAt: Date.parse('2030-12-31T23:59:00+07:00'), date: '1 Januari 2026', endDate: '31 Desember 2030',
    totalQuestions: questions.length, durationMinutes: 90, passingGrade: 45, status: history ? 'selesai' : 'tersedia',
    publication: history ? 'closed' : 'published', questionIds: questions.map(q => q.id), participantIds: [],
    assignmentRule: { ukomId: invitation, minimumCredit: 100 }, shuffle: true, fullscreen: false, resultsPublished: true, isDemo: true,
    materials: (['TWK', 'TIU', 'TKP'] as const).map(code => ({ code, name: code, count: questions.filter(q => q.category === code).length })),
  });
  if (!store.packages.some(p => p.slug === participantPracticeSlug)) store.packages.push(createPackage(participantPracticeSlug, false));
  if (!store.packages.some(p => p.slug === participantHistorySlug)) store.packages.push(createPackage(participantHistorySlug, true));
  if (store.attempts.some(a => a.userId === user.id && a.slug === participantHistorySlug)) return;
  const startedAt = now - 3 * 86400000, finishedAt = startedAt + 42 * 60000;
  const answers = Object.fromEntries(questions.slice(0, 13).map((q, index) => {
    const desired = index % 4 === 0 ? Math.min(...q.options.map(o => o.score)) : 5;
    return [q.key, q.options.find(o => o.score === desired)!.id];
  }));
  const attempt: Attempt = { id: 'DEMO-SAEFUL-RESULT', userId: user.id, slug: participantHistorySlug,
    exam: structuredClone(store.packages.find(p => p.slug === participantHistorySlug)!), questions, answers, startedAt,
    deadline: startedAt + 90 * 60000, lastSeen: finishedAt, status: 'finished', result: null, lease: 'demo-history', leaseUntil: 0, isDemo: true };
  attempt.result = calculateResult(attempt, finishedAt);
  store.attempts.push(attempt);
  store.events.push({ id: `${attempt.id}:start`, attemptId: attempt.id, kind: 'start', at: startedAt },
    { id: `${attempt.id}:save`, attemptId: attempt.id, kind: 'answer_saved', at: startedAt + 20 * 60000 },
    { id: `${attempt.id}:submit`, attemptId: attempt.id, kind: 'submit', at: finishedAt });
  store.audit.push({ id: 'DEMO-SAEFUL-PREPARED', userId: 'DEMO-ADMIN', action: 'Akun demo peserta Saeful Assegaf: paket latihan dan riwayat hasil disiapkan', at: now });
}
