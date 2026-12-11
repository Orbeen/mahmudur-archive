import { NextRequest, NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { ownerEmail, startSession } from '@/lib/auth';

const back = (req: NextRequest, q: string) => NextResponse.redirect(new URL(`/admin/login?${q}`, req.url));

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  if (!code || !state || state !== req.cookies.get('oauth_state')?.value) return back(req, 'error=state');

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: `${req.nextUrl.origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return back(req, 'error=google');
  const { access_token } = await tokenRes.json();
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!infoRes.ok) return back(req, 'error=google');
  const info = await infoRes.json();
  if (!info.email || !info.email_verified) return back(req, 'error=google');
  const email = String(info.email).toLowerCase();

  let status = 'approved';
  if (email !== ownerEmail()) {
    await pool.query('INSERT INTO team_members (email, name) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING', [email, info.name ?? null]);
    const { rows } = await pool.query('SELECT status FROM team_members WHERE email = $1', [email]);
    status = rows[0].status;
  }
  if (status !== 'approved') {
    const res = back(req, status === 'removed' ? 'error=removed' : 'pending=1');
    res.cookies.delete('oauth_state');
    return res;
  }
  await startSession(email);
  const res = NextResponse.redirect(new URL('/admin', req.url));
  res.cookies.delete('oauth_state');
  return res;
}
