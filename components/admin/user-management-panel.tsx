'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { AccessManagementData, AuditTrailData, AuditTrailEntry } from '@/lib/access-management';
import type { MenuId } from '@/lib/types';
import { menuCatalog } from '@/lib/menu-access';
import { at, Field, fieldClass, Modal, mutate, Pager, Pill } from './shared';

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'Gagal memuat data');
  return body;
}

export function UserManagementPanel({ refreshedAt }: { refreshedAt: number }) {
  const router = useRouter();
  const [tab, setTab] = useState<'roles' | 'audit'>('roles');
  const [config, setConfig] = useState<AccessManagementData | null>(null);
  const [roleId, setRoleId] = useState('admin');
  const [menus, setMenus] = useState<MenuId[]>([]);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newRole, setNewRole] = useState({ id: '', name: '', description: '' });
  const [audit, setAudit] = useState<AuditTrailData | null>(null);
  const [page, setPage] = useState(1), [actor, setActor] = useState(''), [search, setSearch] = useState('');
  const [detail, setDetail] = useState<AuditTrailEntry | null>(null);
  const role = config?.roles.find(r => r.id === roleId);
  const dirty = !!role && (role.menus.length !== menus.length || role.menus.some(id => !menus.includes(id)));

  const loadConfig = useCallback(async () => {
    const value = await read<AccessManagementData>('/api/demo/admin/access-management');
    setConfig(value);
    return value;
  }, []);
  useEffect(() => { let active = true; void loadConfig().catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [loadConfig, refreshedAt]);
  useEffect(() => { setMenus(role ? [...role.menus] : []); }, [role]);
  useEffect(() => {
    if (tab !== 'audit') return;
    let active = true;
    const query = new URLSearchParams({ page: String(page), actor, search });
    void read<AuditTrailData>(`/api/demo/admin/audit-trail?${query}`).then(value => { if (active) { setAudit(value); setError(''); } }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [tab, page, actor, search, refreshedAt]);

  async function save() {
    if (!role) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await mutate('role-access', { roleId, menus, version: role.version });
      await loadConfig(); router.refresh();
      setNotice('Hak akses role berhasil disimpan.');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await mutate('role-create', newRole); await loadConfig(); setRoleId(newRole.id); setCreating(false);
      setNewRole({ id: '', name: '', description: '' }); setNotice('Role ditambahkan. Pilih menu yang dapat diakses, lalu simpan.');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const labels = (ids: MenuId[] | undefined) => ids?.length ? ids.map(id => menuCatalog.find(m => m.id === id)?.label ?? id).join(', ') : 'Tidak ada akses menu';

  return <section className="space-y-5">
    <p className="text-sm text-muted-foreground">Identitas akun nantinya berasal dari SSO. Gunakan modul ini untuk mengatur akses menu berdasarkan role dan meninjau aktivitas administrasi.</p>
    <div role="tablist" aria-label="User Management" className="flex gap-2 border-b pb-3">
      <Button role="tab" id="roles-tab" aria-controls="roles-panel" aria-selected={tab === 'roles'} variant={tab === 'roles' ? 'default' : 'outline'} onClick={() => setTab('roles')}>Hak Akses Role</Button>
      <Button role="tab" id="audit-tab" aria-controls="audit-panel" aria-selected={tab === 'audit'} variant={tab === 'audit' ? 'default' : 'outline'} onClick={() => setTab('audit')}>Audit Trail</Button>
    </div>
    {error && <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">{error} <button type="button" className="underline" onClick={() => void loadConfig().then(() => setError('')).catch(e => setError(e.message))}>Muat ulang hak akses</button></p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {tab === 'roles' && <div role="tabpanel" id="roles-panel" aria-labelledby="roles-tab" className="space-y-5 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-end justify-between gap-4"><div className="w-full max-w-md"><Field label="Role"><select className={fieldClass} value={roleId} disabled={!config || busy} onChange={e => { setRoleId(e.target.value); setNotice(''); }}>{config?.roles.map(r => <option key={r.id} value={r.id}>{r.name} ({r.id})</option>)}</select></Field></div><Button variant="outline" disabled={busy || !config} onClick={() => setCreating(true)}>Tambah Role SSO</Button></div>
      {!config ? <p role="status">Memuat hak akses...</p> : role && <>
        <div><h2 className="font-semibold">Menu yang dapat diakses {role.name}</h2><p className="mt-1 text-sm text-muted-foreground">{role.description} · {role.accountCount} akun demo menggunakan role ini.</p></div>
        <fieldset disabled={busy} className="grid gap-3 md:grid-cols-2"><legend className="sr-only">Pilih akses menu</legend>{config.menus.filter(m => m.scope === role.scope).map(menu => <label key={menu.id} className="flex cursor-pointer items-start gap-3 rounded-lg border p-4 has-[:checked]:border-primary has-[:checked]:bg-primary/5"><input type="checkbox" className="mt-1 size-4 accent-primary" checked={menus.includes(menu.id)} disabled={role.id === 'admin' && menu.id === 'user-management'} onChange={e => setMenus(current => e.target.checked ? [...current, menu.id] : current.filter(id => id !== menu.id))} /><span><span className="font-medium">{menu.label}</span><span className="mt-1 block text-xs text-muted-foreground">{menu.description}</span></span></label>)}</fieldset>
        {role.id === 'admin' && <p className="text-xs text-muted-foreground">Akses User Management untuk administrator tetap aktif agar pengaturan hak akses selalu dapat dikelola.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-xs text-muted-foreground">Terakhir diperbarui {at(role.updatedAt)} · Versi {role.version}</p><div className="flex gap-2"><Button variant="outline" disabled={busy || !dirty} onClick={() => setMenus([...role.menus])}>Batalkan Perubahan</Button><Button disabled={busy || !dirty} onClick={() => void save()}>{busy ? 'Menyimpan...' : 'Simpan Hak Akses'}</Button></div></div>
      </>}
    </div>}
    {tab === 'audit' && <div role="tabpanel" id="audit-panel" aria-labelledby="audit-tab" className="space-y-4 rounded-xl border bg-card p-5">
      <div className="grid gap-4 md:grid-cols-2"><Field label="Pelaku aktivitas"><select className={fieldClass} value={actor} onChange={e => { setActor(e.target.value); setPage(1); }}><option value="">Semua pelaku</option>{audit?.actors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Cari aktivitas"><input className={fieldClass} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Cari aktivitas administrasi" /></Field></div>
      <div className="overflow-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr>{['Waktu', 'Pelaku', 'Aktivitas', 'Detail'].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{audit?.entries.map(entry => <tr key={entry.id} className="border-b"><td className="whitespace-nowrap p-3">{at(entry.at)}</td><td className="p-3"><div>{entry.actorName}</div><Pill>{entry.actorRole}</Pill></td><td className="min-w-64 p-3">{entry.action}</td><td className="p-3"><Button variant="outline" size="sm" onClick={() => setDetail(entry)}>Detail</Button></td></tr>)}</tbody></table>{!audit ? <p role="status" className="p-4">Memuat audit trail...</p> : !audit.entries.length && <p className="p-4 text-sm text-muted-foreground">Tidak ada aktivitas yang sesuai filter.</p>}</div>
      {audit && <Pager page={audit.page} count={audit.total} onChange={setPage} />}
    </div>}
    {creating && <Modal title="Tambah Role SSO" close={() => { if (!busy) setCreating(false); }}><form onSubmit={create} className="space-y-4"><p className="text-sm text-muted-foreground">Samakan kode role dengan role dari SSO. Role baru belum memiliki akses menu sampai checkbox disimpan.</p><Field label="Kode role SSO"><input className={fieldClass} required pattern="[a-z][a-z0-9_-]+" maxLength={50} placeholder="pengawas" value={newRole.id} onChange={e => setNewRole({ ...newRole, id: e.target.value })} /></Field><Field label="Nama role"><input className={fieldClass} required minLength={2} maxLength={100} value={newRole.name} onChange={e => setNewRole({ ...newRole, name: e.target.value })} /></Field><Field label="Deskripsi"><textarea className={fieldClass} maxLength={500} value={newRole.description} onChange={e => setNewRole({ ...newRole, description: e.target.value })} /></Field><Button type="submit" disabled={busy}>Tambahkan Role</Button></form></Modal>}
    {detail && <Modal title="Detail Audit Trail" close={() => setDetail(null)}><dl className="space-y-4 text-sm"><div><dt className="font-semibold">Waktu</dt><dd>{at(detail.at)}</dd></div><div><dt className="font-semibold">Pelaku</dt><dd>{detail.actorName} ({detail.actorRole})</dd></div><div><dt className="font-semibold">Aktivitas</dt><dd>{detail.action}</dd></div>{detail.subjectRole && <div><dt className="font-semibold">Role yang diatur</dt><dd>{detail.subjectRole}</dd></div>}{detail.before && <><div><dt className="font-semibold">Akses sebelumnya</dt><dd>{labels(detail.before)}</dd></div><div><dt className="font-semibold">Akses sesudahnya</dt><dd>{labels(detail.after)}</dd></div></>}</dl></Modal>}
  </section>;
}
