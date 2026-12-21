import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStore } from './json-store';
import { readToken } from './auth-token';
import { publicUser, type Role, type User, type MenuId } from './types';
import { AppError } from './validation';
import { adminMenuIds, landingPath, menusForRole } from './menu-access';
export const SESSION_COOKIE = 'cat_session';
export async function getCurrentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value; if (!token) return null;
  const session = readToken(token); if (!session) return null;
  const data = readStore(); if (data.revokedSessions.includes(session.id)) return null;
  const user = data.users.find(u => u.id === session.userId); return user ? { ...publicUser(user), allowedMenus: menusForRole(data, user.role) } : null;
}
export async function requireUser(role?: Role) {
  const user = await getCurrentUser(); if (!user) redirect('/login');
  if (role && user.role !== role) redirect(landingPath(user.allowedMenus ?? [])); return user;
}
export async function requireApiUser(role?: Role) {
  const user = await getCurrentUser(); if (!user) throw new AppError('Silakan login terlebih dahulu', 401);
  if (role && user.role !== role) throw new AppError('Anda tidak memiliki akses', 403); return user;
}
export async function requireMenu(menu: MenuId) {
  const user = await requireUser();
  if (!user.allowedMenus?.includes(menu)) redirect(`/akses-ditolak?menu=${encodeURIComponent(menu)}`);
  return user;
}
export async function requireAdminUser() {
  const user = await requireUser();
  if (!adminMenuIds.some(menu => user.allowedMenus?.includes(menu))) redirect(landingPath(user.allowedMenus ?? []));
  return user;
}
export async function requireApiMenu(menu: MenuId) {
  const user = await requireApiUser();
  if (!user.allowedMenus?.includes(menu)) throw new AppError('Role Anda tidak memiliki akses ke menu ini', 403);
  return user;
}
export async function getParticipant(menu: 'participant-exams' | 'participant-results' = 'participant-exams') {
  const user = await requireMenu(menu);
  if (user.role !== 'peserta') redirect(landingPath(user.allowedMenus ?? []));
  return user;
}
