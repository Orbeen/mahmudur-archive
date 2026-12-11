import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { pool } from './db';

const COOKIE = 'admin_session';
export type User = { email: string; isOwner: boolean };

function sign(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not set');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function safeEqual(a: string, b: string) {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export const ownerEmail = () => (process.env.OWNER_EMAIL ?? '').trim().toLowerCase();

export function checkPassword(input: string) {
  const expected = process.env.ADMIN_PASSWORD ?? '';
  return expected.length > 0 && safeEqual(sign(input), sign(expected));
}

// who = 'owner' (password login) or a Google email.
export async function startSession(who: string) {
  const expires = Date.now() + 7 * 24 * 3600 * 1000;
  const payload = `${expires}.${Buffer.from(who).toString('base64url')}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/', expires: new Date(expires),
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

// Re-checks the database on every request, so removing a member takes effect at once.
export async function getUser(): Promise<User | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  const [exp, who64, sig] = v?.split('.') ?? [];
  if (!exp || !who64 || !sig || Number(exp) < Date.now() || !safeEqual(sig, sign(`${exp}.${who64}`))) return null;
  const who = Buffer.from(who64, 'base64url').toString();
  if (who === 'owner') return { email: ownerEmail() || 'owner', isOwner: true };
  if (ownerEmail() && who === ownerEmail()) return { email: who, isOwner: true };
  const { rowCount } = await pool.query("SELECT 1 FROM team_members WHERE email = $1 AND status = 'approved'", [who]);
  return rowCount ? { email: who, isOwner: false } : null;
}

export async function requireAdmin(): Promise<User> {
  const u = await getUser();
  if (!u) redirect('/admin/login');
  return u;
}

export async function requireOwner(): Promise<User> {
  const u = await requireAdmin();
  if (!u.isOwner) redirect('/admin');
  return u;
}
