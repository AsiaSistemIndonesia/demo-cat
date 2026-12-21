'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PublicAttempt, PublicExam } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { SessionHeader } from './session-header';
import { QuestionNav } from './question-nav';
import { QuestionPanel } from './question-panel';
import { SubmitDialog } from './submit-dialog';

export function ExamSession({ exam, participantName }: { exam: PublicExam; participantName: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<PublicAttempt | null>(null), [index, setIndex] = useState(0), [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [now, setNow] = useState(Date.now()), [fullscreen, setFullscreen] = useState(false);
  const lease = useRef(''), offset = useRef(0), queue = useRef<Promise<unknown>>(Promise.resolve()), finishing = useRef(false), timeoutRetryAt = useRef(0);
  const [accessCode, setAccessCode] = useState('');
  const send = useCallback((action: Record<string, unknown>): Promise<PublicAttempt> => {
    const task = queue.current.catch(() => {}).then(async () => {
      const response = await fetch(`/api/demo/attempts/${exam.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...action, lease: lease.current }), keepalive: action.type === 'event' });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Gagal terhubung ke server');
      const next = body as PublicAttempt; offset.current = next.serverNow - Date.now(); setAttempt(next); setError(''); return next;
    }); queue.current = task; return task;
  }, [exam.slug]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement); update(); document.addEventListener('fullscreenchange', update); return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  useEffect(() => {
    if (!attempt || attempt.status !== 'active') return;
    const report = (kind: string) => { void send({ type: 'event', kind, eventId: crypto.randomUUID() }).catch(e => setError(e.message)); };
    const visibility = () => report(document.hidden ? 'hidden' : 'visible');
    const screen = () => { if (exam.fullscreen && !document.fullscreenElement) report('fullscreen_exit'); };
    const beforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    document.addEventListener('visibilitychange', visibility); document.addEventListener('fullscreenchange', screen); window.addEventListener('beforeunload', beforeUnload);
    const timer = setInterval(() => { void send({ type: 'heartbeat' }).catch(e => setError(`Koneksi terputus: ${e.message}. Jawaban yang belum tersimpan dapat dicoba kembali.`)); }, 15000);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visibility); document.removeEventListener('fullscreenchange', screen); window.removeEventListener('beforeunload', beforeUnload); };
  }, [attempt?.id, attempt?.status, exam.fullscreen, send]);
  useEffect(() => { if (attempt?.status === 'finished') { router.replace(`/ujian/${exam.slug}/result`); router.refresh(); } }, [attempt?.status, exam.slug, router]);
  const remaining = attempt ? Math.max(0, Math.ceil((attempt.deadline - now - offset.current) / 1000)) : exam.durationMinutes * 60;
  useEffect(() => {
    if (!attempt || attempt.status !== 'active' || remaining > 0 || finishing.current || Date.now() < timeoutRetryAt.current) return;
    finishing.current = true;
    void send({ type: 'submit' }).catch(e => { setError(`Finalisasi belum tersambung: ${e.message}. Sistem akan mencoba kembali.`); timeoutRetryAt.current = Date.now() + 10000; }).finally(() => { finishing.current = false; });
  }, [remaining, attempt, send, now]);
  async function enterFullscreen() { if (!document.fullscreenElement) { if (!document.documentElement.requestFullscreen) throw new Error('Browser tidak mendukung fullscreen. Gunakan browser desktop yang mendukung.'); await document.documentElement.requestFullscreen(); } }
  async function start() {
    setBusy(true); setError('');
    try {
      if (exam.fullscreen) await enterFullscreen();
      const key = `cat-lease:${exam.slug}`; let stored: string | null = null;
      try { stored = sessionStorage.getItem(key); } catch {}
      lease.current = stored || crypto.randomUUID(); try { sessionStorage.setItem(key, lease.current); } catch {}
      const resumed = await send({ type: 'start', accessCode }); if (resumed.adaptive && resumed.status === 'active') setIndex(resumed.questions.length - 1);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function save() {
    if (!attempt) return false; const question = attempt.questions[index], selected = draft ?? attempt.answers[question.key]; if (!selected) return true;
    const next = await send({ type: 'answer', questionKey: question.key, optionId: selected }); setDraft(null); if (next.adaptive && next.status === 'active') setIndex(next.questions.length - 1); return true;
  }
  async function saveAndMove(move: boolean) {
    setBusy(true); try { await save(); if (move && !attempt?.adaptive) setIndex(i => Math.min(i + 1, attempt!.questions.length - 1)); } catch (e) { setError(`Jawaban belum tersimpan: ${(e as Error).message}`); } finally { setBusy(false); }
  }
  async function submit() {
    if (finishing.current) return; finishing.current = true; setBusy(true);
    try { await save(); await send({ type: 'submit' }); setConfirm(false); }
    catch (e) { setError(`Ujian belum terkirim: ${(e as Error).message}. Silakan coba lagi.`); }
    finally { finishing.current = false; setBusy(false); }
  }
  if (!attempt) return <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-5 p-6"><p className="text-xs font-bold uppercase tracking-widest text-primary">A-CAT Intelligence / Sesi ujian</p><h1 className="text-2xl font-extrabold">{exam.title}</h1><p className="text-sm text-muted-foreground">Jawaban tersimpan saat tombol simpan ditekan. Durasi mengikuti waktu server dan tetap berjalan ketika halaman ditutup. Aktivitas meninggalkan halaman dicatat untuk ditinjau pengawas.</p>{exam.instructions && <p className="rounded-lg border p-4 text-sm">Instruksi: {exam.instructions}</p>}{exam.terms && <p className="text-sm text-muted-foreground">Ketentuan: {exam.terms}</p>}{exam.tokenRequired && <label className="space-y-2 text-sm">Token / kode akses<input className="block w-full rounded-lg border bg-card p-3" value={accessCode} onChange={e => setAccessCode(e.target.value)} autoComplete="off" /></label>}{exam.fullscreen && <p className="text-sm font-semibold">Paket ini mewajibkan fullscreen.</p>}{error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}<Button onClick={start} disabled={busy}>{busy ? 'Menyiapkan sesi…' : 'Mulai / Pulihkan Sesi Ujian'}</Button><Link className="text-center text-sm text-primary underline" href="/dashboard">Kembali ke daftar ujian</Link></main>;
  if (attempt.status === 'finished') return <p className="p-8" role="status">Ujian selesai. Membuka hasil…</p>;
  const q = attempt.questions[index], selected = draft ?? attempt.answers[q.key] ?? null, dirty = draft !== null && draft !== attempt.answers[q.key];
  const goTo = (i: number) => { if (attempt.adaptive && i !== attempt.questions.length - 1) return; if (i >= 0 && i < attempt.questions.length && !busy) { setDraft(null); setIndex(i); } };
  const blocked = busy || remaining === 0 || (exam.fullscreen && !fullscreen);
  const requestSubmit = () => { if (attempt.adaptive && Object.keys(attempt.answers).length + (draft && !attempt.answers[q.key] ? 1 : 0) < attempt.adaptive.minQuestions) { setError(`Kerjakan minimal ${attempt.adaptive.minQuestions} soal sebelum mengumpulkan ujian.`); return; } setConfirm(true); };
  return <div className="min-h-dvh"><SessionHeader title={exam.title} participantName={participantName} remainingSeconds={remaining} answered={Object.keys(attempt.answers).length} total={attempt.adaptive?.maxQuestions ?? attempt.questions.length} />
    {attempt.adaptive && <p className="mx-auto max-w-7xl rounded-lg bg-secondary p-4 text-sm text-primary">Mode adaptive 3PL · Minimum {attempt.adaptive.minQuestions}, maksimum {attempt.adaptive.maxQuestions} soal. Setelah disimpan, jawaban dikunci dan soal berikutnya dipilih otomatis.</p>}
    {!!attempt.warnings?.length && <div role="alert" className="mx-auto max-w-7xl rounded-lg bg-amber-50 p-4 text-sm text-amber-900"><strong>Peringatan Pengawas</strong>{attempt.warnings.slice(-3).map(w => <p key={w.id}>{w.message}</p>)}</div>}
    {error && <div role="alert" className="mx-auto mt-4 max-w-7xl rounded-lg bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}
    {exam.fullscreen && !fullscreen && <div className="mx-auto mt-4 flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-900"><p>Fullscreen diperlukan untuk melanjutkan. Timer tetap berjalan.</p><Button onClick={() => void enterFullscreen().catch(e => setError(e.message))}>Kembali ke fullscreen</Button></div>}
    <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:px-6 lg:grid-cols-[300px_1fr]"><QuestionNav adaptive={!!attempt.adaptive} questions={attempt.questions} currentIndex={index} answeredKeys={new Set(Object.keys(attempt.answers))} onSelect={goTo} onSubmit={requestSubmit} disabled={blocked} /><QuestionPanel allowNavigation={!attempt.adaptive} question={q} index={index} total={attempt.adaptive?.maxQuestions ?? attempt.questions.length} selected={selected} isSaved={!dirty && !!attempt.answers[q.key]} isDirty={dirty} justSaved={!dirty && !!attempt.answers[q.key]} isLast={!attempt.adaptive && index === attempt.questions.length - 1} disabled={blocked} onSelect={setDraft} onPrev={() => goTo(index - 1)} onSkip={() => goTo(index + 1)} onSave={() => void saveAndMove(false)} onSaveNext={() => void saveAndMove(true)} onSubmit={requestSubmit} /></main>
    <p className="mx-auto max-w-7xl px-6 pb-5 text-xs text-muted-foreground" role="status">{busy ? 'Menyimpan ke server…' : dirty ? 'Pilihan belum disimpan. Tekan Simpan sebelum berpindah soal.' : 'Jawaban tersimpan di server demo.'}</p>
    <SubmitDialog open={confirm} busy={busy} onOpenChange={value => { if (!busy) setConfirm(value); }} answered={Object.keys(attempt.answers).length + (dirty && !attempt.answers[q.key] ? 1 : 0)} total={attempt.questions.length} onConfirm={() => void submit()} />
  </div>;
}
