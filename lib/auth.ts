import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { pool } from './db';

const COOKIE = 'admin_session';
export type Role = 'admin' | 'editor' | 'member';
export type User = { email: string; role: Role; isOwner: boolean };
const RANK: Record<Role, number> = { member: 1, editor: 2, admin: 3 };
export const can = (u: User, need: Role) => RANK[u.role] >= RANK[need];
// Members may edit only their own records while still pending; editors and admins edit anything.
export const canEditRecord = (u: User, rec: { added_by: string; review_status: string }) =>
  can(u, 'editor') || (rec.added_by === u.email && rec.review_status === 'pending');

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
  if (who === 'owner') return { email: ownerEmail() || 'owner', role: 'admin', isOwner: true };
  if (ownerEmail() && who === ownerEmail()) return { email: who, role: 'admin', isOwner: true };
  const { rows } = await pool.query("SELECT role FROM team_members WHERE email = $1 AND status = 'approved'", [who]);
  return rows.length ? { email: who, role: rows[0].role as Role, isOwner: false } : null;
}

// Any approved team member (or the owner).
export async function requireUser(need: Role = 'member'): Promise<User> {
  const u = await getUser();
  if (!u) redirect('/admin/login');
  if (!can(u, need)) redirect('/admin');
  return u;
}
