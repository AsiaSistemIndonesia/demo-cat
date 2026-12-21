import type { Attempt, Package, Store, StoredQuestion, TestPackage } from './types';
import { defaultAdaptive, estimateAbility, nextAdaptiveQuestion } from './adaptive';
import { calculateResult } from './scoring';
export function migrateAcat(store: Store, now = Date.now()) {
  store.blueprints ??= []; store.classifications ??= []; store.syncJobs ??= [];
  store.questions.forEach((q, i) => {
    q.createdAt ??= now - (30 - i) * 86400000; q.updatedAt ??= q.createdAt;
    q.assessmentType ??= 'Uji Kompetensi'; q.subcategory ??= q.category === 'TWK' ? 'Kebangsaan' : q.category === 'TIU' ? 'Penalaran' : 'Perilaku Kerja';
    q.classification ??= 'Kompetensi Dasar'; q.difficulty ??= (['mudah', 'sedang', 'sulit'] as const)[i % 3];
    if (q.mode === 'binary') q.irt ??= { a: 1 + (i % 3) * 0.2, b: (i % 3) - 1, c: 0.2 };
    if (!store.classifications!.some(c => c.category === q.category && c.subcategory === q.subcategory)) store.classifications!.push({ id: `CLS-${q.id}`, assessmentType: q.assessmentType, category: q.category, subcategory: q.subcategory, classification: q.classification });
  });
  for (const exam of store.packages) {
    exam.createdAt ??= now - 7 * 86400000; exam.updatedAt ??= exam.createdAt; exam.assessmentType ??= 'Uji Kompetensi'; exam.code ??= `UJN-${store.packages.indexOf(exam) + 1}`;
    exam.instructions ??= 'Baca pertanyaan dengan teliti. Simpan jawaban sebelum berpindah soal.'; exam.terms ??= 'Peserta memenuhi angka kredit minimum dan menerima undangan ukom.';
    exam.accessOpensAt ??= exam.startsAt; exam.adaptive ??= { ...defaultAdaptive }; exam.blueprintId ??= `PKT-${exam.slug}`;
    if (!store.blueprints.some(b => b.id === exam.blueprintId)) store.blueprints.push({ id: exam.blueprintId, code: `PKT-${store.blueprints.length + 1}`, title: exam.title, description: exam.description,
      assessmentType: exam.assessmentType, level: exam.level, durationMinutes: exam.durationMinutes, passingGrade: exam.passingGrade, instructions: exam.instructions, terms: exam.terms,
      questionIds: [...exam.questionIds], status: 'active', adaptive: { ...defaultAdaptive }, createdAt: exam.createdAt, updatedAt: exam.createdAt } satisfies TestPackage);
  }
  for (const a of store.attempts) for (const q of a.questions) {
    const source = store.questions.find(s => s.id === q.id); if (source) { q.difficulty ??= source.difficulty; q.irt ??= source.irt; }
  }
  if (!store.blueprints.some(b => b.id === 'PKT-DEMO-ADAPTIVE')) {
    const source = store.blueprints.find(b => b.status === 'active');
    const pool: StoredQuestion[] = store.questions.filter(q => q.status === 'aktif' && q.mode === 'binary' && q.irt).map((q, i) => ({ ...structuredClone(q), key: q.id, bankNumber: i + 1 }));
    if (source && pool.length >= 8) {
      const adaptive = { ...defaultAdaptive, enabled: true, minQuestions: 5, maxQuestions: Math.min(10, pool.length) };
      const blueprint: TestPackage = { ...structuredClone(source), id: 'PKT-DEMO-ADAPTIVE', code: 'PKT-3PL-DEMO', title: '[DEMO] Adaptive 3PL', questionIds: pool.map(q => q.id), passingGrade: Math.round(pool.length * 5 * 0.6), adaptive, createdAt: now, updatedAt: now };
      store.blueprints.push(blueprint);
      const original = store.packages.find(p => !p.isDemo && p.publication === 'published');
      if (original) {
        const exam: Package = { ...structuredClone(original), slug: 'demo-asesmen-adaptif', title: '[DEMO] Asesmen Adaptive 3PL', code: 'UJN-3PL-DEMO', blueprintId: blueprint.id,
          startsAt: now - 86400000, endsAt: Date.parse('2030-12-31T23:59:00+07:00'), accessOpensAt: now - 86400000, isDemo: true,
          questionIds: [...blueprint.questionIds], totalQuestions: pool.length, passingGrade: blueprint.passingGrade, adaptive, createdAt: now, updatedAt: now,
          materials: [...new Set(pool.map(q => q.category))].map(code => ({ code, name: code, count: pool.filter(q => q.category === code).length })) };
        store.packages.push(exam);
        const user = store.users.find(u => u.id === 'DUMMY-PST-003');
        if (user) {
          const a: Attempt = { id: 'DEMO-IRT-RESULT', userId: user.id, slug: exam.slug, exam: structuredClone(exam), questions: [], answers: {}, startedAt: now - 7200000, deadline: now - 1800000, lastSeen: now - 3600000, status: 'finished', result: null, lease: 'demo-result', leaseUntil: 0, isDemo: true, responseHistory: [], adaptiveState: { pool, theta: 0, se: 1, stopReason: 'Maksimum soal' } };
          for (let i = 0; i < adaptive.maxQuestions; i++) {
            const next = nextAdaptiveQuestion(pool, a.questions, a.adaptiveState!.theta, adaptive.selection); if (!next) break;
            a.questions.push(next); const selected = next.options.find(o => o.score === (i % 4 === 0 ? 0 : 5))!; a.answers[next.key] = selected.id;
            Object.assign(a.adaptiveState!, estimateAbility(a.questions, a.answers)); a.responseHistory!.push({ questionKey: next.key, optionId: selected.id, answeredAt: a.startedAt + (i + 1) * 180000, theta: a.adaptiveState!.theta, se: a.adaptiveState!.se });
          }
          a.result = calculateResult(a, a.lastSeen); store.attempts.push(a);
        }
      }
    }
  }
  for (const a of store.attempts) if (a.result) a.resultReview ??= { reviewed: true, finalized: true, note: a.isDemo ? 'Hasil simulasi demo' : 'Migrasi hasil terdahulu', adminId: 'DEMO-ADMIN', at: now };
  if (!store.packages.some(p => p.slug === 'demo-ukom-mendatang')) {
    const original = store.packages.find(p => !p.isDemo && p.publication === 'published');
    if (original) store.packages.push({ ...structuredClone(original), slug: 'demo-ukom-mendatang', code: 'UJN-DEMO-NEXT', title: '[DEMO] Ukom Periode Mendatang', startsAt: now + 3 * 86400000,
      endsAt: now + 3 * 86400000 + 3 * 3600000, accessOpensAt: now + 3 * 86400000, date: new Date(now + 3 * 86400000).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }), createdAt: now, updatedAt: now, isDemo: true });
  }
  if (!store.audit.some(a => a.id === 'ACAT-ADMIN-SEED')) {
    store.audit.push({ id: 'ACAT-ADMIN-SEED', userId: 'DEMO-ADMIN', action: 'Asesmen periode mendatang dibuat dan jadwal ujian disiapkan', at: now });
  }
  for (const [id, action, offset] of [['ACAT-PESERTA-SEED', 'Penambahan peserta: 50 akun dummy tersedia untuk demonstrasi', 3600000], ['ACAT-JADWAL-SEED', 'Perubahan jadwal: sesi demo periode mendatang ditetapkan', 1800000]] as const) {
    if (!store.audit.some(a => a.id === id)) store.audit.push({ id, userId: 'DEMO-ADMIN', action, at: now - offset });
  }
}
