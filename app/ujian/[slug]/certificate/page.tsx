import { redirect } from 'next/navigation';
import { CertificateView } from '@/components/certificate/certificate-view';
import { loadExam } from '@/lib/participant-pages';
import { participantResult } from '@/lib/repository';
export const metadata = { title: 'Sertifikat Demo — A-CAT Intelligence' };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { participant, exam } = await loadExam((await params).slug, 'participant-results'); const { result } = participantResult(participant.id, exam.slug); if (!result) redirect(`/ujian/${exam.slug}/result`); return <CertificateView exam={exam} participant={participant} result={result} />; }
