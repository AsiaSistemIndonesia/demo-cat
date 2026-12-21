import { AppShell } from '@/components/app-shell';
import { ExamList } from '@/components/dashboard/exam-list';
import { participantExams } from '@/lib/repository';
import { getParticipant } from '@/lib/session';
export const metadata = { title: 'Daftar Ujian — A-CAT Intelligence' };
export default async function Page() { const user = await getParticipant(); return <AppShell user={user}><main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10 md:px-6"><div><h1 className="text-2xl font-extrabold md:text-3xl">Daftar Ujian</h1><p className="mt-2 text-sm text-muted-foreground">Pilih paket ujian yang ditugaskan kepada Anda.</p></div><ExamList exams={participantExams(user.id)} /></main></AppShell>; }
