const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'acat-test-'));
process.env.DEMO_DATA_FILE = path.join(directory, 'store.json');
const seed = fs.readFileSync('data/demo.json', 'utf8');
const { readStore, changeStore } = require('../lib/json-store.ts');
const { defaultAdaptive, estimateAbility, probability } = require('../lib/adaptive.ts');
const { parseQuestion } = require('../lib/validation.ts');
const { createWorkbook, readWorkbook, questionHeaders } = require('../lib/excel.ts');
const svc = require('../lib/acat-service.ts');
const repo = require('../lib/repository.ts');
beforeEach(() => fs.writeFileSync(process.env.DEMO_DATA_FILE, seed));
after(() => fs.rmSync(directory, { recursive: true, force: true }));
const user = () => readStore().users.find(u => u.id === 'DEMO-PESERTA');
function blueprint(adaptive = false, extra = {}) {
  const s = readStore(), original = s.blueprints[0];
  return svc.saveBlueprint({ ...original, id: randomUUID(), code: randomUUID(), title: 'Paket Pengujian A-CAT', status: 'active', questionIds: s.questions.filter(q => q.mode === 'binary').map(q => q.id), passingGrade: 30,
    adaptive: { ...defaultAdaptive, enabled: adaptive, minQuestions: 3, maxQuestions: 5, ...extra } }, 'admin', true);
}
function execution(b, extra = {}) {
  return svc.saveExecution({ slug: 'test-' + randomUUID(), code: randomUUID(), title: 'Ujian Pengujian A-CAT', description: 'Pengujian pelaksanaan', blueprintId: b.id,
    startsAt: Date.now() - 60000, endsAt: Date.now() + 3600000, durationMinutes: 45, accessOpensAt: Date.now() - 60000, accessCode: '',
    assignmentRule: { ukomId: 'UKOM-DEMO-2026', minimumCredit: 100 }, publication: 'published', shuffle: false, fullscreen: false, ...extra }, 'admin', true);
}
test('migration creates question metadata, independent packages, and scheduled/adaptive demo assessments', () => {
  const s = readStore(); assert.equal(s.demoRevision, 5);
  assert.ok(s.questions.every(q => q.createdAt && q.difficulty && q.assessmentType));
  assert.ok(s.blueprints.length > 0 && s.classifications.length > 0);
  assert.ok(s.packages.some(p => p.startsAt > Date.now()));
  assert.ok(s.attempts.some(a => a.result && Number.isFinite(a.result.theta)));
});
test('bank validates statuses, custom classification and IRT parameter ranges', () => {
  const q = readStore().questions[0];
  assert.equal(parseQuestion({ ...q, category: 'Kompetensi Teknis', status: 'menunggu-validasi' }).category, 'Kompetensi Teknis');
  assert.throws(() => parseQuestion({ ...q, irt: { a: 0, b: 0, c: 0.2 } }), /Discrimination/);
  assert.throws(() => parseQuestion({ ...q, mediaUrl: 'javascript:alert(1)' }), /Media/);
  changeStore(s => { s.questions[0].status = 'menunggu-validasi'; });
  const b = readStore().blueprints[0];
  assert.throws(() => svc.saveBlueprint({ ...b, id: randomUUID(), code: randomUUID() }, 'admin', true), /soal aktif/);
});
test('adaptive bank excludes polytomous questions and impossible target lengths', () => {
  const s = readStore(), b = s.blueprints[0];
  assert.throws(() => svc.saveBlueprint({ ...b, id: randomUUID(), code: randomUUID(), adaptive: { ...defaultAdaptive, enabled: true } }, 'admin', true), /3PL/);
  assert.throws(() => blueprint(true, { maxQuestions: 40 }), /3PL/);
});
test('custom question categories propagate into execution composition and scoring', () => {
  const source = readStore().questions[0];
  const q = repo.saveQuestion({ ...source, id: 'TECHNICAL-001', category: 'Kompetensi Teknis', subcategory: 'Layanan', status: 'aktif' }, 'admin', true);
  const base = readStore().blueprints[0];
  const b = svc.saveBlueprint({ ...base, id: randomUUID(), code: randomUUID(), title: 'Paket Teknis', questionIds: [q.id], passingGrade: 5, adaptive: { ...defaultAdaptive } }, 'admin', true);
  const e = execution(b), lease = randomUUID(); const a = repo.startAttempt(user(), e.slug, lease), item = a.questions[0];
  repo.updateAttempt(user().id, e.slug, lease, { type: 'answer', questionKey: item.key, optionId: item.options.find(o => o.score === 5).id });
  const done = repo.updateAttempt(user().id, e.slug, lease, { type: 'submit' });
  assert.deepEqual(done.result.categoryScores, [{ code: 'Kompetensi Teknis', score: 5, max: 5 }]);
  assert.ok(readStore().classifications.some(c => c.category === 'Kompetensi Teknis'));
});
test('execution uses package settings and enforces access token without exposing it', () => {
  const b = blueprint(), e = execution(b, { accessCode: 'ACAT-2026' }), lease = randomUUID();
  assert.equal(e.blueprintId, b.id); assert.deepEqual(e.questionIds, b.questionIds);
  assert.throws(() => repo.startAttempt(user(), e.slug, lease, 'wrong'), /kode akses/);
  const a = repo.startAttempt(user(), e.slug, lease, 'ACAT-2026'), payload = repo.publicAttempt(a);
  assert.ok(payload.exam.tokenRequired); assert.ok(!('accessCode' in payload.exam));
});
test('adaptive answers select unique next items, estimate ability and stop at max length', () => {
  const e = execution(blueprint(true)), lease = randomUUID(); let a = repo.startAttempt(user(), e.slug, lease);
  assert.equal(a.questions.length, 1); assert.throws(() => repo.updateAttempt(user().id, e.slug, lease, { type: 'submit' }), /Minimum/);
  const first = a.questions[0];
  for (let i = 0; i < 5; i++) { const q = a.questions.at(-1); a = repo.updateAttempt(user().id, e.slug, lease, { type: 'answer', questionKey: q.key, optionId: q.options.find(o => o.score === 5).id }); }
  assert.equal(a.status, 'finished'); assert.equal(a.questions.length, 5); assert.equal(new Set(a.questions.map(q => q.id)).size, 5);
  assert.ok(a.result.theta > 0 && a.result.standardError > 0); assert.equal(a.responseHistory.length, 5);
  const payload = repo.publicAttempt(a); assert.ok(!('adaptiveState' in payload)); assert.ok(!('irt' in payload.questions[0]));
  assert.ok(payload.questions.every(q => q.options.every(o => !('score' in o))));
  assert.equal(a.result.passingGrade, 15); assert.equal(a.result.passed, true);
});
test('adaptive precision stopping respects minimum length and committed answers are immutable', () => {
  const e = execution(blueprint(true, { stopping: 'precision', targetSE: 2 })), lease = randomUUID(); let a = repo.startAttempt(user(), e.slug, lease);
  const first = a.questions[0], selected = first.options.find(o => o.score === 5).id;
  a = repo.updateAttempt(user().id, e.slug, lease, { type: 'answer', questionKey: first.key, optionId: selected });
  assert.throws(() => repo.updateAttempt(user().id, e.slug, lease, { type: 'answer', questionKey: first.key, optionId: first.options.find(o => o.score === 0).id }), /tidak dapat diubah/);
  for (let i = 1; i < 3; i++) { const q = a.questions.at(-1); a = repo.updateAttempt(user().id, e.slug, lease, { type: 'answer', questionKey: q.key, optionId: q.options.find(o => o.score === 0).id }); }
  assert.equal(a.status, 'finished'); assert.equal(a.questions.length, 3); assert.equal(a.result.stoppingReason, 'Target presisi tercapai');
});
test('3PL probability and EAP estimates are finite and reflect response direction', () => {
  const q = readStore().questions.filter(q => q.mode === 'binary').map(q => ({ ...q, key: q.id, bankNumber: 1 }));
  assert.ok(probability(2, { a: 1, b: 0, c: 0.2 }) > probability(-2, { a: 1, b: 0, c: 0.2 }));
  const yes = Object.fromEntries(q.map(q => [q.key, q.options.find(o => o.score === 5).id])), no = Object.fromEntries(q.map(q => [q.key, q.options.find(o => o.score === 0).id]));
  assert.ok(estimateAbility(q, yes).theta > estimateAbility(q, no).theta);
});
test('supervisor warnings reach participant and stopping finalizes saved answers with audit', () => {
  const e = execution(blueprint()), lease = randomUUID(), a = repo.startAttempt(user(), e.slug, lease);
  svc.supervisorAction({ attemptId: a.id, action: 'warn', message: 'Kembali fokus pada ujian' }, 'admin');
  assert.equal(repo.publicAttempt(repo.currentStore().attempts.find(item => item.id === a.id)).warnings[0].message, 'Kembali fokus pada ujian');
  svc.supervisorAction({ attemptId: a.id, action: 'terminate', message: 'Penghentian sesi sesuai pemeriksaan' }, 'admin');
  const ended = repo.updateAttempt(user().id, e.slug, lease, { type: 'heartbeat' });
  assert.equal(ended.status, 'finished'); assert.ok(ended.terminated); assert.ok(readStore().events.some(event => event.attemptId === a.id && event.kind === 'terminated'));
});
test('review/finalization/publication and SI-JFI queue enforce finality without fake delivery', async () => {
  const e = execution(blueprint()), lease = randomUUID(); repo.startAttempt(user(), e.slug, lease);
  assert.throws(() => svc.publicationAction({ slug: e.slug, action: 'publish' }, 'admin'), /Belum ada hasil/);
  repo.updateAttempt(user().id, e.slug, lease, { type: 'submit' });
  assert.throws(() => svc.publicationAction({ slug: e.slug, action: 'publish' }, 'admin'), /Finalisasi/);
  svc.publicationAction({ slug: e.slug, action: 'finalize' }, 'admin'); svc.publicationAction({ slug: e.slug, action: 'publish' }, 'admin');
  svc.publicationAction({ slug: e.slug, action: 'queue-sync' }, 'admin'); const job = readStore().syncJobs.find(j => j.slug === e.slug);
  assert.equal(job.status, 'queued'); assert.ok(Array.isArray(job.payload));
  const url = process.env.SIJFI_RESULTS_URL, token = process.env.SIJFI_API_TOKEN; delete process.env.SIJFI_RESULTS_URL; delete process.env.SIJFI_API_TOKEN;
  await assert.rejects(svc.sendSyncJob(job.id, 'admin'), /belum dikonfigurasi/);
  if (url) process.env.SIJFI_RESULTS_URL = url; if (token) process.env.SIJFI_API_TOKEN = token;
  assert.equal(readStore().syncJobs.find(j => j.id === job.id).status, 'queued');
});
test('Excel workbook roundtrip, preview and atomic question imports work', () => {
  const row = ['IMP-TEST-001', 'Pertanyaan <uji> & pilihan?', 'Ukom', 'TEKNIS', 'Sub', 'Umum', 'binary', 'mudah', 'draft', 'Benar', 'Salah', 'Lain', '', '', 'A', '', 'Pembahasan', '', '1.2', '0', '0.2'];
  const file = createWorkbook([questionHeaders, row]), rows = readWorkbook(file);
  assert.equal(rows[0].question, row[1]); const before = readStore().questions.length;
  assert.equal(svc.importQuestionRows(rows, false, 'admin').count, 1); assert.equal(readStore().questions.length, before);
  svc.importQuestionRows(rows, true, 'admin'); assert.equal(readStore().questions.length, before + 1);
  assert.throws(() => svc.importQuestionRows([{ ...rows[0], code: 'IMP-NEW' }, rows[0]], true, 'admin'), /sudah ada/);
  assert.ok(!readStore().questions.some(q => q.id === 'IMP-NEW'));
  assert.throws(() => readWorkbook(Buffer.from('not excel')), /xlsx/);
});
test('schedule changes and cancellations preserve history and emit administrative activity', () => {
  const b = blueprint(), e = execution(b), before = e.startsAt;
  const changed = svc.saveExecution({ ...e, startsAt: before - 60000 }, 'admin', false);
  assert.equal(changed.startsAt, before - 60000); assert.ok(readStore().audit.some(a => a.action.includes('Perubahan jadwal')));
  const lease = randomUUID(); repo.startAttempt(user(), e.slug, lease); svc.executionAction({ slug: e.slug, action: 'cancel' }, 'admin');
  const store = readStore(); assert.ok(store.packages.find(p => p.slug === e.slug).cancelledAt);
  assert.equal(store.attempts.find(a => a.slug === e.slug).status, 'finished');
});
