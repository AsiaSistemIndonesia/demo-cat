import { randomUUID } from 'node:crypto';
import { changeStore } from './json-store';
import { currentStore, savePackage, finalize } from './repository';
import { check, record, text, number, parseAdaptive, parseAssignmentRule, parseQuestion } from './validation';
import type { Store, TestPackage } from './types';
import { registerClassification } from './classification';
const audit = (s: Store, userId: string, action: string) => s.audit.push({ id: randomUUID(), userId, action, at: Date.now() });
export function saveBlueprint(input: unknown, adminId: string, create: boolean) {
  const v = record(input), id = text(v.id, 'ID paket', 1, 150), status = text(v.status, 'Status', 1, 20);
  check(['draft', 'active', 'archived'].includes(status), 'Status paket tidak valid');
  check(Array.isArray(v.questionIds) && v.questionIds.every(id => typeof id === 'string') && new Set(v.questionIds).size === v.questionIds.length, 'Daftar soal harus unik');
  const questionIds = v.questionIds as string[], adaptive = parseAdaptive(v.adaptive);
  return changeStore(s => {
    s.blueprints ??= []; const old = s.blueprints.find(b => b.id === id);
    check(create ? !old : old, create ? 'ID paket sudah digunakan' : 'Paket tidak ditemukan');
    const selected = questionIds.map(id => s.questions.find(q => q.id === id));
    check(selected.every(Boolean), 'Soal tidak ditemukan');
    if (status === 'active') check(selected.length > 0 && selected.every(q => q?.status === 'aktif'), 'Paket aktif hanya boleh berisi soal aktif yang valid');
    if (adaptive.enabled) check(questionIds.length >= adaptive.maxQuestions && selected.every(q => q?.mode === 'binary' && q.irt && q.status === 'aktif'), '3PL memerlukan soal pilihan tunggal aktif dengan parameter a,b,c, dan bank mencukupi maksimum soal');
    const data: TestPackage = { id, code: text(v.code, 'Kode paket', 1, 100), title: text(v.title, 'Nama paket', 3, 200), description: text(v.description ?? '', 'Deskripsi', 0, 5000), assessmentType: text(v.assessmentType, 'Jenis asesmen', 1, 100), level: text(v.level ?? '-', 'Jenjang', 1, 100), durationMinutes: number(v.durationMinutes, 'Durasi', 1, 480), passingGrade: number(v.passingGrade, 'Passing grade', 0, questionIds.length * 5), instructions: text(v.instructions ?? '', 'Instruksi', 0, 5000), terms: text(v.terms ?? '', 'Ketentuan', 0, 5000), questionIds, adaptive, status: status as TestPackage['status'], createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
    check(!s.blueprints.some(b => b.id !== id && b.code === data.code), 'Kode paket sudah digunakan');
    s.blueprints = [...s.blueprints.filter(b => b.id !== id), data]; audit(s, adminId, `${create ? 'Paket asesmen baru' : 'Perubahan paket asesmen'}: ${data.title}`); return data;
  });
}
export function saveExecution(input: unknown, adminId: string, create: boolean) {
  const v = record(input), s = currentStore();
  const blueprintId = text(v.blueprintId, 'Paket ujian', 1, 150), b = s.blueprints?.find(b => b.id === blueprintId);
  check(b && b.status === 'active', 'Pilih paket aktif terlebih dahulu');
  const old = s.packages.find(p => p.slug === v.slug);
  const data = savePackage({ ...v, blueprintId, questionIds: b.questionIds, level: b.level, assessmentType: b.assessmentType, passingGrade: b.passingGrade, instructions: b.instructions, terms: b.terms, adaptive: b.adaptive, assignmentRule: parseAssignmentRule(v.assignmentRule), resultsPublished: old?.resultsPublished ?? false }, adminId, create);
  changeStore(store => audit(store, adminId, create ? `Asesmen baru: ${data.title}` : old?.startsAt !== data.startsAt || old?.endsAt !== data.endsAt ? `Perubahan jadwal: ${data.title}` : `Administrasi ujian: ${data.title} (${data.publication})`)); return data;
}
export function executionAction(input: unknown, adminId: string) {
  const v = record(input), slug = text(v.slug, 'Ujian'), action = text(v.action, 'Tindakan');
  return changeStore(s => {
    const exam = s.packages.find(p => p.slug === slug); check(exam, 'Ujian tidak ditemukan');
    check(['close', 'cancel'].includes(action), 'Tindakan tidak valid');
    exam.publication = 'closed'; if (action === 'cancel') exam.cancelledAt = Date.now();
    exam.updatedAt = Date.now();
    for (const a of s.attempts.filter(a => a.slug === slug && a.status === 'active')) {
      if (a.demoScenario) delete a.demoScenario;
      a.terminated = { at: Date.now(), adminId, reason: action === 'cancel' ? 'Ujian dibatalkan' : 'Akses ujian ditutup' }; finalize(s, a);
    }
    audit(s, adminId, `${action === 'cancel' ? 'Pembatalan' : 'Penutupan'} ujian: ${exam.title}`); return exam;
  });
}
export function supervisorAction(input: unknown, adminId: string) {
  const v = record(input), attemptId = text(v.attemptId, 'Sesi'), message = text(v.message, 'Catatan tindakan', 3, 2000), action = text(v.action, 'Tindakan');
  check(['warn', 'note', 'terminate'].includes(action), 'Tindakan pengawas tidak valid');
  return changeStore(s => {
    const a = s.attempts.find(a => a.id === attemptId); check(a, 'Sesi tidak ditemukan');
    check(action === 'note' || a.status === 'active', 'Sesi sudah selesai');
    if (action === 'terminate') { delete a.demoScenario; a.terminated = { at: Date.now(), adminId, reason: message }; finalize(s, a); }
    s.events.push({ id: randomUUID(), attemptId, kind: action === 'warn' ? 'warning_sent' : action === 'terminate' ? 'terminated' : 'supervisor_note', message, adminId, at: Date.now() });
    audit(s, adminId, `Pengawasan ${action}: ${attemptId} — ${message}`); return { success: true };
  });
}
export function publicationAction(input: unknown, adminId: string) {
  const v = record(input), slug = text(v.slug, 'Ujian'), action = text(v.action, 'Tindakan hasil');
  return changeStore(s => {
    const exam = s.packages.find(p => p.slug === slug); check(exam, 'Ujian tidak ditemukan');
    const attempts = s.attempts.filter(a => a.slug === slug && a.result);
    check(attempts.length > 0, 'Belum ada hasil ujian');
    if (action === 'review' || action === 'finalize') {
      check(!s.attempts.some(a => a.slug === slug && a.status === 'active') || action === 'review', 'Masih ada peserta mengerjakan ujian');
      for (const a of attempts) a.resultReview = { reviewed: true, finalized: action === 'finalize', note: text(v.note ?? '', 'Catatan', 0, 2000), adminId, at: Date.now() };
      if (action === 'finalize') exam.resultFinalizedAt = Date.now();
    } else if (action === 'publish') { check(!s.attempts.some(a => a.slug === slug && a.status === 'active') && attempts.every(a => a.resultReview?.finalized), 'Finalisasi seluruh hasil dan selesaikan sesi aktif sebelum publikasi'); exam.resultsPublished = true; }
    else if (action === 'unpublish') exam.resultsPublished = false;
    else if (action === 'set-outcome') {
      const a = attempts.find(a => a.id === v.attemptId); check(a?.result && typeof v.passed === 'boolean', 'Hasil atau status kelulusan tidak valid');
      check(!exam.resultsPublished, 'Tarik publikasi sebelum mengubah kelulusan');
      const note = text(v.note, 'Alasan penetapan', 3, 2000); a.result.passed = v.passed; a.resultReview = { reviewed: true, finalized: false, note, adminId, at: Date.now() }; delete exam.resultFinalizedAt;
    } else if (action === 'queue-sync') {
      check(exam.resultsPublished && !s.attempts.some(a => a.slug === slug && a.status === 'active') && attempts.every(a => a.resultReview?.finalized), 'Publikasikan hasil final dan selesaikan sesi aktif sebelum sinkronisasi');
      s.syncJobs ??= []; check(!s.syncJobs.some(j => j.slug === slug && j.status === 'queued'), 'Hasil sudah dalam antrean');
      s.syncJobs.push({ id: randomUUID(), slug, status: 'queued', at: Date.now(), message: 'Menunggu koneksi SI-JFI; payload tersedia untuk ekspor.', payload: attempts.map(a => ({ participantId: a.userId, examId: slug, score: a.result!.score, theta: a.result!.theta ?? null, passed: a.result!.passed, finishedAt: a.result!.finishedAt })) });
    } else check(false, 'Tindakan hasil tidak valid');
    audit(s, adminId, `Analisis hasil ${action}: ${exam.title}`); return { success: true };
  });
}
export function importQuestionRows(rows: Record<string, string>[], apply: boolean, adminId: string) {
  check(rows.length > 0 && rows.length <= 1000, 'Impor harus berisi 1–1.000 soal');
  return changeStore(s => {
    const ids = new Set(s.questions.map(q => q.id)), errors: string[] = [];
    const questions = rows.flatMap((row, i) => {
      try {
        const scoreValues = (row.scores || '').split(';').map(Number), correct = 'ABCDE'.indexOf(row.correctKey?.trim().toUpperCase());
        const mode = row.mode || 'binary';
        const options = ['A', 'B', 'C', 'D', 'E'].flatMap((letter, index) => row[`option${letter}`] ? [{ id: `o${index + 1}`, text: row[`option${letter}`], score: mode === 'weighted' ? scoreValues[index] : index === correct ? 5 : 0 }] : []);
        const parsed = parseQuestion({ id: row.code, text: row.question, assessmentType: row.assessmentType || 'Uji Kompetensi', category: row.category, subcategory: row.subcategory, classification: row.classification, mode, difficulty: row.difficulty || 'sedang', status: row.status || 'draft', options, explanation: row.explanation, mediaUrl: row.mediaUrl,
          irt: mode === 'binary' && row.a && row.b !== '' && row.c !== '' ? { a: Number(row.a), b: Number(row.b), c: Number(row.c) } : undefined });
        check(!ids.has(parsed.id), 'Kode soal sudah ada / berulang'); ids.add(parsed.id);
        return [{ ...parsed, version: 1, createdAt: Date.now(), updatedAt: Date.now() }];
      } catch (error) { errors.push(`Baris ${i + 2}: ${(error as Error).message}`); return []; }
    });
    if (apply) { check(!errors.length, errors.slice(0, 20).join('; ')); s.questions.push(...questions); for (const q of questions) registerClassification(s, q); audit(s, adminId, `Impor Excel: ${questions.length} soal ditambahkan`); }
    return { count: questions.length, errors, applied: apply && !errors.length };
  });
}
export function deleteQuestion(id: string, adminId: string) {
  return changeStore(s => { const q = s.questions.find(q => q.id === id); check(q, 'Soal tidak ditemukan'); q.status = 'arsip'; q.updatedAt = Date.now(); audit(s, adminId, `Hapus/arsip soal ${id}; snapshot historis dipertahankan`); return { success: true }; });
}
export function saveClassification(input: unknown, adminId: string) {
  const v = record(input);
  return changeStore(s => {
    s.classifications ??= []; const id = v.id ? text(v.id, 'ID') : randomUUID();
    const value = { id, assessmentType: text(v.assessmentType, 'Jenis asesmen', 1, 100), category: text(v.category, 'Kategori', 1, 100), subcategory: text(v.subcategory ?? '', 'Subkategori', 0, 100), classification: text(v.classification ?? '', 'Klasifikasi', 0, 100) };
    s.classifications = [...s.classifications.filter(c => c.id !== id), value]; audit(s, adminId, `Klasifikasi soal: ${value.category} / ${value.subcategory}`); return value;
  });
}
export async function sendSyncJob(jobId: string, adminId: string) {
  const endpoint = process.env.SIJFI_RESULTS_URL, token = process.env.SIJFI_API_TOKEN;
  check(endpoint && token && endpoint.startsWith('https://'), 'Koneksi SI-JFI belum dikonfigurasi. Gunakan ekspor payload atau isi SIJFI_RESULTS_URL dan SIJFI_API_TOKEN.');
  const job = currentStore().syncJobs?.find(j => j.id === jobId); check(job && job.status !== 'sent', 'Antrean tidak tersedia atau sudah dikirim');
  let status: 'sent' | 'failed' = 'failed', message = 'Pengiriman gagal';
  try { const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': job.id }, body: JSON.stringify(job.payload), redirect: 'error', signal: AbortSignal.timeout(15000) }); status = response.ok ? 'sent' : 'failed'; message = response.ok ? 'SI-JFI menerima hasil' : `SI-JFI mengembalikan HTTP ${response.status}`; }
  catch { message = 'Koneksi SI-JFI gagal atau melewati batas waktu'; }
  return changeStore(s => { const current = s.syncJobs!.find(j => j.id === jobId)!; current.status = status; current.message = message; current.at = Date.now(); audit(s, adminId, `Sinkronisasi SI-JFI ${status}: ${job.slug}`); return current; });
}
