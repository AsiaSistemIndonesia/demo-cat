'use client';
import type { AdminData } from '@/lib/types';
import { evaluateEligibility } from '@/lib/eligibility';
import { DataTable, Metric } from './workspace-ui';
import { at, Pill } from './shared';
export function DashboardPanel({ data }: { data: AdminData }) {
  const finished = data.attempts.filter(a => a.result), average = finished.length ? (finished.reduce((sum, a) => sum + a.result!.score, 0) / finished.length).toFixed(1) : '—';
  const groups = new Map<string, number>([['Terdaftar / belum memenuhi syarat', 0], ['Layak / menunggu jadwal', 0], ['Terjadwal', 0], ['Sedang mengerjakan', 0], ['Selesai', 0]]);
  for (const user of data.participants) {
    const attempts = data.attempts.filter(a => a.userId === user.id);
    const status = attempts.some(a => a.status === 'active') ? 'Sedang mengerjakan' : attempts.some(a => a.result) ? 'Selesai' : data.packages.some(p => p.publication === 'published' && p.participantIds.includes(user.id)) ? 'Terjadwal' : data.packages.some(p => evaluateEligibility(user, p.assignmentRule).eligible) ? 'Layak / menunggu jadwal' : 'Terdaftar / belum memenuhi syarat';
    groups.set(status, groups.get(status)! + 1);
  }
  const upcoming = data.packages.filter(p => p.publication === 'published' && !p.cancelledAt && p.startsAt > data.updatedAt).sort((a, b) => a.startsAt - b.startsAt);
  const date = (v: number) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(v), time = (v: number) => new Intl.DateTimeFormat('id-ID', { timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(v);
  return <div className="space-y-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Total peserta" value={data.participants.length} /><Metric label="Total asesmen" value={data.packages.filter(p => !p.cancelledAt).length} /><Metric label="Total ujian selesai" value={finished.length} /><Metric label="Total bank soal" value={data.questions.filter(q => q.status !== 'arsip').length} /></div>
    <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-xl border bg-card p-6"><h2 className="mb-5 font-bold">Statistik peserta</h2><div className="space-y-4">{[...groups].map(([status, count], i) => <div key={status}><div className="mb-2 flex justify-between text-sm"><span>{status}</span><strong>{count} peserta</strong></div><div className="h-2 rounded-full bg-muted"><div className={`h-2 rounded-full ${i === 3 ? 'bg-amber-500' : i === 4 ? 'bg-emerald-600' : 'bg-primary'}`} style={{ width: `${count / Math.max(1, data.participants.length) * 100}%` }} /></div></div>)}</div><p className="mt-5 text-xs text-muted-foreground">Setiap peserta dihitung sekali; sesi aktif diprioritaskan, lalu riwayat selesai dan penjadwalan.</p></section>
    <section className="rounded-xl border bg-card p-6"><h2 className="mb-5 font-bold">Statistik hasil asesmen</h2><div className="grid gap-3 sm:grid-cols-3"><Metric label="Rata-rata nilai" value={average} /><Metric label="Peserta lulus" value={finished.filter(a => a.result!.passed).length} /><Metric label="Tidak lulus" value={finished.filter(a => !a.result!.passed).length} /></div><p className="mt-5 text-xs text-muted-foreground">Berdasarkan hasil ujian yang selesai, termasuk data paket bertanda [DEMO].</p><div className="mt-5 flex h-5 overflow-hidden rounded-full bg-muted" aria-label="Proporsi kelulusan"><div className="bg-emerald-600" style={{ width: `${finished.filter(a => a.result!.passed).length / Math.max(1, finished.length) * 100}%` }} /><div className="flex-1 bg-amber-400" /></div></section></div>
    <section className="space-y-4"><h2 className="font-bold">Jadwal ujian mendatang</h2><DataTable heads={['Nama asesmen', 'Tanggal', 'Waktu (WIB)', 'Jumlah peserta']} rows={upcoming.slice(0, 8).map(p => [<div key={p.slug}><p className="font-semibold">{p.title}</p><p className="mt-1 text-xs text-muted-foreground">{p.assessmentType}</p></div>, date(p.startsAt), `${time(p.startsAt)} – ${time(p.endsAt)}`, <Pill key="c">{p.participantIds.length} peserta</Pill>])} /></section>
    <section className="space-y-4"><h2 className="font-bold">Aktivitas terbaru</h2><DataTable heads={['Waktu', 'Aktivitas administrasi']} rows={[...data.audit].sort((a, b) => b.at - a.at).slice(0, 10).map(a => [at(a.at), a.action])} /></section>
  </div>;
}
