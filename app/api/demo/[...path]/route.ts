import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/session';
import { apiError, checkOrigin, readBody } from '@/lib/api';
import { adminData, currentStore, participantExams, publicAttempt, savePackage, saveQuestion, startAttempt, updateAttempt } from '@/lib/repository';
import { AppError, check, text } from '@/lib/validation';
import { changeStore } from '@/lib/json-store';
import { applyParticipantImport, previewParticipantImport } from '@/lib/participant-import';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await params;
    if (path.join('/') === 'admin/data') { await requireApiUser('admin'); return NextResponse.json(adminData(), { headers: { 'Cache-Control': 'no-store' } }); }
    const user = await requireApiUser('peserta');
    if (path.join('/') === 'exams') return NextResponse.json(participantExams(user.id));
    if (path[0] === 'attempts' && path.length === 2) {
      const s = currentStore(); const attempt = s.attempts.find(a => a.userId === user.id && a.slug === path[1]);
      if (!attempt || !s.packages.some(p => p.slug === path[1] && p.participantIds.includes(user.id))) throw new AppError('Sesi tidak ditemukan', 404);
      return NextResponse.json(publicAttempt(attempt), { headers: { 'Cache-Control': 'no-store' } });
    }
    throw new AppError('Tidak ditemukan', 404);
  } catch (error) { return apiError(error); }
}
export async function POST(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    checkOrigin(request); const { path } = await params; const body = await readBody(request);
    if (path[0] === 'admin') {
      const user = await requireApiUser('admin');
      if (path[1] === 'questions') return NextResponse.json(saveQuestion(body.data, user.id, body.create === true));
      if (path[1] === 'packages') return NextResponse.json(savePackage(body.data, user.id, body.create === true));
      if (path[1] === 'participant-import') {
        check(typeof body.apply === 'boolean', 'Mode impor tidak valid');
        if (!body.apply) return NextResponse.json(previewParticipantImport(currentStore(), body.rows));
        const summary = changeStore(s => {
          const result = applyParticipantImport(s, body.rows);
          s.audit.push({ id: crypto.randomUUID(), userId: user.id, action: `Sinkronisasi ${result.count} peserta; penugasan paket dihitung otomatis`, at: Date.now() });
          return result;
        });
        return NextResponse.json(summary);
      }
      if (path[1] === 'reviews') {
        const attemptId = text(body.attemptId, 'Sesi', 1, 100), note = text(body.note, 'Catatan', 0, 5000); check(typeof body.reviewed === 'boolean', 'Status tinjauan tidak valid');
        changeStore(s => { check(s.attempts.some(a => a.id === attemptId), 'Sesi tidak ditemukan'); const review = { attemptId, note, reviewed: body.reviewed as boolean, adminId: user.id, updatedAt: Date.now() }; s.reviews = [...s.reviews.filter(r => r.attemptId !== attemptId), review]; s.audit.push({ id: crypto.randomUUID(), userId: user.id, action: `Tinjauan sesi ${attemptId}`, at: Date.now() }); });
        return NextResponse.json({ success: true });
      }
    } else if (path[0] === 'attempts' && path.length === 2) {
      const user = await requireApiUser('peserta'); const lease = text(body.lease, 'Identitas sesi', 36, 36); check(/^[0-9a-f-]{36}$/i.test(lease), 'Identitas sesi tidak valid');
      const action = { type: text(body.type, 'Aksi', 1, 20), questionKey: body.questionKey == null ? undefined : text(body.questionKey, 'Soal', 1, 100), optionId: body.optionId == null ? undefined : text(body.optionId, 'Opsi', 1, 50), kind: body.kind == null ? undefined : text(body.kind, 'Event', 1, 50), eventId: body.eventId == null ? undefined : text(body.eventId, 'ID event', 1, 100) };
      const a = action.type === 'start' ? startAttempt(user, path[1], lease) : updateAttempt(user.id, path[1], lease, action); return NextResponse.json(publicAttempt(a));
    }
    throw new AppError('Tidak ditemukan', 404);
  } catch (error) { return apiError(error); }
}
