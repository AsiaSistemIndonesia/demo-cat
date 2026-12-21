import { NextResponse } from 'next/server';
import { readStore } from '@/lib/json-store';
import { createToken } from '@/lib/auth-token';
import { verifyPassword } from '@/lib/password';
import { publicUser } from '@/lib/types';
import { SESSION_COOKIE } from '@/lib/session';
import { apiError, checkOrigin, readBody } from '@/lib/api';
import { AppError, text } from '@/lib/validation';
import { landingPath, menusForRole } from '@/lib/menu-access';
export async function POST(request: Request) {
  try {
    checkOrigin(request); const input = await readBody(request);
    const email = text(input.email, 'Email', 3, 254).toLowerCase(), password = text(input.password, 'Kata sandi', 1, 200);
    const store = readStore(); const user = store.users.find(u => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) throw new AppError('Email atau kata sandi salah', 401);
    const allowedMenus = menusForRole(store, user.role);
    const response = NextResponse.json({ success: true, user: { ...publicUser(user), allowedMenus }, redirectTo: landingPath(allowedMenus) });
    response.cookies.set(SESSION_COOKIE, createToken(user.id), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 43200 }); return response;
  } catch (error) { return apiError(error); }
}
