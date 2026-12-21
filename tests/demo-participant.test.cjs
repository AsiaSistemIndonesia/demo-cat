const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-saeful-'));
process.env.DEMO_DATA_FILE = path.join(directory, 'store.json');
const seed = fs.readFileSync('data/demo.json', 'utf8');
const { readStore } = require('../lib/json-store.ts');
const { seedParticipantDemo, participantDemoEmail, participantPracticeSlug, participantHistorySlug } = require('../lib/demo-participant.ts');
const { verifyPassword } = require('../lib/password.ts');
const r = require('../lib/repository.ts');
beforeEach(() => fs.writeFileSync(process.env.DEMO_DATA_FILE, seed));
after(() => fs.rmSync(directory, { recursive: true, force: true }));

test('Saeful is the designated demo participant and retains his existing login', () => {
  const store = readStore(), user = store.users.find(u => u.email === participantDemoEmail);
  const original = JSON.parse(fs.readFileSync('data/participants.json', 'utf8')).find(u => u.email === participantDemoEmail);
  assert.ok(user); assert.equal(user.id, original.id); assert.equal(user.role, 'peserta');
  assert.equal(user.name, 'Saeful Assegaf'); assert.ok(verifyPassword(original.password, user.passwordHash));
  const before = user.passwordHash; seedParticipantDemo(store); assert.equal(user.passwordHash, before);
});
test('Saeful has a usable practice exam and a published historical result', () => {
  const user = readStore().users.find(u => u.email === participantDemoEmail), exams = r.participantExams(user.id);
  assert.equal(exams.find(e => e.slug === participantPracticeSlug).status, 'tersedia');
  assert.equal(exams.find(e => e.slug === participantHistorySlug).status, 'selesai');
  const { result } = r.participantResult(user.id, participantHistorySlug);
  assert.ok(result); assert.ok(result.passed); assert.equal(result.total, 15);
  assert.equal(result.categoryScores.reduce((total, c) => total + c.score, 0), result.score);
});
test('practice is interactive and leaves existing historical data intact', () => {
  const user = readStore().users.find(u => u.email === participantDemoEmail), lease = randomUUID();
  const before = r.participantResult(user.id, participantHistorySlug).result;
  const attempt = r.startAttempt(user, participantPracticeSlug, lease), question = attempt.questions[0];
  assert.equal(attempt.status, 'active'); assert.equal(attempt.demoScenario, undefined);
  r.updateAttempt(user.id, participantPracticeSlug, lease, { type: 'answer', questionKey: question.key, optionId: question.options[0].id });
  assert.equal(r.updateAttempt(user.id, participantPracticeSlug, lease, { type: 'submit' }).status, 'finished');
  assert.deepEqual(r.participantResult(user.id, participantHistorySlug).result, before);
  const store = readStore(); const count = store.attempts.length; seedParticipantDemo(store); assert.equal(store.attempts.length, count);
});
