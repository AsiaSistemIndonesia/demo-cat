import { notFound } from 'next/navigation';
import { getParticipant } from './session';
import { participantExam } from './repository';
import { AppError } from './validation';
export async function loadExam(slug: string) {
  const participant = await getParticipant();
  try { return { participant, exam: participantExam(participant.id, slug) }; }
  catch (e) { if (e instanceof AppError && e.status === 404) notFound(); throw e; }
}
