const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-test-'));
process.env.DEMO_DATA_FILE = path.join(directory, 'store.json');
const seed = fs.readFileSync('data/demo.json', 'utf8');
const { readStore, changeStore } = require('../lib/json-store.ts');
const r = require('../lib/repository.ts');
const { parsePackage, parseQuestion } = require('../lib/validation.ts');
const { createToken, readToken } = require('../lib/auth-token.ts');
const { verifyPassword } = require('../lib/password.ts');
const user = () => readStore().users.find(u => u.id === 'DEMO-PESERTA');
const slug = JSON.parse(seed).packages[0].slug;
beforeEach(() => fs.writeFileSync(process.env.DEMO_DATA_FILE, seed));
after(() => fs.rmSync(directory, { recursive: true, force: true }));

test('JSON seed provides two roles and valid hashed demo credentials', () => {
  const users = readStore().users;
  assert.equal(users.find(u => u.id === 'DEMO-ADMIN').role, 'admin');
  assert.ok(verifyPassword('PesertaDemo2026!', user().passwordHash));
  assert.ok(!('password' in user()));
  const token = createToken(user().id); assert.equal(readToken(token).userId, user().id);
});
test('assignment limits participant package visibility', () => {
  const visible = r.participantExams(user().id);
  assert.ok(visible.some(p => p.slug === slug));
  assert.ok(visible.every(p => readStore().packages.find(exam => exam.slug === p.slug).participantIds.includes(user().id)));
  assert.equal(r.participantExams('unknown').length, 0);
  assert.throws(() => r.participantExam('unknown', slug), /tidak ditugaskan/);
});
test('invalid question scores, duplicate options, schedules and passing grades are rejected', () => {
  const s = readStore(), q = s.questions[0], p = s.packages[0];
  assert.throws(() => parseQuestion({ ...q, options: q.options.map(o => ({ ...o, score: 1 })) }), /bernilai 5/);
  assert.throws(() => parseQuestion({ ...q, options: [q.options[0], q.options[0]] }), /unik/);
  assert.throws(() => parsePackage({ ...p, endsAt: p.startsAt }), /setelah/);
  assert.throws(() => parsePackage({ ...p, passingGrade: 9999 }), /Passing grade/);
  assert.throws(() => parsePackage({ ...p, questionIds: [p.questionIds[0], p.questionIds[0]] }), /berulang/);
  assert.throws(() => r.savePackage({ ...p, slug: 'invalid-question', questionIds: ['absent'], passingGrade: 0 }, 'admin', true), /tidak ditemukan/);
});
test('start selects unique questions and participant payload excludes keys, weights and leases', () => {
  const a = r.startAttempt(user(), slug, randomUUID()), payload = r.publicAttempt(a);
  assert.equal(a.questions.length, 15); assert.equal(new Set(a.questions.map(q => q.id)).size, 15);
  assert.ok(!('lease' in payload)); assert.ok(!('participantIds' in payload.exam));
  assert.ok(payload.questions.every(q => q.options.every(o => !('score' in o))));
  assert.ok(!('questionIds' in payload.exam));
});
test('active lease rejects a second session and supports controlled recovery', () => {
  const lease = randomUUID(), a = r.startAttempt(user(), slug, lease);
  assert.equal(r.startAttempt(user(), slug, lease).id, a.id);
  assert.throws(() => r.startAttempt(user(), slug, randomUUID()), /tab\/perangkat lain/);
  changeStore(s => { s.attempts[0].leaseUntil = Date.now() - 1; });
  const recovery = randomUUID(); assert.equal(r.startAttempt(user(), slug, recovery).id, a.id);
  assert.throws(() => r.updateAttempt(user().id, slug, lease, { type: 'heartbeat' }), /tab\/perangkat lain/);
});
test('scoring covers maximum, zero, partial and unanswered; submit is idempotent', () => {
  const lease = randomUUID(), a = r.startAttempt(user(), slug, lease);
  const binary = a.questions.filter(q => q.mode === 'binary'), weighted = a.questions.find(q => q.mode === 'weighted');
  for (const [q, value] of [[binary[0], 5], [binary[1], 0], [weighted, 3]]) r.updateAttempt(user().id, slug, lease, { type: 'answer', questionKey: q.key, optionId: q.options.find(o => o.score === value).id });
  const first = r.updateAttempt(user().id, slug, lease, { type: 'submit' });
  assert.equal(first.result.score, 8); assert.equal(first.result.correct, 1); assert.equal(first.result.wrong, 1); assert.equal(first.result.partial, 1); assert.equal(first.result.unanswered, 12);
  assert.equal(first.result.categoryScores.reduce((sum, c) => sum + c.score, 0), 8);
  assert.deepEqual(r.updateAttempt(user().id, slug, lease, { type: 'submit' }).result, first.result);
  assert.deepEqual(r.updateAttempt(user().id, slug, lease, { type: 'answer', questionKey: binary[0].key, optionId: binary[0].options[0].id }).result, first.result);
  assert.equal(readStore().events.filter(e => e.kind === 'submit' && e.attemptId === a.id).length, 1);
});
test('refresh preserves answers and question edits preserve historical snapshots', () => {
  const lease = randomUUID(), a = r.startAttempt(user(), slug, lease), q = a.questions[0];
  r.updateAttempt(user().id, slug, lease, { type: 'answer', questionKey: q.key, optionId: q.options[0].id });
  r.saveQuestion({ ...q, text: 'Teks soal revisi baru untuk ujian berikutnya' }, 'admin', false);
  const resumed = r.startAttempt(user(), slug, lease);
  assert.equal(resumed.answers[q.key], q.options[0].id); assert.equal(resumed.questions[0].text, q.text);
  assert.throws(() => r.savePackage({ ...readStore().packages[0], durationMinutes: 20 }, 'admin', false), /sudah memiliki sesi/);
});
test('deadline finalizes without a browser and publication controls result access', () => {
  const lease = randomUUID(); r.startAttempt(user(), slug, lease);
  changeStore(s => { s.attempts[0].deadline = Date.now() - 1000; s.packages[0].resultsPublished = false; });
  assert.equal(r.currentStore().attempts[0].status, 'finished'); assert.equal(r.participantResult(user().id, slug).result, null);
  assert.equal(r.publicAttempt(readStore().attempts[0]).result, null);
  changeStore(s => { s.packages[0].resultsPublished = true; }); assert.equal(r.participantResult(user().id, slug).result.score, 0);
  assert.equal(readStore().events.filter(e => e.kind === 'timeout').length, 1);
});
test('monitoring event retries are deduplicated and failed mutations leave JSON unchanged', () => {
  const lease = randomUUID(), a = r.startAttempt(user(), slug, lease);
  const input = { type: 'event', kind: 'hidden', eventId: randomUUID() };
  r.updateAttempt(user().id, slug, lease, input); r.updateAttempt(user().id, slug, lease, input);
  assert.equal(readStore().events.filter(e => e.kind === 'hidden' && e.attemptId === a.id).length, 1);
  const before = fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8');
  assert.throws(() => changeStore(s => { s.questions = []; throw new Error('rollback'); }), /rollback/);
  assert.equal(fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8'), before);
});
test('Vercel demo uses temporary JSON instead of the read-only source file', () => {
  const { storePath } = require('../lib/json-store.ts'); const original = process.env.DEMO_DATA_FILE; const vercel = process.env.VERCEL;
  delete process.env.DEMO_DATA_FILE; process.env.VERCEL = '1';
  assert.equal(storePath(), path.join(os.tmpdir(), 'cat-demo', 'store.json'));
  process.env.DEMO_DATA_FILE = original; if (vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = vercel;
});
