import { questionBank } from './mock-data';
import { evaluateEligibility, defaultAssignmentRule } from './eligibility';
import { calculateResult } from './scoring';
import type { Attempt, Package, Store, StoredQuestion } from './types';

const fixtureSlug = 'demo-hasil-dan-pengawasan-ukom';
const invitation = 'UKOM-SIMULASI-PANTAU';
const duration = 90 * 60000;

function fixtureQuestions(): StoredQuestion[] {
  return questionBank.map((q, index) => ({ ...structuredClone(q), key: q.id, bankNumber: index + 1,
    mode: q.category === 'TKP' ? 'weighted' : 'binary', version: 1, status: 'aktif' }));
}
function answersFor(questions: StoredQuestion[], count: number, variant = 0) {
  return Object.fromEntries(questions.slice(0, count).map((q, index) => {
    const desired = variant % 2 === 0 ? (index % 5 === 0 ? 0 : 5) : (index % 3 === 0 ? 5 : 0);
    const option = q.options.find(o => o.score === desired) ?? q.options.find(o => o.score === (variant % 2 ? 2 : 4)) ?? q.options[0];
    return [q.key, option.id];
  }));
}

export function seedDemoActivity(store: Store, now = Date.now()) {
  if (store.packages.some(p => p.slug === fixtureSlug)) return;
  const candidates = store.users.filter(u => u.id.startsWith('DUMMY-PST-') && evaluateEligibility(u, defaultAssignmentRule).eligible).slice(0, 16);
  if (candidates.length < 16) return;
  const questions = fixtureQuestions();
  const exam: Package = {
    slug: fixtureSlug, title: '[DEMO] UKOM Hasil & Pengawasan', level: 'Ahli Pertama', description: 'Paket simulasi untuk mencoba hasil ujian dan pengawasan. Bukan pelaksanaan ujian peserta nyata.',
    startsAt: Date.parse('2026-01-01T00:00:00+07:00'), endsAt: Date.parse('2030-12-31T23:59:00+07:00'),
    date: '1 Januari 2026', endDate: '31 Desember 2030', totalQuestions: questions.length, durationMinutes: 90, passingGrade: 45,
    status: 'tersedia', publication: 'published', assignmentRule: { ukomId: invitation, minimumCredit: 100 },
    questionIds: questions.map(q => q.id), participantIds: candidates.map(u => u.id), shuffle: false, fullscreen: true, resultsPublished: true, isDemo: true,
    materials: (['TWK', 'TIU', 'TKP'] as const).map(code => ({ code, name: code, count: questions.filter(q => q.category === code).length })),
  };
  store.packages.push(exam);
  candidates.forEach((user, index) => {
    if (!user.ukomInvitations?.includes(invitation)) user.ukomInvitations = [...(user.ukomInvitations ?? []), invitation];
    const live = index >= 12, startedAt = now - (live ? (index - 10) * 60000 : (2 + index) * 3600000);
    const a: Attempt = {
      id: `DEMO-ACTIVITY-${String(index + 1).padStart(2, '0')}`, userId: user.id, slug: fixtureSlug, exam: structuredClone(exam), questions: structuredClone(questions),
      answers: answersFor(questions, live ? 4 + index % 6 : index % 3 === 0 ? 13 : 15, index), startedAt, deadline: startedAt + duration,
      lastSeen: live ? 0 : startedAt + 45 * 60000, status: live ? 'active' : 'finished', result: null, lease: 'demo-read-only', leaseUntil: 0, isDemo: true,
    };
    if (live) a.demoScenario = { connection: index === 15 ? 'disconnected' : 'online', offsetSeconds: (index - 12) * 75, anchor: now };
    else a.result = calculateResult(a, startedAt + (35 + index) * 60000);
    store.attempts.push(a);
    store.events.push({ id: `${a.id}:start`, attemptId: a.id, kind: 'start', at: startedAt });
    if (!live) {
      store.events.push({ id: `${a.id}:save`, attemptId: a.id, kind: 'answer_saved', at: startedAt + 15 * 60000 }, { id: `${a.id}:submit`, attemptId: a.id, kind: 'submit', at: a.result!.finishedAt });
    }
  });
  store.audit.push({ id: 'DEMO-ACTIVITY-SEED', userId: 'DEMO-ADMIN', action: 'Data simulasi: 12 hasil ujian dan 4 sesi pengawasan ditambahkan', at: now });
  refreshDemoMonitoring(store, now);
}

/** Only marked fixture sessions use a repeating clock. Real attempts retain their own deadline. */
export function refreshDemoMonitoring(store: Store, now = Date.now()) {
  let changed = false;
  for (const a of store.attempts) {
    if (!a.isDemo || !a.demoScenario || a.status !== 'active') continue;
    const disconnected = a.demoScenario.connection === 'disconnected';
    const frameAt = a.lastSeen + (disconnected ? 90000 : 2000);
    if (Math.abs(now - frameAt) < 10000) continue;
    const elapsed = ((Math.max(0, Math.floor((now - a.demoScenario.anchor) / 1000)) + a.demoScenario.offsetSeconds) % 360) + 600;
    a.startedAt = now - elapsed * 1000; a.deadline = a.startedAt + duration; a.lastSeen = now - (disconnected ? 90000 : 2000);
    a.answers = answersFor(a.questions, 3 + Math.floor((elapsed - 600) / 30), 0);
    const timeline = [
      { id: `${a.id}:start`, attemptId: a.id, kind: 'start', at: a.startedAt },
      { id: `${a.id}:save`, attemptId: a.id, kind: 'answer_saved', at: a.lastSeen - 120000 },
      { id: `${a.id}:hidden`, attemptId: a.id, kind: 'hidden', at: a.lastSeen - 90000 },
      { id: `${a.id}:visible`, attemptId: a.id, kind: 'visible', at: a.lastSeen - 80000 },
      { id: `${a.id}:fullscreen`, attemptId: a.id, kind: 'fullscreen_exit', at: a.lastSeen - 30000 },
    ];
    const ids = new Set(timeline.map(e => e.id));
    store.events = [...store.events.filter(e => !ids.has(e.id)), ...timeline];
    changed = true;
  }
  return changed;
}
