import type { AdminMenuId, MenuId, RoleAccess, Store } from './types';

export const menuCatalog: { id: MenuId; label: string; href: string; scope: RoleAccess['scope']; description: string }[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/admin/dashboard', scope: 'admin', description: 'Statistik dan ringkasan penyelenggaraan asesmen.' },
  { id: 'bank-soal', label: 'Bank Soal', href: '/admin/bank-soal', scope: 'admin', description: 'Pengelolaan soal, klasifikasi, validasi, dan impor Excel.' },
  { id: 'paket-ujian', label: 'Manajemen Paket Ujian', href: '/admin/paket-ujian', scope: 'admin', description: 'Komposisi bank soal dan konfigurasi paket.' },
  { id: 'manajemen-ujian', label: 'Manajemen Ujian', href: '/admin/manajemen-ujian', scope: 'admin', description: 'Jadwal, publikasi, akses ujian, dan penugasan otomatis.' },
  { id: 'analisis-hasil', label: 'Analisis Hasil', href: '/admin/analisis-hasil', scope: 'admin', description: 'Analisis peserta/item, publikasi hasil, dan sinkronisasi.' },
  { id: 'pengawasan', label: 'Monitoring dan Pengawasan', href: '/admin/pengawasan', scope: 'admin', description: 'Pantau sesi, berikan peringatan, dan tindak lanjut pengawasan.' },
  { id: 'user-management', label: 'User Management', href: '/admin/user-management', scope: 'admin', description: 'Pemetaan akses menu per role SSO dan Audit Trail.' },
  { id: 'participant-exams', label: 'Daftar Ujian', href: '/dashboard', scope: 'participant', description: 'Melihat penugasan dan mengerjakan ujian milik peserta.' },
  { id: 'participant-results', label: 'Hasil Ujian Saya', href: '/hasil-ujian', scope: 'participant', description: 'Melihat hasil dan sertifikat peserta sendiri.' },
];
export const adminMenuIds = menuCatalog.filter(m => m.scope === 'admin').map(m => m.id as AdminMenuId);
export function defaultRoleAccess(now = Date.now()): RoleAccess[] {
  return [
    { id: 'admin', name: 'Administrator', description: 'Administrator aplikasi A-CAT Intelligence.', scope: 'admin', menus: [...adminMenuIds], version: 1, updatedAt: now, updatedBy: 'system' },
    { id: 'peserta', name: 'Peserta Ujian', description: 'Akun peserta yang identitas dan role-nya akan berasal dari SSO.', scope: 'participant', menus: ['participant-exams', 'participant-results'], version: 1, updatedAt: now, updatedBy: 'system' },
  ];
}
export function menusForRole(store: Pick<Store, 'roleAccess'>, role: string): MenuId[] {
  const rules = store.roleAccess ?? defaultRoleAccess(0);
  return rules.find(r => r.id === role)?.menus.filter(id => menuCatalog.some(m => m.id === id)) ?? [];
}
export function landingPath(menus: MenuId[]) { return menuCatalog.find(m => menus.includes(m.id))?.href ?? '/akses-ditolak'; }
export function isAdminMenu(value: string): value is AdminMenuId { return adminMenuIds.includes(value as AdminMenuId); }
export const resourceMenus: Record<string, AdminMenuId> = {
  questions: 'bank-soal', classifications: 'bank-soal', 'question-delete': 'bank-soal', 'question-import': 'bank-soal', 'question-template': 'bank-soal',
  blueprints: 'paket-ujian', executions: 'manajemen-ujian', packages: 'manajemen-ujian', 'execution-action': 'manajemen-ujian', 'participant-import': 'manajemen-ujian',
  'publication-action': 'analisis-hasil', 'sync-send': 'analisis-hasil', 'monitoring-start': 'pengawasan', 'supervisor-action': 'pengawasan', reviews: 'pengawasan',
  'role-access': 'user-management', 'role-create': 'user-management', 'access-management': 'user-management', 'audit-trail': 'user-management',
};
