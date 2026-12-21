import { randomUUID } from 'node:crypto';
import { readStore, changeStore } from './json-store';
import { AppError, check, parsePackage, parseQuestion } from './validation';
import { calculateResult } from './scoring';
import { eligibleParticipantIds, reconcileAssignments } from './eligibility';
import { refreshDemoMonitoring } from './demo-activity';
import { categoryNames, publicUser, type AdminData, type Attempt, type Package, type PublicAttempt, type PublicExam, type Store, type User } from './types';

function log(s: Store, userId: string, action: string) { s.audit.push({ id: randomUUID(), userId, action, at: Date.now() }); }
function event(s: Store, attemptId: string, kind: string, id: string = randomUUID()) {
  if (!s.events.some(e => e.id === id)) s.events.push({ id, attemptId, kind, at: Date.now() });
}
function finalize(s: Store, a: Attempt, timeout = false) {
  if (a.status === 'finished') return a;
  a.result = calculateResult(a, timeout ? a.deadline : Math.min(Date.now(), a.deadline));
  a.status = 'finished'; event(s, a.id, timeout ? 'timeout' : 'submit'); return a;
}
function expire(s: Store) { for (const a of s.attempts) if (!a.demoScenario && a.status === 'active' && a.deadline <= Date.now()) finalize(s, a, true); }
export function currentStore() {
  const s = readStore();
  const assignmentsChanged = reconcileAssignments(s);
  const simulationChanged = refreshDemoMonitoring(s);
  return assignmentsChanged || simulationChanged || s.attempts.some(a => !a.demoScenario && a.status === 'active' && a.deadline <= Date.now()) ? changeStore(data => { refreshDemoMonitoring(data); expire(data); reconcileAssignments(data); return data; }) : s;
}
function assigned(s: Store, userId: string, slug: string) {
  const exam = s.packages.find(p => p.slug === slug && p.publication !== 'draft' && p.participantIds.includes(userId));
  if (!exam) throw new AppError('Paket tidak ditemukan atau tidak ditugaskan kepada Anda', 404); return exam;
}
export function publicExam(p: Package, attempt?: Attempt): PublicExam {
  return { slug: p.slug, title: p.title, level: p.level, date: p.date, endDate: p.endDate, description: p.description, totalQuestions: p.totalQuestions,
    durationMinutes: p.durationMinutes, passingGrade: p.passingGrade, materials: p.materials, fullscreen: p.fullscreen, resultsPublished: p.resultsPublished,
    resultAvailable: !!attempt?.result && p.resultsPublished, inProgress: attempt?.status === 'active',
    status: attempt?.status === 'finished' ? 'selesai' : attempt?.status === 'active' || (p.publication === 'published' && Date.now() >= p.startsAt && Date.now() < p.endsAt) ? 'tersedia' : 'belum-dimulai' };
}
export function participantExams(userId: string) {
  const s = currentStore(); return s.packages.filter(p => p.publication !== 'draft' && p.participantIds.includes(userId)).map(p => publicExam(p, s.attempts.find(a => a.userId === userId && a.slug === p.slug)));
}
export function participantExam(userId: string, slug: string) {
  const s = currentStore(), p = assigned(s, userId, slug); return publicExam(p, s.attempts.find(a => a.userId === userId && a.slug === slug));
}
export function participantResult(userId: string, slug: string) {
  const s = currentStore(), p = assigned(s, userId, slug), a = s.attempts.find(a => a.userId === userId && a.slug === slug);
  return { exam: publicExam(p, a), result: p.resultsPublished ? a?.result ?? null : null };
}
export function adminData(): AdminData {
  const s = currentStore(); return { questions: s.questions, packages: s.packages, participants: s.users.filter(u => u.role === 'peserta').map(publicUser), attempts: s.attempts.map(a => ({ ...a, lease: '', leaseUntil: 0 })), events: s.events, reviews: s.reviews, audit: s.audit, updatedAt: Date.now() };
}
export function saveQuestion(input: unknown, adminId: string, create: boolean) {
  const q = parseQuestion(input); return changeStore(s => {
    const index = s.questions.findIndex(old => old.id === q.id); check(!create || index < 0, 'ID soal sudah digunakan'); check(create || index >= 0, 'Soal tidak ditemukan');
    const data = { ...q, version: index < 0 ? 1 : s.questions[index].version + 1 };
    if (index < 0) s.questions.push(data); else s.questions[index] = data;
    log(s, adminId, `Soal ${q.id}: versi ${data.version} (${data.status})`); return data;
  });
}
export function savePackage(input: unknown, adminId: string, create: boolean) {
  const p = parsePackage(input); return changeStore(s => {
    const index = s.packages.findIndex(old => old.slug === p.slug), old = s.packages[index];
    check(!create || !old, 'Slug sudah digunakan'); check(create || old, 'Paket tidak ditemukan');
    check(!old?.isDemo, 'Paket simulasi dikelola otomatis. Buat paket baru untuk pengaturan ujian sendiri.');
    const selected = p.questionIds.map(id => s.questions.find(q => q.id === id)); check(selected.every(Boolean), 'Ada soal yang tidak ditemukan');
    check(p.publication !== 'published' || selected.every(q => q?.status === 'aktif'), 'Paket hanya boleh memuat soal aktif');
    const attempts = s.attempts.filter(a => a.slug === p.slug);
    if (old && attempts.length) {
      const locked = ['title', 'level', 'description', 'startsAt', 'endsAt', 'durationMinutes', 'passingGrade', 'questionIds', 'shuffle', 'fullscreen'] as const;
      check(locked.every(key => JSON.stringify(old[key]) === JSON.stringify(p[key])), 'Paket sudah memiliki sesi. Buat paket baru untuk mengubah konfigurasi.');
      check(p.publication !== 'draft', 'Paket yang memiliki sesi tidak dapat dikembalikan ke draft');
    }
    const materials = (['TWK', 'TIU', 'TKP'] as const).map(code => ({ code, name: categoryNames[code], count: selected.filter(q => q?.category === code).length })).filter(m => m.count > 0);
    const date = (at: number) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(at);
    const participantIds = [...new Set([...eligibleParticipantIds(s.users, p.assignmentRule), ...attempts.map(a => a.userId)])];
    const data: Package = { ...p, participantIds, totalQuestions: selected.length, materials, date: date(p.startsAt), endDate: date(p.endsAt), status: 'belum-dimulai' };
    if (index < 0) s.packages.push(data); else s.packages[index] = data; log(s, adminId, `Paket ${p.title}: ${p.publication}`); return data;
  });
}
function shuffled<T>(items: T[]) { const copy = [...items]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
export function startAttempt(user: User, slug: string, lease: string) {
  return changeStore(s => {
    expire(s); reconcileAssignments(s); const exam = assigned(s, user.id, slug); const old = s.attempts.find(a => a.userId === user.id && a.slug === slug);
    if (old?.demoScenario) throw new AppError('Sesi simulasi ini hanya untuk dilihat melalui modul pengawasan', 409);
    if (old) {
      if (old.status === 'finished') return old;
      if (old.lease !== lease && old.leaseUntil > Date.now()) throw new AppError('Sesi masih aktif di tab/perangkat lain. Tutup sesi tersebut, lalu tunggu 45 detik untuk memulihkan.', 409);
      if (old.lease !== lease) event(s, old.id, 'session_recovered');
      old.lease = lease; old.leaseUntil = Date.now() + 45000; old.lastSeen = Date.now(); return old;
    }
    check(exam.publication === 'published' && Date.now() >= exam.startsAt && Date.now() < exam.endsAt, 'Ujian belum dibuka atau sudah ditutup');
    const selected = exam.questionIds.map(id => s.questions.find(q => q.id === id && q.status === 'aktif')); check(selected.length > 0 && selected.every(Boolean), 'Soal paket tidak tersedia. Hubungi admin.');
    const questions = (exam.shuffle ? shuffled(selected) : selected).map((q, i) => ({ ...q!, key: q!.id, bankNumber: i + 1, options: exam.shuffle ? shuffled(q!.options) : q!.options }));
    const now = Date.now(); const a: Attempt = { id: randomUUID(), userId: user.id, slug, exam: structuredClone(exam), questions, answers: {}, startedAt: now, deadline: Math.min(now + exam.durationMinutes * 60000, exam.endsAt), lastSeen: now, status: 'active', result: null, lease, leaseUntil: now + 45000 };
    s.attempts.unshift(a); event(s, a.id, 'start'); return a;
  });
}
export function publicAttempt(a: Attempt): PublicAttempt {
  const p = readStore().packages.find(p => p.slug === a.slug)!;
  return { id: a.id, userId: a.userId, slug: a.slug, answers: a.answers, startedAt: a.startedAt, deadline: a.deadline, lastSeen: a.lastSeen, status: a.status,
    result: p.resultsPublished ? a.result : null, exam: { ...publicExam(a.exam, a), resultsPublished: p.resultsPublished },
    questions: a.questions.map(q => ({ id: q.id, key: q.key, bankNumber: q.bankNumber, category: q.category, text: q.text, options: q.options.map(({ id, text }) => ({ id, text })) })), serverNow: Date.now() };
}
export function updateAttempt(userId: string, slug: string, lease: string, input: { type: string; questionKey?: string; optionId?: string; eventId?: string; kind?: string }) {
  return changeStore(s => {
    reconcileAssignments(s); assigned(s, userId, slug); const a = s.attempts.find(a => a.userId === userId && a.slug === slug); if (!a) throw new AppError('Sesi tidak ditemukan', 404);
    if (a.demoScenario) throw new AppError('Sesi simulasi ini hanya untuk dilihat melalui modul pengawasan', 409);
    if (a.status === 'finished') return a; if (Date.now() >= a.deadline) return finalize(s, a, true);
    if (a.lease !== lease) throw new AppError('Sesi aktif di tab/perangkat lain', 409);
    a.lastSeen = Date.now(); a.leaseUntil = Date.now() + 45000;
    if (input.type === 'answer') { const q = a.questions.find(q => q.key === input.questionKey); check(q && q.options.some(o => o.id === input.optionId), 'Jawaban tidak valid'); a.answers[q.key] = input.optionId!; event(s, a.id, 'answer_saved'); }
    else if (input.type === 'event') { check(['hidden', 'visible', 'fullscreen_exit'].includes(input.kind || '') && input.eventId, 'Event tidak valid'); event(s, a.id, input.kind!, `${a.id}:${input.eventId}`); }
    else if (input.type === 'submit') return finalize(s, a);
    else check(input.type === 'heartbeat', 'Aksi tidak valid'); return a;
  });
}
