import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { findSimilar, findFileDup } from '@/lib/dup';

// Live duplicate check for the Add record form (team only).
export async function POST(req: Request) {
  if (!(await getUser())) return NextResponse.json({ error: 'Login required' }, { status: 401 });
  const b = (await req.json()) as { text?: string; urls?: string[]; excludeId?: number; hashes?: string[] };
  if (b.hashes) return NextResponse.json({ files: await findFileDup(b.hashes.filter((h) => /^[0-9a-f]{64}$/.test(h))) });
  return NextResponse.json({ records: await findSimilar(String(b.text ?? ''), (b.urls ?? []).map(String), Number(b.excludeId) || 0) });
}
