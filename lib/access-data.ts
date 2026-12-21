import { adminData } from './repository';
import { readStore } from './json-store';
import { assertMenuAccess } from './access-management';
import type { AdminData, AdminMenuId, Attempt, Package, Question, User } from './types';

function questionMetadata(q: Question): Question { return { ...q, text: '', options: [], explanation: '', mediaUrl: '' }; }
function examMetadata(p: Package): Package { return { ...p, accessCode: undefined }; }
function attemptSummary(a: Attempt): Attempt { return { ...a, questions: [], answers: {}, lease: '', leaseUntil: 0, adaptiveState: undefined, responseHistory: undefined }; }
function monitoringAttempt(a: Attempt): Attempt {
  return { ...a, result: null, exam: examMetadata(a.exam), questions: a.questions.map(q => ({ ...q, options: [], irt: undefined, explanation: '', mediaUrl: '' })), adaptiveState: undefined, responseHistory: undefined, lease: '', leaseUntil: 0 };
}
/** Each page receives only data needed by that menu, including its read-only dependencies. */
export function scopedAdminData(menu: AdminMenuId, user: User): AdminData {
  assertMenuAccess(readStore(), user.role, menu);
  const source = adminData();
  const empty: AdminData = { questions: [], packages: [], participants: [], attempts: [], events: [], reviews: [], audit: [], blueprints: [], classifications: [], syncJobs: [], updatedAt: source.updatedAt };
  if (menu === 'user-management') return empty;
  if (menu === 'bank-soal') return { ...empty, questions: source.questions, classifications: source.classifications, blueprints: source.blueprints };
  if (menu === 'paket-ujian') return { ...empty, questions: source.questions.map(q => ({ ...q, options: [], explanation: '', mediaUrl: '' })), blueprints: source.blueprints, classifications: source.classifications };
  if (menu === 'manajemen-ujian') return { ...empty, packages: source.packages, participants: source.participants, blueprints: source.blueprints, attempts: source.attempts.map(a => ({ ...attemptSummary(a), exam: examMetadata(a.exam), result: null })) };
  if (menu === 'analisis-hasil') return { ...empty, questions: source.questions.map(questionMetadata), packages: source.packages.map(examMetadata), participants: source.participants, attempts: source.attempts.map(a => ({ ...a, exam: examMetadata(a.exam), adaptiveState: undefined })), syncJobs: source.syncJobs };
  if (menu === 'pengawasan') return { ...empty, packages: source.packages.map(examMetadata), participants: source.participants.map(({ creditPoints: _credit, ukomInvitations: _invitations, ...user }) => user), blueprints: source.blueprints, attempts: source.attempts.map(monitoringAttempt), events: source.events, reviews: source.reviews };
  return { ...empty, questions: source.questions.map(questionMetadata), packages: source.packages.map(examMetadata), participants: source.participants,
    attempts: source.attempts.map(a => ({ ...attemptSummary(a), exam: examMetadata(a.exam) })), audit: source.audit.slice(-10).map(({ id, userId, action, at }) => ({ id, userId, action, at })) };
}
