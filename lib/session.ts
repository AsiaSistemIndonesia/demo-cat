import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStore } from './json-store';
import { readToken } from './auth-token';
import { publicUser, type Role, type User } from './types';
import { AppError } from './validation';
export const SESSION_COOKIE = 'cat_session';
export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value; if (!token) return null;
  const session = readToken(token); if (!session) return null;
  const data = readStore(); if (data.revokedSessions.includes(session.id)) return null;
  const user = data.users.find(u => u.id === session.userId); return user ? publicUser(user) : null;
}
export async function requireUser(role?: Role) {
  const user = await getCurrentUser(); if (!user) redirect('/login');
  if (role && user.role !== role) redirect(user.role === 'admin' ? '/admin/dashboard' : '/dashboard'); return user;
}
export async function requireApiUser(role?: Role) {
  const user = await getCurrentUser(); if (!user) throw new AppError('Silakan login terlebih dahulu', 401);
  if (role && user.role !== role) throw new AppError('Anda tidak memiliki akses', 403); return user;
}
export const getParticipant = () => requireUser('peserta');
