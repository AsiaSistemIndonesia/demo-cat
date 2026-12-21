import { AppShell } from '@/components/app-shell';
import { ExamInfoView } from '@/components/exam-info/exam-info-view';
import { loadExam } from '@/lib/participant-pages';
export const metadata = { title: 'Informasi Ujian — A-CAT Intelligence' };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { participant, exam } = await loadExam((await params).slug); return <AppShell user={participant}><ExamInfoView exam={exam} /></AppShell>; }
