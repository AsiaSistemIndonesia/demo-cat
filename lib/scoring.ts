import type { Attempt, Result } from './types';
export function calculateResult(attempt: Attempt, finishedAt: number): Result {
  let score = 0, correct = 0, partial = 0, wrong = 0, unanswered = 0;
  const categoryScores = attempt.exam.materials.map(m => ({ code: m.code, score: 0, max: 0 }));
  for (const q of attempt.questions) {
    const bucket = categoryScores.find(c => c.code === q.category)!; bucket.max += 5;
    const selected = q.options.find(o => o.id === attempt.answers[q.key]);
    if (!selected) { unanswered++; continue; }
    score += selected.score; bucket.score += selected.score;
    if (selected.score === 5) correct++; else if (selected.score > 0) partial++; else wrong++;
  }
  const passingGrade = attempt.exam.adaptive?.enabled ? Math.round(attempt.exam.passingGrade / Math.max(1, attempt.exam.totalQuestions * 5) * (attempt.questions.length * 5) * 100) / 100 : attempt.exam.passingGrade;
  return { slug: attempt.slug, score, maxScore: attempt.questions.length * 5, correct, partial, wrong, unanswered, total: attempt.questions.length, passingGrade, passed: score >= passingGrade, startedAt: attempt.startedAt, finishedAt, categoryScores,
    ...(attempt.adaptiveState ? { theta: attempt.adaptiveState.theta, standardError: attempt.adaptiveState.se, stoppingReason: attempt.adaptiveState.stopReason ?? 'Dikirim peserta / batas waktu' } : {}) };
}
