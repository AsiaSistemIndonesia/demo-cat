import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';
import { changeStore } from '@/lib/json-store';
import { readToken } from '@/lib/auth-token';
import { apiError, checkOrigin } from '@/lib/api';
export async function POST(request: Request) {
  try {
    checkOrigin(request); const token = (await cookies()).get(SESSION_COOKIE)?.value; const session = token ? readToken(token) : null;
    if (session) changeStore(s => { s.revokedSessions.push(session.id); s.revokedSessions = s.revokedSessions.slice(-1000); });
    const response = NextResponse.json({ success: true }); response.cookies.delete(SESSION_COOKIE); return response;
  } catch (error) { return apiError(error); }
}
