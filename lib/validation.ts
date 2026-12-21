import type { AssignmentRule, Package, Question } from './types';
export class AppError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function check(condition: unknown, message: string): asserts condition { if (!condition) throw new AppError(message); }
export function record(value: unknown): Record<string, unknown> { check(value && typeof value === 'object' && !Array.isArray(value), 'Data tidak valid'); return value as Record<string, unknown>; }
export function text(value: unknown, label: string, min = 1, max = 5000) { check(typeof value === 'string' && value.trim().length >= min && value.length <= max, `${label} tidak valid`); return value.trim(); }
export function number(value: unknown, label: string, min: number, max: number) { check(typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max, `${label} tidak valid`); return value; }
function oneOf<T extends string>(value: unknown, values: readonly T[], label: string): T { check(typeof value === 'string' && values.includes(value as T), `${label} tidak valid`); return value as T; }
function ids(value: unknown) { check(Array.isArray(value) && value.length <= 10000 && value.every(v => typeof v === 'string' && v.length <= 150), 'Daftar ID tidak valid'); check(new Set(value).size === value.length, 'ID tidak boleh berulang'); return value as string[]; }
function bool(value: unknown) { check(typeof value === 'boolean', 'Nilai pilihan tidak valid'); return value; }
export function parseQuestion(value: unknown): Omit<Question, 'version'> {
  const v = record(value); check(Array.isArray(v.options) && v.options.length >= 2 && v.options.length <= 5, 'Soal harus memiliki 2–5 opsi');
  const options = v.options.map(option => { const o = record(option); return { id: text(o.id, 'ID opsi', 1, 50), text: text(o.text, 'Teks opsi'), score: number(o.score, 'Bobot', 0, 5) }; });
  const mode = oneOf(v.mode, ['binary', 'weighted'] as const, 'Mode penilaian');
  check(new Set(options.map(o => o.id)).size === options.length, 'ID opsi harus unik');
  check(options.some(o => o.score === 5), 'Minimal satu opsi bernilai 5');
  check(mode !== 'binary' || (options.filter(o => o.score === 5).length === 1 && options.every(o => o.score === 0 || o.score === 5)), 'Pilihan tunggal harus memiliki satu kunci bernilai 5 dan opsi lainnya 0');
  return { id: text(v.id, 'ID soal', 1, 100), text: text(v.text, 'Teks soal', 5, 20000), category: oneOf(v.category, ['TWK', 'TIU', 'TKP'] as const, 'Kategori'), status: oneOf(v.status, ['draft', 'aktif', 'arsip'] as const, 'Status'), mode, options };
}
export function parsePackage(value: unknown) {
  const v = record(value); const slug = text(v.slug, 'Slug', 1, 120); check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug), 'Slug hanya boleh huruf kecil, angka, dan tanda hubung');
  const startsAt = number(v.startsAt, 'Jadwal mulai', 1, 8640000000000000), endsAt = number(v.endsAt, 'Jadwal akhir', 1, 8640000000000000); check(endsAt > startsAt, 'Jadwal akhir harus setelah jadwal mulai');
  const questionIds = ids(v.questionIds), assignmentRule = parseAssignmentRule(v.assignmentRule); check(questionIds.length <= 500, 'Maksimal 500 soal per paket');
  const publication = oneOf(v.publication, ['draft', 'published', 'closed', 'archived'] as const, 'Publikasi'); check(publication !== 'published' || questionIds.length > 0, 'Paket yang dipublikasikan harus memiliki soal');
  return { slug, title: text(v.title, 'Judul', 3, 200), level: text(v.level, 'Jenjang', 1, 100), description: text(v.description, 'Deskripsi', 0), startsAt, endsAt, durationMinutes: number(v.durationMinutes, 'Durasi', 1, 480), passingGrade: number(v.passingGrade, 'Passing grade', 0, questionIds.length * 5), publication, questionIds, assignmentRule, shuffle: bool(v.shuffle), fullscreen: bool(v.fullscreen), resultsPublished: bool(v.resultsPublished) } satisfies Partial<Package>;
}
export function parseAssignmentRule(value: unknown): AssignmentRule {
  const rule = record(value);
  const minimumCredit = rule.minimumCredit;
  check(typeof minimumCredit === 'number' && Number.isFinite(minimumCredit) && minimumCredit >= 0 && minimumCredit <= 1000000, 'Angka kredit minimum harus berupa angka 0–1.000.000');
  return { ukomId: text(rule.ukomId, 'Kode undangan ukom', 1, 100), minimumCredit };
}
