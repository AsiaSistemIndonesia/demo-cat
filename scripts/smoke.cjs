const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const base = process.env.TEST_BASE_URL || 'http://localhost:3217';
let checks = 0;
async function request(route, cookie, body) {
  const headers = {}; if (cookie) headers.cookie = cookie;
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; headers.origin = base; }
  return fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
}
async function expectStatus(response, expected) { assert.equal(response.status, expected, `${response.url}: ${await response.clone().text()}`); checks++; }
async function login(email, password) {
  const response = await request('/api/login', null, { email, password }); await expectStatus(response, 200);
  const data = await response.json(); assert.ok(!('passwordHash' in data.user)); assert.ok(!('password' in data.user)); checks++;
  return { cookie: response.headers.get('set-cookie').split(';')[0], data };
}
(async () => {
  await expectStatus(await request('/api/demo/admin/data'), 401);
  const anonymous = await request('/dashboard'); assert.equal(anonymous.status, 307); assert.equal(anonymous.headers.get('location'), '/login'); checks++;
  const saeful = JSON.parse(fs.readFileSync('data/participants.json', 'utf8')).find(u => u.email === 'saeful.assegaf@cat.go.id');
  assert.ok(saeful?.password, 'Kredensial akun demo Saeful harus tersedia pada data awal pengujian');
  const admin = await login('admin@cat.demo', 'AdminDemo2026!'), participant = await login(saeful.email, saeful.password);
  assert.equal(admin.data.redirectTo, '/admin/dashboard'); assert.equal(participant.data.redirectTo, '/dashboard'); checks++;
  await expectStatus(await request('/api/demo/admin/data', participant.cookie), 403);
  const wrongRole = await request('/admin/dashboard', participant.cookie); assert.equal(wrongRole.status, 307); assert.equal(wrongRole.headers.get('location'), '/dashboard'); checks++;
  for (const module of ['dashboard', 'bank-soal', 'paket-ujian', 'manajemen-ujian', 'analisis-hasil', 'pengawasan', 'user-management']) {
    const response = await request('/admin/' + module, admin.cookie); await expectStatus(response, 200);
    const html = await response.text(); assert.ok(html.includes('app-sidebar')); assert.ok(html.includes('A-CAT Intelligence')); assert.ok(!html.includes('Ruang Administrator')); checks++;
  }
  const managementHtml = await (await request('/admin/user-management', admin.cookie)).text();
  assert.ok(managementHtml.includes('Hak Akses Role') && managementHtml.includes('Audit Trail')); checks++;
  await expectStatus(await request('/api/demo/admin/access-management', participant.cookie), 403);
  await expectStatus(await request('/api/demo/admin/audit-trail', participant.cookie), 403);
  await expectStatus(await request('/api/demo/admin/role-access', participant.cookie, { roleId: 'admin', version: 1, menus: ['user-management'] }), 403);
  const config = await (await request('/api/demo/admin/access-management', admin.cookie)).json();
  const adminRole = config.roles.find(r => r.id === 'admin');
  assert.equal(adminRole.menus.length, 7); checks++;
  await expectStatus(await request('/api/demo/admin/role-create', admin.cookie, { id: 'pengawas-http', name: 'Pengawas HTTP' }), 200);
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'pengawas-http', version: 1, menus: ['pengawasan'] }), 200);
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'admin', version: adminRole.version, menus: ['dashboard'] }), 400);
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'admin', version: adminRole.version, menus: ['dashboard', 'user-management'] }), 200);
  await expectStatus(await request('/api/demo/admin/data?menu=bank-soal', admin.cookie), 403);
  await expectStatus(await request('/api/demo/admin/questions', admin.cookie, { data: {}, create: true }), 403);
  await expectStatus(await request('/api/demo/admin/question-template', admin.cookie), 403);
  const deniedPage = await request('/admin/bank-soal', admin.cookie);
  // Next can emit a streamed redirect after the parent layout has started its response.
  if (deniedPage.status === 307) assert.ok(deniedPage.headers.get('location').startsWith('/akses-ditolak'));
  else { assert.equal(deniedPage.status, 200); assert.ok((await deniedPage.text()).includes('NEXT_REDIRECT;replace;/akses-ditolak?menu=bank-soal')); }
  checks++;
  const limitedHtml = await (await request('/admin/dashboard', admin.cookie)).text();
  assert.ok(!limitedHtml.includes('href="/admin/bank-soal"')); assert.ok(limitedHtml.includes('href="/admin/user-management"')); checks++;
  const limitedData = await (await request('/api/demo/admin/data', admin.cookie)).json();
  assert.ok(limitedData.questions.every(q => !q.text && !q.options.length)); checks++;
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'admin', version: adminRole.version, menus: adminRole.menus }), 409);
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'admin', version: adminRole.version + 1, menus: adminRole.menus }), 200);
  const audit = await (await request('/api/demo/admin/audit-trail?search=Pengawas%20HTTP', admin.cookie)).json();
  assert.ok(audit.total >= 2 && audit.entries.every(e => e.actorName && e.actorRole === 'admin')); checks++;
  const participantRole = config.roles.find(r => r.id === 'peserta');
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'peserta', version: participantRole.version, menus: ['participant-results'] }), 200);
  await expectStatus(await request('/api/demo/exams', participant.cookie), 403);
  await expectStatus(await request('/hasil-ujian', participant.cookie), 200);
  const resultsOnly = await login('saeful.assegaf@cat.go.id', JSON.parse(fs.readFileSync('data/participants.json', 'utf8')).find(u => u.email === 'saeful.assegaf@cat.go.id').password);
  assert.equal(resultsOnly.data.redirectTo, '/hasil-ujian'); checks++;
  await expectStatus(await request('/api/demo/admin/role-access', admin.cookie, { roleId: 'peserta', version: participantRole.version + 1, menus: participantRole.menus }), 200);
  const dashboard = await request('/dashboard', participant.cookie); await expectStatus(dashboard, 200); assert.ok((await dashboard.text()).includes('Hasil Ujian Saya')); checks++;
  const saefulExams = await (await request('/api/demo/exams', participant.cookie)).json();
  assert.ok(saefulExams.some(p => p.slug === 'demo-latihan-ukom-saeful-assegaf' && p.status === 'tersedia')); checks++;
  assert.ok(saefulExams.some(p => p.slug === 'demo-riwayat-ukom-saeful-assegaf' && p.resultAvailable)); checks++;
  await expectStatus(await request('/ujian/demo-riwayat-ukom-saeful-assegaf/result', participant.cookie), 200);
  await expectStatus(await request('/ujian/demo-riwayat-ukom-saeful-assegaf/certificate', participant.cookie), 200);
  const data = await (await request('/api/demo/admin/data', admin.cookie)).json();
  const demoResults = data.attempts.filter(a => a.slug === 'demo-hasil-dan-pengawasan-ukom' && a.result);
  assert.equal(demoResults.length, 12); assert.ok(demoResults.some(a => a.result.passed)); assert.ok(demoResults.some(a => !a.result.passed)); checks++;
  const demoLive = data.attempts.filter(a => a.demoScenario);
  assert.equal(demoLive.length, 4); assert.ok(demoLive.every(a => a.status === 'active' && a.deadline > data.updatedAt)); checks++;
  assert.equal(demoLive.filter(a => data.updatedAt - a.lastSeen <= 45000).length, 3); checks++;
  const previousResult = await request('/admin/hasil-ujian', admin.cookie); assert.equal(previousResult.status, 307); checks++;
  const resultHtml = await (await request('/admin/analisis-hasil', admin.cookie)).text();
  assert.ok(resultHtml.includes('placeholder="Nama atau kode ujian / asesmen"')); assert.ok(resultHtml.includes('Kelulusan')); assert.ok(!resultHtml.includes('type="date"')); assert.ok(!resultHtml.includes('Semua peserta')); assert.ok(!resultHtml.includes('Semua instansi')); checks++;
  const monitoringHtml = await (await request('/admin/pengawasan', admin.cookie)).text(); assert.ok(monitoringHtml.includes('Mulai Monitoring')); checks++;
  const template = await request('/api/demo/admin/question-template', admin.cookie); await expectStatus(template, 200);
  assert.ok(template.headers.get('content-type').includes('spreadsheetml')); checks++;
  const workbook = Buffer.from(await template.arrayBuffer()); assert.equal(workbook.readUInt32LE(0), 0x04034b50); checks++;
  const importCheck = await request('/api/demo/admin/question-import', admin.cookie, { file: workbook.toString('base64'), apply: false }); await expectStatus(importCheck, 200); assert.equal((await importCheck.json()).count, 1); checks++;
  const originalBlueprint = data.blueprints.find(b => b.status === 'active'), binaryIds = data.questions.filter(q => q.mode === 'binary' && q.status === 'aktif').map(q => q.id);
  const blueprint = { ...originalBlueprint, id: randomUUID(), code: randomUUID(), title: 'Paket Adaptive HTTP', questionIds: binaryIds, passingGrade: 30, adaptive: { enabled: true, model: '3PL', selection: 'mfi', initialTheta: 0, minQuestions: 3, maxQuestions: 5, stopping: 'length', targetSE: 0.4 } };
  await expectStatus(await request('/api/demo/admin/blueprints', admin.cookie, { data: blueprint, create: true }), 200);
  const adaptiveSlug = 'adaptive-http-' + Date.now(), adaptiveLease = randomUUID();
  await expectStatus(await request('/api/demo/admin/executions', admin.cookie, { data: { ...data.packages[0], slug: adaptiveSlug, code: adaptiveSlug, title: 'Asesmen Adaptive HTTP', blueprintId: blueprint.id, startsAt: Date.now() - 60000, endsAt: Date.now() + 3600000, accessOpensAt: Date.now() - 60000, accessCode: 'TEST-ACAT', publication: 'published' }, create: true }), 200);
  await expectStatus(await request('/api/demo/admin/monitoring-start', admin.cookie, { slug: adaptiveSlug }), 200);
  await expectStatus(await request(`/api/demo/attempts/${adaptiveSlug}`, participant.cookie, { type: 'start', lease: adaptiveLease, accessCode: 'WRONG' }), 400);
  const adaptiveStart = await request(`/api/demo/attempts/${adaptiveSlug}`, participant.cookie, { type: 'start', lease: adaptiveLease, accessCode: 'TEST-ACAT' }); await expectStatus(adaptiveStart, 200); let adaptiveAttempt = await adaptiveStart.json();
  assert.equal(adaptiveAttempt.questions.length, 1); assert.ok(!('adaptiveState' in adaptiveAttempt)); checks++;
  await expectStatus(await request('/api/demo/admin/supervisor-action', admin.cookie, { attemptId: adaptiveAttempt.id, action: 'warn', message: 'Peringatan uji monitoring HTTP' }), 200);
  for (let i = 0; i < 5; i++) { const question = adaptiveAttempt.questions.at(-1); const answer = await request(`/api/demo/attempts/${adaptiveSlug}`, participant.cookie, { type: 'answer', lease: adaptiveLease, questionKey: question.key, optionId: question.options[0].id }); await expectStatus(answer, 200); adaptiveAttempt = await answer.json(); }
  assert.equal(adaptiveAttempt.status, 'finished'); assert.equal(adaptiveAttempt.questions.length, 5); assert.ok(adaptiveAttempt.warnings.length > 0); checks++;
  for (const action of ['finalize', 'publish', 'queue-sync']) await expectStatus(await request('/api/demo/admin/publication-action', admin.cookie, { slug: adaptiveSlug, action }), 200);
  await expectStatus(await request(`/api/demo/attempts/${demoLive[0].slug}`, (await login(data.participants.find(u => u.id === demoLive[0].userId).email, 'PesertaDemo2026!')).cookie, { type: 'submit', lease: randomUUID() }), 409);
  assert.ok(data.participants.length >= 50); checks++;
  const excluded = await login('peserta005@cat.demo', 'PesertaDemo2026!');
  const excludedExams = await (await request('/api/demo/exams', excluded.cookie)).json();
  assert.equal(excludedExams.length, 0); checks++;
  await expectStatus(await request('/api/demo/admin/participant-import', participant.cookie, { rows: [], apply: false }), 403);
  const original = data.packages[0], slug = 'uji-smoke-' + Date.now();
  const p = { ...original, slug, title: 'Paket Pengujian HTTP', startsAt: Date.now() - 60000, endsAt: Date.now() + 3600000, durationMinutes: 10, publication: 'published', participantIds: [excluded.data.user.id], resultsPublished: true };
  await expectStatus(await request('/api/demo/admin/packages', admin.cookie, { data: p, create: true }), 200);
  await expectStatus(await request(`/api/demo/attempts/${slug}`, excluded.cookie, { type: 'start', lease: randomUUID() }), 404);
  const rows = [{ nip: excluded.data.user.nip, creditPoints: 150, ukomInvitations: [original.assignmentRule.ukomId] }];
  const importPreview = await request('/api/demo/admin/participant-import', admin.cookie, { rows, apply: false }); await expectStatus(importPreview, 200);
  assert.ok((await importPreview.json()).packages.some(p => p.slug === slug && p.added > 0)); checks++;
  assert.equal((await (await request('/api/demo/exams', excluded.cookie)).json()).length, 0); checks++;
  await expectStatus(await request('/api/demo/admin/participant-import', admin.cookie, { rows, apply: true }), 200);
  assert.ok((await (await request('/api/demo/exams', excluded.cookie)).json()).some(p => p.slug === slug)); checks++;
  await expectStatus(await request('/api/demo/admin/participant-import', admin.cookie, { rows: [{ nip: excluded.data.user.nip, ukomInvitations: [] }], apply: true }), 200);
  assert.equal((await (await request('/api/demo/exams', excluded.cookie)).json()).length, 0); checks++;
  const info = await request(`/ujian/${slug}/info`, participant.cookie); await expectStatus(info, 200);
  const lease = randomUUID();
  const start = await request(`/api/demo/attempts/${slug}`, participant.cookie, { type: 'start', lease }); await expectStatus(start, 200); const attempt = await start.json();
  assert.ok(attempt.questions.every(q => q.options.every(o => !('score' in o)))); assert.ok(!('lease' in attempt)); checks++;
  await expectStatus(await request(`/api/demo/attempts/${slug}`, participant.cookie, { type: 'start', lease: randomUUID() }), 409);
  const q = attempt.questions[0];
  await expectStatus(await request(`/api/demo/attempts/${slug}`, participant.cookie, { type: 'answer', lease, questionKey: q.key, optionId: q.options[0].id }), 200);
  const resume = await request(`/api/demo/attempts/${slug}`, participant.cookie); await expectStatus(resume, 200); assert.equal((await resume.json()).answers[q.key], q.options[0].id); checks++;
  await expectStatus(await request(`/api/demo/attempts/${slug}`, participant.cookie, { type: 'event', lease, kind: 'hidden', eventId: randomUUID() }), 200);
  const submit = await request(`/api/demo/attempts/${slug}`, participant.cookie, { type: 'submit', lease }); await expectStatus(submit, 200); const result = await submit.json(); assert.equal(result.status, 'finished'); assert.equal(result.result.unanswered, 14); checks++;
  const updated = await (await request('/api/demo/admin/data', admin.cookie)).json(); assert.equal(updated.attempts.find(a => a.id === attempt.id).result.score, result.result.score); assert.ok(updated.events.some(e => e.attemptId === attempt.id && e.kind === 'hidden')); checks++;
  await expectStatus(await request('/api/demo/admin/reviews', admin.cookie, { attemptId: attempt.id, note: 'Ditinjau melalui smoke test.', reviewed: true }), 200);
  await expectStatus(await request(`/ujian/${slug}/result`, participant.cookie), 200);
  await expectStatus(await request(`/ujian/${slug}/certificate`, participant.cookie), 200);
  await expectStatus(await request('/api/logout', participant.cookie, {}), 200);
  await expectStatus(await request('/api/demo/exams', participant.cookie), 401);
  // Public registration ignores role supplied by the client.
  const nip = '999' + String(Date.now()).padStart(15, '0');
  await expectStatus(await request('/api/register', null, { name: 'Registrasi Uji HTTP', nip, role: 'admin', creditPoints: 999, ukomInvitations: [original.assignmentRule.ukomId] }), 200);
  const after = await (await request('/api/demo/admin/data', admin.cookie)).json(); assert.equal(after.participants.find(u => u.nip === nip).role, 'peserta'); checks++;
  assert.equal(after.participants.find(u => u.nip === nip).creditPoints, undefined); assert.equal(after.participants.find(u => u.nip === nip).ukomInvitations, undefined); checks++;
  console.log(`Lulus ${checks} pemeriksaan HTTP: autentikasi, tujuh menu admin, hak akses role, audit trail, Excel, paket/ujian terpisah, adaptive, token, pengawasan, publikasi, dan antrean SI-JFI.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
