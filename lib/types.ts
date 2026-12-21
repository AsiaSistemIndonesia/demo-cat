import type { BankQuestion, Exam, ExamResult, Participant } from './mock-data';
export type Role = 'admin' | 'peserta';
export type User = Omit<Participant, 'password'> & { email: string; role: Role; creditPoints?: number; ukomInvitations?: string[] };
export type Account = User & { passwordHash: string };
export type Question = BankQuestion & { status: 'draft' | 'aktif' | 'arsip'; mode: 'binary' | 'weighted'; version: number };
export type AssignmentRule = { ukomId: string; minimumCredit: number };
export type Package = Exam & { startsAt: number; endsAt: number; publication: 'draft' | 'published' | 'closed' | 'archived'; questionIds: string[]; participantIds: string[]; assignmentRule: AssignmentRule; shuffle: boolean; fullscreen: boolean; resultsPublished: boolean; isDemo?: boolean };
export type StoredQuestion = Question & { key: string; bankNumber: number };
export type PublicQuestion = Pick<StoredQuestion, 'id' | 'key' | 'bankNumber' | 'category' | 'text'> & { options: { id: string; text: string }[] };
export type Result = ExamResult & { partial: number };
export type Attempt = { id: string; userId: string; slug: string; exam: Package; questions: StoredQuestion[]; answers: Record<string, string>; startedAt: number; deadline: number; lastSeen: number; status: 'active' | 'finished'; result: Result | null; lease: string; leaseUntil: number; isDemo?: boolean; demoScenario?: { connection: 'online' | 'disconnected'; offsetSeconds: number; anchor: number } };
export type PublicExam = Exam & { fullscreen: boolean; resultsPublished: boolean; resultAvailable: boolean; inProgress: boolean };
export type PublicAttempt = Omit<Attempt, 'exam' | 'questions' | 'lease' | 'leaseUntil'> & { exam: PublicExam; questions: PublicQuestion[]; serverNow: number };
export type MonitorEvent = { id: string; attemptId: string; kind: string; at: number };
export type Review = { attemptId: string; note: string; reviewed: boolean; updatedAt: number; adminId: string };
export type Store = { version: 1; demoRevision?: number; users: Account[]; questions: Question[]; packages: Package[]; attempts: Attempt[]; events: MonitorEvent[]; reviews: Review[]; audit: { id: string; userId: string; action: string; at: number }[]; revokedSessions: string[] };
export type AdminData = Omit<Store, 'users' | 'revokedSessions' | 'version'> & { participants: User[]; updatedAt: number };
export const categoryNames = { TWK: 'Tes Wawasan Kebangsaan', TIU: 'Tes Intelegensi Umum', TKP: 'Tes Karakteristik Pribadi' };
export function publicUser({ passwordHash: _passwordHash, ...user }: Account): User { return user; }
