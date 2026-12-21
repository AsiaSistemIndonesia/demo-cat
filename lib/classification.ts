import { randomUUID } from 'node:crypto';
import type { Question, Store } from './types';
export function registerClassification(store: Store, question: Question) {
  store.classifications ??= [];
  const value = { assessmentType: question.assessmentType ?? 'Uji Kompetensi', category: question.category, subcategory: question.subcategory ?? '', classification: question.classification ?? '' };
  if (!store.classifications.some(c => c.assessmentType === value.assessmentType && c.category === value.category && c.subcategory === value.subcategory && c.classification === value.classification)) store.classifications.push({ id: randomUUID(), ...value });
}
