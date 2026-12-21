const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-eligibility-'));
process.env.DEMO_DATA_FILE = path.join(directory, 'store.json');
const seed = fs.readFileSync('data/demo.json', 'utf8');
const { readStore, changeStore } = require('../lib/json-store.ts');
const { evaluateEligibility, eligibleParticipantIds, assignmentPreview, reconcileAssignments } = require('../lib/eligibility.ts');
const { previewParticipantImport, applyParticipantImport, parseParticipantFile } = require('../lib/participant-import.ts');
const { upgradeDemo } = require('../lib/demo-upgrade.ts');
const { parseAssignmentRule } = require('../lib/validation.ts');
const r = require('../lib/repository.ts');
const rule = { ukomId: 'UKOM-DEMO-2026', minimumCredit: 100 };
const main = () => readStore().users.find(u => u.id === 'DEMO-PESERTA');
const slug = JSON.parse(seed).packages[0].slug;
beforeEach(() => fs.writeFileSync(process.env.DEMO_DATA_FILE, seed));
after(() => fs.rmSync(directory, { recursive: true, force: true }));

test('50 dummy participants have unique identities and varied credits/invitations', () => {
  const users = readStore().users.filter(u => u.id.startsWith('DUMMY-PST-'));
  assert.equal(users.length, 50); assert.equal(new Set(users.map(u => u.nip)).size, 50); assert.equal(new Set(users.map(u => u.email)).size, 50);
  assert.ok(users.every(u => /^\d{18}$/.test(u.nip)));
  assert.ok(users.some(u => u.creditPoints >= 100 && !u.ukomInvitations.includes(rule.ukomId)));
  assert.ok(users.some(u => u.creditPoints < 100 && u.ukomInvitations.includes(rule.ukomId)));
});
test('eligibility requires sufficient credit AND matching invitation, including the exact boundary', () => {
  const user = main();
  assert.equal(evaluateEligibility({ ...user, creditPoints: 100 }, rule).eligible, true);
  assert.equal(evaluateEligibility({ ...user, creditPoints: 99.99 }, rule).eligible, false);
  assert.equal(evaluateEligibility({ ...user, creditPoints: undefined }, rule).eligible, false);
  assert.equal(evaluateEligibility({ ...user, creditPoints: 200, ukomInvitations: [] }, rule).eligible, false);
  assert.equal(evaluateEligibility({ ...user, ukomInvitations: ['OTHER-UKOM'] }, rule).eligible, false);
  assert.equal(evaluateEligibility({ ...user, role: 'admin' }, rule).eligible, false);
  assert.equal(evaluateEligibility({ ...user, creditPoints: 0 }, { ...rule, minimumCredit: 0 }).eligible, true);
  assert.throws(() => parseAssignmentRule({ ...rule, minimumCredit: -1 }), /minimum/);
  assert.throws(() => parseAssignmentRule({ ...rule, minimumCredit: '100' }), /minimum/);
  assert.throws(() => parseAssignmentRule({ ...rule, ukomId: '' }), /Kode/);
});
test('manual participant IDs in a request cannot override automatic eligibility', () => {
  const store = readStore(), excluded = store.users.find(u => u.role === 'peserta' && !evaluateEligibility(u, rule).eligible);
  const p = r.savePackage({ ...store.packages[0], slug: 'automatic-only', participantIds: [excluded.id] }, 'admin', true);
  assert.ok(!p.participantIds.includes(excluded.id));
  assert.ok(p.participantIds.includes(main().id));
  assert.throws(() => r.startAttempt(excluded, p.slug, randomUUID()), /tidak ditugaskan/);
});
test('new matching participants and credit/invitation changes automatically update package access', () => {
  changeStore(store => { store.users.push({ ...main(), id: 'AUTO-NEW', email: 'new@cat.demo', nip: '200001012020011999' }); });
  assert.ok(r.participantExams('AUTO-NEW').some(p => p.slug === slug));
  changeStore(store => { store.users.find(u => u.id === 'AUTO-NEW').ukomInvitations = []; });
  assert.equal(r.participantExams('AUTO-NEW').length, 0);
  changeStore(store => { const user = store.users.find(u => u.id === 'AUTO-NEW'); user.ukomInvitations = [rule.ukomId]; user.creditPoints = 99; });
  assert.equal(r.participantExams('AUTO-NEW').length, 0);
});
test('started attempts and historical scores remain accessible after eligibility is revoked', () => {
  const user = main(), lease = randomUUID(); r.startAttempt(user, slug, lease);
  changeStore(store => applyParticipantImport(store, [{ nip: user.nip, creditPoints: 0, ukomInvitations: [] }]));
  assert.ok(r.participantExams(user.id).some(p => p.slug === slug));
  const preview = assignmentPreview(r.currentStore(), rule, slug);
  assert.equal(preview.rows.find(row => row.id === user.id).retained, true);
  assert.equal(preview.rows.find(row => row.id === user.id).eligible, false);
  assert.equal(r.updateAttempt(user.id, slug, lease, { type: 'submit' }).status, 'finished');
  assert.ok(r.participantResult(user.id, slug).result);
});
test('rule edits immediately recalculate recipients and preserve existing attempts', () => {
  const user = main(); r.startAttempt(user, slug, randomUUID());
  const store = r.currentStore();
  const changed = r.savePackage({ ...store.packages[0], assignmentRule: { ...rule, minimumCredit: 200 } }, 'admin', false);
  assert.ok(changed.participantIds.includes(user.id));
  const withoutAttempt = store.users.find(u => u.role === 'peserta' && u.id !== user.id && u.creditPoints >= 100 && u.creditPoints < 200 && u.ukomInvitations?.includes(rule.ukomId));
  assert.ok(withoutAttempt); assert.ok(!changed.participantIds.includes(withoutAttempt.id));
});
test('bulk preview is read-only and apply recalculates every affected package', () => {
  const store = readStore(), user = store.users.find(u => u.id === 'DUMMY-PST-001');
  const rows = [{ nip: user.nip, creditPoints: 200, ukomInvitations: [rule.ukomId, 'UKOM-DEMO-MUDA'] }];
  const before = fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8');
  const preview = previewParticipantImport(store, rows); assert.equal(preview.count, 1); assert.ok(preview.packages.some(p => p.added === 1));
  assert.equal(fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8'), before);
  changeStore(s => applyParticipantImport(s, rows));
  assert.ok(readStore().packages.filter(p => rows[0].ukomInvitations.includes(p.assignmentRule.ukomId)).every(p => p.participantIds.includes(user.id)));
  assert.ok(!readStore().packages.find(p => p.isDemo).participantIds.includes(user.id));
  assert.ok(readStore().users.find(u => u.id === user.id).ukomInvitations.includes('UKOM-DEMO-MUDA'));
});
test('bulk updates are atomic and do not erase omitted fields or invent invitations', () => {
  const user = main(), before = fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8');
  assert.throws(() => changeStore(s => applyParticipantImport(s, [{ nip: user.nip, creditPoints: 200 }, { nip: '000000000000000000', creditPoints: 100 }])), /tidak ditemukan/);
  assert.equal(fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8'), before);
  assert.throws(() => previewParticipantImport(readStore(), [{ nip: user.nip, creditPoints: 1 }, { nip: user.nip, creditPoints: 2 }]), /berulang/);
  assert.throws(() => previewParticipantImport(readStore(), [{ nip: user.nip, creditPoints: -1 }]), /angka kredit/);
  changeStore(s => applyParticipantImport(s, [{ nip: user.nip, creditPoints: 150 }]));
  assert.deepEqual(main().ukomInvitations, user.ukomInvitations);
  changeStore(s => applyParticipantImport(s, [{ nip: user.nip, ukomInvitations: [] }]));
  assert.equal(main().creditPoints, 150); assert.deepEqual(main().ukomInvitations, []);
});
test('CSV and JSON imports preserve text NIPs and parse invitations explicitly', () => {
  const rows = parseParticipantFile('\uFEFFnip,creditPoints,ukomInvitations\r\n"001234567890123456",125.5,"A;B"\r\n', 'csv');
  assert.deepEqual(rows, [{ nip: '001234567890123456', creditPoints: 125.5, ukomInvitations: ['A', 'B'] }]);
  assert.deepEqual(parseParticipantFile('nip,creditPoints\n001234567890123456,0', 'csv'), [{ nip: '001234567890123456', creditPoints: 0 }]);
  assert.deepEqual(parseParticipantFile('[{"nip":"001234567890123456","ukomInvitations":[]}]', 'json'), [{ nip: '001234567890123456', ukomInvitations: [] }]);
  assert.throws(() => parseParticipantFile('nip,creditPoints\n001234567890123456,abc', 'csv'), /tidak valid/);
  assert.throws(() => parseParticipantFile('{}', 'json'), /array/);
});
test('legacy JSON upgrades once, adds dummy participants, and preserves stored work', () => {
  const store = JSON.parse(seed); delete store.demoRevision;
  store.users = store.users.filter(u => !u.id.startsWith('DUMMY-PST-'));
  store.audit.push({ id: 'preserved', userId: 'admin', action: 'existing work', at: 1 });
  assert.equal(upgradeDemo(store), true); assert.equal(store.users.filter(u => u.id.startsWith('DUMMY-PST-')).length, 50);
  assert.ok(store.audit.some(a => a.id === 'preserved'));
  assert.equal(upgradeDemo(store), false);
});
test('rules handle 10,000 candidates without manual participant selection', () => {
  const original = main();
  const users = Array.from({ length: 10000 }, (_, i) => ({ ...original, id: `SCALE-${i}`, creditPoints: i % 2 ? 99 : 100 }));
  assert.equal(eligibleParticipantIds(users, rule).length, 5000);
  const preview = assignmentPreview({ users, attempts: [] }, rule);
  assert.equal(preview.total, 10000); assert.equal(preview.eligibleCount, 5000); assert.equal(preview.excludedCount, 5000);
});
