import { randomUUID } from 'node:crypto';
import { changeStore, readStore } from './json-store';
import { AppError, check, record, text } from './validation';
import { defaultRoleAccess, menuCatalog, menusForRole } from './menu-access';
import type { AuditEntry, MenuId, Store } from './types';

export function assertMenuAccess(store: Pick<Store, 'roleAccess'>, role: string, menu: MenuId) {
  if (!menusForRole(store, role).includes(menu)) throw new AppError('Role Anda tidak memiliki akses ke menu ini', 403);
}
function assertManager(store: Store, actorId: string) {
  const actor = store.users.find(u => u.id === actorId);
  check(actor, 'Akun tidak ditemukan'); assertMenuAccess(store, actor.role, 'user-management'); return actor;
}
export function accessManagementData(actorId: string) {
  const store = readStore(), actor = assertManager(store, actorId);
  return { actor: { id: actor.id, role: actor.role }, roles: (store.roleAccess ?? defaultRoleAccess()).map(role => ({ ...role, accountCount: store.users.filter(u => u.role === role.id).length })), menus: menuCatalog };
}
export function saveRoleAccess(input: unknown, actorId: string) {
  const v = record(input), roleId = text(v.roleId, 'Role', 1, 50);
  check(Array.isArray(v.menus) && v.menus.length <= menuCatalog.length && v.menus.every(id => typeof id === 'string' && menuCatalog.some(m => m.id === id)), 'Daftar akses menu tidak valid');
  check(new Set(v.menus).size === v.menus.length, 'Menu tidak boleh berulang');
  return changeStore(store => {
    const actor = assertManager(store, actorId); store.roleAccess ??= defaultRoleAccess();
    const role = store.roleAccess.find(r => r.id === roleId); check(role, 'Role tidak ditemukan');
    if (v.version !== role.version) throw new AppError('Hak akses role telah berubah. Muat ulang sebelum menyimpan.', 409);
    const menus = v.menus as MenuId[];
    check(menus.every(id => menuCatalog.find(m => m.id === id)?.scope === role.scope), 'Menu tidak sesuai lingkup role');
    check(role.id !== 'admin' || menus.includes('user-management'), 'Administrator harus tetap memiliki akses User Management');
    const before = [...role.menus]; role.menus = [...menus]; role.version++; role.updatedAt = Date.now(); role.updatedBy = actor.id;
    store.audit.push({ id: randomUUID(), userId: actor.id, actorRole: actor.role, module: 'user-management', subjectRole: role.id, action: `Perubahan hak akses role ${role.name} (${role.id})`, before, after: [...menus], at: Date.now() });
    return { success: true, role };
  });
}
export function createSsoRole(input: unknown, actorId: string) {
  const v = record(input), id = text(v.id, 'Kode role SSO', 2, 50), name = text(v.name, 'Nama role', 2, 100), description = text(v.description ?? '', 'Deskripsi', 0, 500);
  check(/^[a-z][a-z0-9_-]+$/.test(id), 'Kode role menggunakan huruf kecil, angka, tanda hubung, atau underscore');
  return changeStore(store => {
    const actor = assertManager(store, actorId); store.roleAccess ??= defaultRoleAccess();
    check(!store.roleAccess.some(r => r.id === id), 'Role sudah tersedia');
    const role = { id, name, description, scope: 'admin' as const, menus: [], version: 1, updatedAt: Date.now(), updatedBy: actor.id };
    store.roleAccess.push(role);
    store.audit.push({ id: randomUUID(), userId: actor.id, actorRole: actor.role, module: 'user-management', subjectRole: id, action: `Pemetaan role SSO ditambahkan: ${name} (${id})`, before: [], after: [], at: Date.now() });
    return { success: true, role };
  });
}
export function auditTrailData(actorId: string, filters: { page?: number; actor?: string; search?: string }) {
  const store = readStore(); assertManager(store, actorId);
  const page = Math.max(1, Math.floor(filters.page || 1)), pageSize = 10, query = (filters.search ?? '').trim().toLocaleLowerCase('id');
  const users = new Map(store.users.map(u => [u.id, u]));
  const actorName = (id: string) => users.get(id)?.name ?? (id === 'registration' ? 'Registrasi Peserta' : id === 'seed' || id === 'system' ? 'Sistem' : id);
  const rows = store.audit.filter(entry => (!filters.actor || entry.userId === filters.actor) && (!query || `${entry.action} ${entry.module ?? ''} ${actorName(entry.userId)}`.toLocaleLowerCase('id').includes(query))).sort((a, b) => b.at - a.at);
  const actualPage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  const entries = rows.slice((actualPage - 1) * pageSize, actualPage * pageSize).map(entry => ({ ...entry, actorName: actorName(entry.userId), actorRole: entry.actorRole ?? users.get(entry.userId)?.role ?? 'system' }));
  return { entries, total: rows.length, page: actualPage, pageSize, actors: [...new Set(store.audit.map(a => a.userId))].map(id => ({ id, name: actorName(id) })) };
}
export type AccessManagementData = ReturnType<typeof accessManagementData>;
export type AuditTrailData = ReturnType<typeof auditTrailData>;
export type AuditTrailEntry = AuditEntry & { actorName: string; actorRole: string };
