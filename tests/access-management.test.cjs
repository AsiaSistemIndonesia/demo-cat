const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'acat-access-'));
process.env.DEMO_DATA_FILE = path.join(directory, 'store.json');
const seed = fs.readFileSync('data/demo.json', 'utf8');
const { readStore, changeStore } = require('../lib/json-store.ts');
const { menusForRole, adminMenuIds, landingPath } = require('../lib/menu-access.ts');
const { accessManagementData, assertMenuAccess, saveRoleAccess, createSsoRole, auditTrailData } = require('../lib/access-management.ts');
const { scopedAdminData } = require('../lib/access-data.ts');
beforeEach(() => fs.writeFileSync(process.env.DEMO_DATA_FILE, seed));
after(() => fs.rmSync(directory, { recursive: true, force: true }));
const admin = () => readStore().users.find(u => u.role === 'admin').id;

test('default grants include seven admin menus and two participant menus, unknown roles default deny', () => {
  const s = readStore();
  assert.equal(adminMenuIds.length, 7); assert.deepEqual(menusForRole(s, 'admin'), adminMenuIds);
  assert.deepEqual(menusForRole(s, 'peserta'), ['participant-exams', 'participant-results']);
  assert.deepEqual(menusForRole(s, 'unknown'), []);
  assert.equal(landingPath(['pengawasan']), '/admin/pengawasan');
  assert.equal(landingPath([]), '/akses-ditolak');
});

test('SSO role mapping and checkbox updates persist, audit changes, and never alter account credentials', () => {
  const id = admin(), users = readStore().users;
  const created = createSsoRole({ id: 'pengawas', name: 'Pengawas', description: 'Role dari SSO' }, id).role;
  assert.deepEqual(created.menus, []);
  const saved = saveRoleAccess({ roleId: created.id, version: 1, menus: ['pengawasan'] }, id).role;
  assert.deepEqual(menusForRole(readStore(), 'pengawas'), ['pengawasan']); assert.equal(saved.version, 2);
  const entry = readStore().audit.at(-1);
  assert.equal(entry.userId, id); assert.equal(entry.actorRole, 'admin'); assert.equal(entry.subjectRole, 'pengawas');
  assert.deepEqual(entry.before, []); assert.deepEqual(entry.after, ['pengawasan']);
  assert.deepEqual(readStore().users, users);
  saveRoleAccess({ roleId: created.id, version: 2, menus: [] }, id);
  assert.deepEqual(menusForRole(readStore(), 'pengawas'), []);
});

test('invalid grants, conflicting edits, and participant administration are rejected atomically', () => {
  const id = admin(), initial = accessManagementData(id), participant = readStore().users.find(u => u.role === 'peserta');
  const role = initial.roles.find(r => r.id === 'admin');
  for (const menus of [['bogus'], ['dashboard', 'dashboard'], ['participant-exams'], ['dashboard']]) {
    assert.throws(() => saveRoleAccess({ roleId: 'admin', version: role.version, menus }, id));
  }
  assert.throws(() => saveRoleAccess({ roleId: 'admin', version: 0, menus: role.menus }, id), e => e.status === 409);
  assert.throws(() => accessManagementData(participant.id), e => e.status === 403);
  assert.throws(() => createSsoRole({ id: 'evil', name: 'Role Evil' }, participant.id), e => e.status === 403);
  assert.throws(() => saveRoleAccess({ roleId: 'peserta', version: 1, menus: ['dashboard'] }, id), /lingkup/);
  assert.deepEqual(accessManagementData(id), initial);
});

test('audit provides paginated, filterable, read-only actor and permission history', () => {
  const id = admin();
  createSsoRole({ id: 'reviewer', name: 'Reviewer' }, id);
  for (let i = 1; i <= 12; i++) saveRoleAccess({ roleId: 'reviewer', version: i, menus: i % 2 ? ['analisis-hasil'] : [] }, id);
  const before = fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8');
  const first = auditTrailData(id, { actor: id, search: 'Reviewer', page: 1 });
  assert.equal(first.total, 13); assert.equal(first.entries.length, 10);
  assert.ok(first.entries.every(e => e.actorName && e.actorRole === 'admin'));
  assert.equal(auditTrailData(id, { actor: id, search: 'Reviewer', page: 2 }).entries.length, 3);
  assert.equal(auditTrailData(id, { search: 'does-not-exist' }).total, 0);
  assert.equal(fs.readFileSync(process.env.DEMO_DATA_FILE, 'utf8'), before);
});

test('monitoring response excludes bank answers, scoring pool, access codes, and role audit data', () => {
  const id = admin(); createSsoRole({ id: 'pengawas', name: 'Pengawas' }, id);
  saveRoleAccess({ roleId: 'pengawas', version: 1, menus: ['pengawasan'] }, id);
  const user = { ...readStore().users.find(u => u.id === id), role: 'pengawas' };
  const data = scopedAdminData('pengawasan', user);
  assert.equal(data.questions.length, 0); assert.equal(data.audit.length, 0); assert.equal(data.syncJobs.length, 0);
  assert.ok(data.attempts.length > 0);
  assert.ok(data.packages.every(p => !p.accessCode));
  assert.ok(data.attempts.every(a => !a.adaptiveState && !a.responseHistory && !a.result && !a.exam.accessCode && !a.lease && a.questions.every(q => !q.options.length && !q.irt)));
  assert.throws(() => scopedAdminData('bank-soal', user), e => e.status === 403);
  assert.throws(() => assertMenuAccess(readStore(), user.role, 'user-management'), e => e.status === 403);
  assert.equal(scopedAdminData('bank-soal', readStore().users.find(u => u.id === id)).attempts.length, 0);
});

test('revision-five migration adds defaults without resetting customized role permissions', () => {
  const { upgradeDemo } = require('../lib/demo-upgrade.ts');
  const s = readStore(); s.demoRevision = 5; delete s.roleAccess;
  upgradeDemo(s); assert.equal(s.demoRevision, 6); assert.equal(menusForRole(s, 'admin').length, 7);
  s.roleAccess.find(r => r.id === 'admin').menus = ['user-management']; s.demoRevision = 5;
  upgradeDemo(s); assert.deepEqual(menusForRole(s, 'admin'), ['user-management']);
});
