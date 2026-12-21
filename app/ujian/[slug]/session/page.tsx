import { ExamSession } from '@/components/exam-session/exam-session';
import { loadExam } from '@/lib/participant-pages';
export const metadata = { title: 'Sesi Ujian — A-CAT Intelligence' };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { participant, exam } = await loadExam((await params).slug); return <ExamSession exam={exam} participantName={participant.name} />; }
