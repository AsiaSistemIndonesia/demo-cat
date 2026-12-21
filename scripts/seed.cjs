require('./register.cjs');
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { hashPassword } = require('../lib/password.ts');
const { questionBank, exams } = require('../lib/mock-data.ts');
if (existsSync('data/demo.json')) { require('./add-demo-participants.cjs'); process.exit(0); }
const legacy = JSON.parse(readFileSync('data/participants.json', 'utf8'));
const users = legacy.filter(p => p.email && p.password).map(({ password, ...p }) => ({ ...p, email: p.email.toLowerCase(), role: 'peserta', passwordHash: hashPassword(password) }));
for (const [id, name, email, role] of [['DEMO-ADMIN', 'Administrator Demo', 'admin@cat.demo', 'admin'], ['DEMO-PESERTA', 'Peserta Demo', 'peserta@cat.demo', 'peserta'], ['DEMO-EVALUASI', 'Dewi Lestari (Contoh)', 'dewi@cat.demo', 'peserta']]) users.push({ id, name, email, role, username: id.toLowerCase(), nip: role === 'peserta' ? '199001012020012001' : '', institution: 'Instansi Demo', passwordHash: hashPassword(role === 'admin' ? 'AdminDemo2026!' : 'PesertaDemo2026!') });
const questions = questionBank.map(q => ({ ...q, mode: q.category === 'TKP' ? 'weighted' : 'binary', status: 'aktif', version: 1 }));
const materials = ['TWK', 'TIU', 'TKP'].map(code => ({ code, name: { TWK: 'Tes Wawasan Kebangsaan', TIU: 'Tes Intelegensi Umum', TKP: 'Tes Karakteristik Pribadi' }[code], count: 5 }));
const packages = exams.map((e, i) => ({ ...e, totalQuestions: 15, materials, passingGrade: 45, date: '1 Januari 2026', endDate: '31 Desember 2030', startsAt: Date.parse('2026-01-01T00:00:00+07:00'), endsAt: Date.parse('2030-12-31T23:59:00+07:00'), publication: i === 0 ? 'published' : 'draft', questionIds: questions.map(q => q.id), participantIds: users.filter(u => u.role === 'peserta').map(u => u.id), shuffle: true, fullscreen: false, resultsPublished: true }));
const store = { version: 1, users, questions, packages, attempts: [], events: [], reviews: [], audit: [], revokedSessions: [] };
writeFileSync('data/demo.json', JSON.stringify(store, null, 2));
console.log('Seed JSON dibuat: 2 role, 15 soal unik, 3 paket. Lihat DEMO.md untuk akun demo.');
require('./add-demo-participants.cjs');
