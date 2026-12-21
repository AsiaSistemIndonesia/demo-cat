import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
const secret = () => process.env.SESSION_SECRET || 'cat-demo-only-change-with-SESSION_SECRET';
export function createToken(userId: string) {
  const body = Buffer.from(JSON.stringify({ userId, expiresAt: Date.now() + 12 * 3600000, id: randomUUID() })).toString('base64url');
  return `${body}.${createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
export function readToken(token: string) {
  try {
    const [body, signature] = token.split('.'); if (!body || !signature) return null;
    const expected = createHmac('sha256', secret()).update(body).digest(), actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString()) as { userId: string; expiresAt: number; id: string };
    return parsed.expiresAt > Date.now() && typeof parsed.userId === 'string' ? parsed : null;
  } catch { return null; }
}
