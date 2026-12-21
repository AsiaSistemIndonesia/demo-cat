import { NextResponse } from 'next/server';
import { AppError, check, record } from './validation';
export function checkOrigin(request: Request) { const origin = request.headers.get('origin'); if (!origin || origin !== new URL(request.url).origin) throw new AppError('Origin permintaan tidak valid', 403); }
export async function readBody(request: Request) {
  check(request.headers.get('content-type')?.includes('application/json'), 'Gunakan application/json');
  const raw = await request.text(); check(raw.length <= 2000000, 'Data terlalu besar');
  try { return record(JSON.parse(raw)); } catch (e) { if (e instanceof AppError) throw e; throw new AppError('JSON tidak valid'); }
}
export function apiError(error: unknown) {
  if (error instanceof AppError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  console.error(error); return NextResponse.json({ success: false, error: 'Terjadi kesalahan server' }, { status: 500 });
}
