import { NextResponse } from 'next/server';
import { requireApiMenu, requireApiUser } from '@/lib/session';
import { apiError, checkOrigin, readBody } from '@/lib/api';
import { adminData, currentStore, participantExams, publicAttempt, savePackage, saveQuestion, startAttempt, updateAttempt } from '@/lib/repository';
import { AppError, check, text } from '@/lib/validation';
import { changeStore } from '@/lib/json-store';
import { applyParticipantImport, previewParticipantImport } from '@/lib/participant-import';
import { saveBlueprint, saveExecution, executionAction, supervisorAction, publicationAction, importQuestionRows, deleteQuestion, saveClassification, sendSyncJob } from '@/lib/acat-service';
import { createWorkbook, readWorkbook, questionHeaders } from '@/lib/excel';
import { accessManagementData, auditTrailData, createSsoRole, saveRoleAccess } from '@/lib/access-management';
import { adminMenuIds, isAdminMenu, resourceMenus } from '@/lib/menu-access';
import { scopedAdminData } from '@/lib/access-data';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await params;
    if (path.join('/') === 'admin/question-template') {
      await requireApiMenu('bank-soal');
      const file = createWorkbook([questionHeaders, ['ACAT-IMP-001', 'Contoh pertanyaan minimal lima karakter?', 'Uji Kompetensi', 'TIU', 'Logika', 'Dasar', 'binary', 'sedang', 'draft', 'Jawaban benar', 'Jawaban lain', 'Opsi C', 'Opsi D', 'Opsi E', 'A', '', 'Pembahasan contoh', '', '1.2', '0', '0.2']]);
      return new NextResponse(new Uint8Array(file), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template-soal-acat.xlsx"' } });
    }
    if (path.join('/') === 'admin/access-management') { const user = await requireApiMenu('user-management'); return NextResponse.json(accessManagementData(user.id), { headers: { 'Cache-Control': 'no-store' } }); }
    if (path.join('/') === 'admin/audit-trail') { const user = await requireApiMenu('user-management'); const query = new URL(request.url).searchParams; return NextResponse.json(auditTrailData(user.id, { page: Number(query.get('page')) || 1, actor: query.get('actor') ?? '', search: query.get('search') ?? '' }), { headers: { 'Cache-Control': 'no-store' } }); }
    if (path.join('/') === 'admin/data') {
      const user = await requireApiUser(), requested = new URL(request.url).searchParams.get('menu');
      if (requested) { check(isAdminMenu(requested), 'Menu tidak valid'); await requireApiMenu(requested); return NextResponse.json(scopedAdminData(requested, user), { headers: { 'Cache-Control': 'no-store' } }); }
      if (adminMenuIds.every(menu => user.allowedMenus?.includes(menu))) return NextResponse.json(adminData(), { headers: { 'Cache-Control': 'no-store' } });
      const firstMenu = adminMenuIds.find(menu => user.allowedMenus?.includes(menu));
      if (!firstMenu) throw new AppError('Anda tidak memiliki akses menu administrasi', 403);
      return NextResponse.json(scopedAdminData(firstMenu, user), { headers: { 'Cache-Control': 'no-store' } });
    }
    const user = await requireApiMenu('participant-exams');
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
      const requiredMenu = resourceMenus[path[1]];
      if (!requiredMenu || path.length !== 2) throw new AppError('Tidak ditemukan', 404);
      const user = await requireApiMenu(requiredMenu);
      if (path[1] === 'role-access') return NextResponse.json(saveRoleAccess(body, user.id));
      if (path[1] === 'role-create') return NextResponse.json(createSsoRole(body, user.id));
      if (path[1] === 'monitoring-start') {
        const slug = text(body.slug, 'Ujian');
        changeStore(s => { const exam = s.packages.find(p => p.slug === slug); check(exam && exam.publication === 'published' && !exam.cancelledAt && exam.endsAt > Date.now(), 'Sesi tidak tersedia untuk monitoring aktif'); s.audit.push({ id: crypto.randomUUID(), userId: user.id, action: `Mulai monitoring: ${exam.title}`, at: Date.now() }); });
        return NextResponse.json({ success: true });
      }
      if (path[1] === 'blueprints') return NextResponse.json(saveBlueprint(body.data, user.id, body.create === true));
      if (path[1] === 'executions') return NextResponse.json(saveExecution(body.data, user.id, body.create === true));
      if (path[1] === 'execution-action') return NextResponse.json(executionAction(body, user.id));
      if (path[1] === 'supervisor-action') return NextResponse.json(supervisorAction(body, user.id));
      if (path[1] === 'publication-action') return NextResponse.json(publicationAction(body, user.id));
      if (path[1] === 'classifications') return NextResponse.json(saveClassification(body, user.id));
      if (path[1] === 'question-delete') return NextResponse.json(deleteQuestion(text(body.id, 'Kode soal'), user.id));
      if (path[1] === 'question-import') { check(typeof body.file === 'string' && body.file.length <= 2100000 && typeof body.apply === 'boolean', 'File impor tidak valid'); return NextResponse.json(importQuestionRows(readWorkbook(Buffer.from(body.file, 'base64')), body.apply, user.id)); }
      if (path[1] === 'sync-send') return NextResponse.json(await sendSyncJob(text(body.id, 'Antrean'), user.id));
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
      const user = await requireApiMenu('participant-exams'); const lease = text(body.lease, 'Identitas sesi', 36, 36); check(/^[0-9a-f-]{36}$/i.test(lease), 'Identitas sesi tidak valid');
      const action = { type: text(body.type, 'Aksi', 1, 20), questionKey: body.questionKey == null ? undefined : text(body.questionKey, 'Soal', 1, 100), optionId: body.optionId == null ? undefined : text(body.optionId, 'Opsi', 1, 50), kind: body.kind == null ? undefined : text(body.kind, 'Event', 1, 50), eventId: body.eventId == null ? undefined : text(body.eventId, 'ID event', 1, 100) };
      const a = action.type === 'start' ? startAttempt(user, path[1], lease, body.accessCode == null ? undefined : text(body.accessCode, 'Kode akses', 0, 100)) : updateAttempt(user.id, path[1], lease, action); return NextResponse.json(publicAttempt(a));
    }
    throw new AppError('Tidak ditemukan', 404);
  } catch (error) { return apiError(error); }
}
