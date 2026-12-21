'use client';
import { useMemo, useState } from 'react';
import type { AdminData, AssignmentRule } from '@/lib/types';
import { assignmentPreview } from '@/lib/eligibility';
import { Field, fieldClass, Pager, Pill } from './shared';

export function AssignmentRules({ rule, onChange, data, slug }: { rule: AssignmentRule; onChange: (rule: AssignmentRule) => void; data: AdminData; slug: string }) {
  const [search, setSearch] = useState(''), [filter, setFilter] = useState(''), [page, setPage] = useState(1);
  const preview = useMemo(() => assignmentPreview({ users: data.participants, attempts: data.attempts }, rule, slug), [data.participants, data.attempts, rule, slug]);
  const invitations = [...new Set(data.participants.flatMap(u => u.ukomInvitations ?? []))].sort();
  const rows = preview.rows.filter(row => `${row.name} ${row.nip} ${row.institution}`.toLowerCase().includes(search.toLowerCase()) && (!filter || (filter === 'eligible' ? row.eligible : filter === 'retained' ? row.retained : !row.eligible && !row.retained)));
  const shownPage = Math.min(page, Math.max(1, Math.ceil(rows.length / 10)));
  return <section className="space-y-4 rounded-xl border p-4">
    <div><h3 className="font-bold">Penugasan peserta otomatis</h3><p className="mt-1 text-sm text-muted-foreground">Peserta wajib memenuhi angka kredit minimum dan memiliki undangan dengan kode ukom yang sama. Daftar penerima dihitung ulang otomatis saat data berubah.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Kode undangan ukom"><input required maxLength={100} list="ukom-invitation-codes" className={fieldClass} value={rule.ukomId} onChange={e => onChange({ ...rule, ukomId: e.target.value })} /><datalist id="ukom-invitation-codes">{invitations.map(code => <option key={code} value={code} />)}</datalist></Field>
      <Field label="Angka kredit minimum"><input required type="number" min={0} max={1000000} step="any" className={fieldClass} value={rule.minimumCredit} onChange={e => onChange({ ...rule, minimumCredit: Number(e.target.value) })} /></Field>
    </div>
    <p className="text-xs text-muted-foreground">Ambang pada data demo hanya contoh. Atur sesuai ketentuan ukom yang digunakan. Undangan berasal dari data sumber, bukan dibuat otomatis dari angka kredit.</p>
    <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-3 text-sm"><div><p className="text-xs text-muted-foreground">Memenuhi syarat</p><p className="mt-1 font-bold text-emerald-700">{preview.eligibleCount}</p></div><div><p className="text-xs text-muted-foreground">Belum memenuhi</p><p className="mt-1 font-bold text-amber-800">{preview.excludedCount}</p></div><div><p className="text-xs text-muted-foreground">Sesi dipertahankan</p><p className="mt-1 font-bold">{preview.retainedCount}</p></div></div>
    {preview.retainedCount > 0 && <p className="text-xs text-muted-foreground">Sesi/hasil peserta yang sudah mulai tetap dapat diakses walaupun data kelayakannya berubah; peserta tersebut tidak dihitung sebagai peserta baru yang memenuhi syarat.</p>}
    <div className="flex flex-wrap gap-2"><input aria-label="Cari hasil penentuan peserta" className={`${fieldClass} min-w-44 flex-1`} placeholder="Cari nama, NIP, atau instansi" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /><select aria-label="Filter kelayakan" className={`${fieldClass} sm:w-auto`} value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}><option value="">Semua peserta ({preview.total})</option><option value="eligible">Memenuhi syarat</option><option value="excluded">Belum memenuhi</option><option value="retained">Sesi dipertahankan</option></select></div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs text-muted-foreground"><tr><th className="p-2">Peserta</th><th className="p-2">Angka kredit</th><th className="p-2">Undangan</th><th className="p-2">Hasil evaluasi</th></tr></thead><tbody className="divide-y">{rows.slice((shownPage - 1) * 10, shownPage * 10).map(row => <tr key={row.id}><td className="p-2"><p className="font-medium">{row.name}</p><p className="text-xs text-muted-foreground">{row.nip} · {row.institution}</p></td><td className="p-2">{row.creditPoints ?? 'Belum ada'}</td><td className="p-2">{row.invited ? 'Ada' : 'Belum ada'}</td><td className="p-2"><Pill tone={row.eligible ? 'good' : 'warning'}>{row.eligible ? 'Memenuhi syarat' : row.retained ? 'Sesi dipertahankan' : 'Belum memenuhi'}</Pill>{!row.eligible && <p className="mt-1 max-w-64 text-xs text-muted-foreground">{row.reasons.join('; ')}</p>}</td></tr>)}{!rows.length && <tr><td colSpan={4} className="p-5 text-center text-muted-foreground">Tidak ada peserta sesuai filter.</td></tr>}</tbody></table></div>
    <Pager page={shownPage} count={rows.length} onChange={setPage} />
    <p className="text-xs text-muted-foreground">{preview.eligibleCount + preview.retainedCount} penerima paket setelah disimpan. Evaluasi di server menjadi acuan akhir.</p>
  </section>;
}
