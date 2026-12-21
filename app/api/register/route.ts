import { NextResponse } from 'next/server';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '@/lib/password';
import { changeStore } from '@/lib/json-store';
import { apiError, checkOrigin, readBody } from '@/lib/api';
import { check, text } from '@/lib/validation';
export async function POST(request: Request) {
  try {
    checkOrigin(request); const input = await readBody(request);
    const name = text(input.name, 'Nama', 3, 150), nip = text(input.nip, 'NIP', 18, 18); check(/^\d{18}$/.test(nip), 'NIP harus 18 digit');
    const password = randomBytes(12).toString('base64url'), email = `${nip}@cat.go.id`;
    const optional = (key: string) => input[key] == null ? '' : text(input[key], key, 0, 200);
    changeStore(s => {
      check(!s.users.some(u => u.email === email), 'NIP sudah terdaftar');
      s.users.push({ id: `PST-${randomUUID()}`, name, nip, username: nip, email, role: 'peserta', passwordHash: hashPassword(password), institution: optional('institution') || '-', tempatLahir: optional('tempatLahir'), tglLahir: optional('tglLahir'), tmt: optional('tmt'), noHp: optional('noHp') });
      s.audit.push({ id: randomUUID(), userId: 'registration', action: `Penambahan peserta: ${name}`, at: Date.now() });
    });
    return NextResponse.json({ success: true, message: `Pendaftaran berhasil! Simpan kredensial ini — Email: ${email}, Kata sandi: ${password}` });
  } catch (error) { return apiError(error); }
}
