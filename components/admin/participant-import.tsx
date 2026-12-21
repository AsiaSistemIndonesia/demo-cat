'use client';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { parseParticipantFile, type ImportPreview } from '@/lib/participant-import';
import { Modal, mutate } from './shared';

export function ParticipantImport({ close, saved }: { close: () => void; saved: () => Promise<void> }) {
  const [rows, setRows] = useState<unknown[] | null>(null), [preview, setPreview] = useState<ImportPreview | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [filename, setFilename] = useState('');
  const selection = useRef(0);
  async function select(file?: File) {
    const id = ++selection.current; setRows(null); setPreview(null); setError(''); setFilename(file?.name ?? '');
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 2000000) throw new Error('Ukuran file maksimal 2 MB');
      const format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : file.name.toLowerCase().endsWith('.json') ? 'json' : null;
      if (!format) throw new Error('Gunakan file .csv atau .json');
      const input = parseParticipantFile(await file.text(), format);
      const result = await mutate('participant-import', { rows: input, apply: false });
      if (id === selection.current) { setRows(input); setPreview(result); }
    } catch (e) { if (id === selection.current) setError((e as Error).message); }
    finally { if (id === selection.current) setBusy(false); }
  }
  async function apply() {
    setBusy(true); setError('');
    try { await mutate('participant-import', { rows, apply: true }); await saved(); close(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function template() {
    const blob = new Blob(['nip,creditPoints,ukomInvitations\r\n199001012020011000,120,UKOM-DEMO-2026\r\n199001012020011001,160,UKOM-DEMO-2026;UKOM-DEMO-MUDA\r\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'contoh-sinkronisasi-peserta.csv'; a.click(); URL.revokeObjectURL(url);
  }
  return <Modal title="Sinkronisasi Angka Kredit & Undangan" close={close}><div className="space-y-5">
    <p className="text-sm text-muted-foreground">Impor data sumber sekaligus berdasarkan NIP. Setelah diterapkan, kelayakan dan penerima setiap paket dihitung ulang otomatis. Tidak perlu memilih peserta satu per satu.</p>
    <div className="rounded-xl bg-muted p-4 text-xs leading-relaxed"><p className="font-semibold">Kolom CSV / properti JSON</p><p className="mt-2"><code>nip</code>: teks 18 digit, akun harus sudah terdaftar.</p><p><code>creditPoints</code>: angka kredit, misalnya 120 atau 125.5.</p><p><code>ukomInvitations</code>: kode undangan dipisahkan titik koma pada CSV, atau array pada JSON.</p><p className="mt-2">Kolom/properti yang tidak disertakan tetap dipertahankan. Daftar undangan yang disertakan mengganti daftar sebelumnya; daftar kosong mencabut seluruh undangan pada baris itu. Angka kredit tidak menghasilkan undangan secara otomatis.</p><p className="mt-2">NIP duplikat, akun tidak ditemukan, atau data tidak valid akan membatalkan seluruh impor. Maksimal 10.000 baris dan 2 MB per file.</p></div>
    <Button variant="outline" onClick={template}>Unduh contoh CSV</Button>
    <label className="block space-y-2 text-sm font-medium"><span>File CSV atau JSON</span><input type="file" accept=".csv,.json" disabled={busy} onChange={e => void select(e.target.files?.[0])} className="block w-full rounded-lg border p-3 text-sm" /></label>
    {busy && <p role="status" className="text-sm text-muted-foreground">Memproses data…</p>}
    {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
    {preview && <section className="space-y-3"><p className="text-sm font-bold">Pratinjau {filename}: {preview.count} peserta diperbarui</p><div className="overflow-x-auto rounded-lg border"><table className="w-full text-left text-sm"><thead className="bg-muted text-xs"><tr><th className="p-3">Paket</th><th className="p-3">Penerima sebelum → sesudah</th><th className="p-3">Perubahan</th></tr></thead><tbody className="divide-y">{preview.packages.map(p => <tr key={p.slug}><td className="p-3">{p.title}</td><td className="p-3">{p.before} → {p.after}<p className="text-xs text-muted-foreground">{p.eligible} memenuhi syarat · {p.retained} sesi dipertahankan</p></td><td className="p-3">+{p.added} / −{p.removed}</td></tr>)}</tbody></table></div><p className="text-xs text-muted-foreground">Belum ada perubahan disimpan. Sistem akan memvalidasi ulang data saat diterapkan.</p></section>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={close}>Batal</Button><Button disabled={busy || !preview || !rows} onClick={() => void apply()}>Terapkan & Hitung Otomatis</Button></div>
  </div></Modal>;
}
