const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { seedDemoActivity, refreshDemoMonitoring } = require('../lib/demo-activity.ts');
const { calculateResult } = require('../lib/scoring.ts');
const { upgradeDemo } = require('../lib/demo-upgrade.ts');
const seed = () => JSON.parse(fs.readFileSync('data/demo.json', 'utf8'));

test('result fixtures contain pass/fail, real answer snapshots, and consistent category totals', () => {
  const store = seed(), results = store.attempts.filter(a => a.slug === 'demo-hasil-dan-pengawasan-ukom' && a.result);
  assert.equal(results.length, 12);
  assert.ok(results.some(a => a.result.passed)); assert.ok(results.some(a => !a.result.passed));
  assert.ok(new Set(results.map(a => a.userId)).size === 12);
  for (const a of results) {
    assert.deepEqual(a.result, calculateResult(a, a.result.finishedAt));
    assert.equal(a.result.categoryScores.reduce((sum, c) => sum + c.score, 0), a.result.score);
    assert.ok(store.users.some(u => u.id === a.userId));
  }
});
test('monitoring fixtures stay active with online/offline examples and refresh their progress', () => {
  const store = seed(), sessions = store.attempts.filter(a => a.demoScenario);
  assert.equal(sessions.length, 4);
  const now = Date.now() + 100 * 86400000;
  assert.equal(refreshDemoMonitoring(store, now), true);
  assert.equal(sessions.filter(a => now - a.lastSeen <= 45000).length, 3);
  assert.equal(sessions.filter(a => now - a.lastSeen > 45000).length, 1);
  for (const a of sessions) {
    assert.equal(a.status, 'active'); assert.equal(a.result, null); assert.ok(a.deadline > now);
    assert.ok(Object.keys(a.answers).length > 0); assert.ok(Object.keys(a.answers).length < a.questions.length);
    assert.ok(store.events.some(e => e.attemptId === a.id && e.kind === 'hidden'));
  }
  const a = sessions[0], previous = Object.keys(a.answers).length;
  refreshDemoMonitoring(store, now + 30000);
  assert.notEqual(Object.keys(a.answers).length, previous);
});
test('simulation refresh does not change real attempts or grow event logs on each poll', () => {
  const store = seed(), real = structuredClone(store.attempts[0]);
  real.id = 'REAL-UNCHANGED'; real.isDemo = false; delete real.demoScenario; store.attempts.push(real);
  const before = JSON.stringify(real), events = store.events.length;
  refreshDemoMonitoring(store, Date.now() + 100000);
  refreshDemoMonitoring(store, Date.now() + 200000);
  assert.equal(JSON.stringify(real), before); assert.equal(store.events.length, events);
});
test('activity migration is idempotent and preserves existing work', () => {
  const store = seed(); store.demoRevision = 2;
  const real = structuredClone(store.attempts[0]); real.id = 'EXISTING-RESULT'; real.isDemo = false; store.attempts.push(real);
  const count = store.attempts.length;
  assert.equal(upgradeDemo(store), true); assert.equal(store.demoRevision, 4); assert.equal(store.attempts.length, count);
  seedDemoActivity(store); assert.equal(store.attempts.length, count);
  assert.deepEqual(store.attempts.find(a => a.id === real.id), real);
});
