import Link from 'next/link';
import { AppShell } from '@/components/app-shell';
import { ResultView } from '@/components/result/result-view';
import { loadExam } from '@/lib/participant-pages';
import { participantResult } from '@/lib/repository';
export const metadata = { title: 'Hasil Ujian — A-CAT Intelligence' };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { participant, exam } = await loadExam((await params).slug, 'participant-results'); const { result } = participantResult(participant.id, exam.slug); return <AppShell user={participant}>{result ? <ResultView exam={exam} result={result} participantName={participant.name} /> : <main className="mx-auto max-w-4xl space-y-4 p-8"><h1 className="text-2xl font-bold">Hasil belum tersedia</h1><p className="text-sm text-muted-foreground">Ujian belum diselesaikan atau hasil belum dipublikasikan oleh panitia.</p><Link href="/dashboard" className="text-primary underline">Kembali ke daftar ujian</Link></main>}</AppShell>; }
