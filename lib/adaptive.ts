import type { AdaptiveConfig, StoredQuestion } from './types';
export const defaultAdaptive: AdaptiveConfig = { enabled: false, model: '3PL', selection: 'mfi', initialTheta: 0, minQuestions: 5, maxQuestions: 10, stopping: 'length', targetSE: 0.4 };
export function probability(theta: number, item: { a: number; b: number; c: number }) {
  return item.c + (1 - item.c) / (1 + Math.exp(-item.a * (theta - item.b)));
}
export function itemInformation(theta: number, item: { a: number; b: number; c: number }) {
  const logistic = 1 / (1 + Math.exp(-item.a * (theta - item.b))), p = probability(theta, item);
  const derivative = (1 - item.c) * item.a * logistic * (1 - logistic);
  return derivative * derivative / Math.max(1e-12, p * (1 - p));
}
/** EAP with a standard normal prior, D=1, and fixed quadrature [-4,4]. */
export function estimateAbility(questions: StoredQuestion[], answers: Record<string, string>) {
  const grid: { theta: number; logWeight: number }[] = [];
  for (let i = 0; i <= 160; i++) {
    const theta = -4 + i * 0.05; let logWeight = -theta * theta / 2;
    for (const q of questions) {
      if (!q.irt || !answers[q.key]) continue;
      const correct = q.options.find(o => o.id === answers[q.key])?.score === 5;
      const p = Math.min(1 - 1e-12, Math.max(1e-12, probability(theta, q.irt)));
      logWeight += Math.log(correct ? p : 1 - p);
    }
    grid.push({ theta, logWeight });
  }
  const max = Math.max(...grid.map(g => g.logWeight));
  const weights = grid.map(g => Math.exp(g.logWeight - max));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const theta = grid.reduce((sum, g, i) => sum + g.theta * weights[i], 0) / total;
  const variance = grid.reduce((sum, g, i) => sum + (g.theta - theta) ** 2 * weights[i], 0) / total;
  return { theta, se: Math.sqrt(variance) };
}
export function nextAdaptiveQuestion(pool: StoredQuestion[], used: StoredQuestion[], theta: number, method: AdaptiveConfig['selection']) {
  const ids = new Set(used.map(q => q.id));
  return pool.filter(q => !ids.has(q.id) && q.mode === 'binary' && q.irt).sort((a, b) => method === 'closest'
    ? Math.abs(a.irt!.b - theta) - Math.abs(b.irt!.b - theta)
    : itemInformation(theta, b.irt!) - itemInformation(theta, a.irt!))[0];
}
