import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { getParticipant } from '@/lib/session';
import { currentStore } from '@/lib/repository';
export const metadata = { title: 'Hasil Ujian Saya — A-CAT Intelligence' };
export default async function Page() {
  const user = await getParticipant('participant-results'), data = currentStore(), attempts = data.attempts.filter(a => a.userId === user.id && a.status === 'finished');
  return <AppShell user={user}><main className="mx-auto max-w-5xl space-y-6 px-4 py-10 md:px-6"><div><h1 className="text-2xl font-extrabold">Hasil Ujian Saya</h1><p className="mt-2 text-sm text-muted-foreground">Riwayat ujian dan hasil yang telah dipublikasikan panitia.</p></div>{attempts.map(a => { const published = data.packages.find(p => p.slug === a.slug)?.resultsPublished; return <article key={a.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-6"><div><h2 className="font-bold">{a.exam.title}</h2><p className="mt-2 text-sm text-muted-foreground">{published ? `Nilai ${a.result?.score} / ${a.result?.maxScore} · ${a.result?.passed ? 'Lulus' : 'Tidak lulus'}` : 'Hasil belum dipublikasikan'}</p></div><Link className="text-sm font-semibold text-primary underline" href={`/ujian/${a.slug}/result`}>Lihat detail</Link></article>; })}{!attempts.length && <p className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">Anda belum menyelesaikan ujian.</p>}</main></AppShell>;
}
