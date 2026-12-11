import { get } from '@vercel/blob';
import { pool } from '@/lib/db';
import { getUser } from '@/lib/auth';

// Streams a private attachment to logged-in team members only.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getUser())) return new Response('Login required', { status: 401 });
  const { rows } = await pool.query('SELECT blob_url, filename FROM attachments WHERE id = $1', [Number((await params).id)]);
  if (!rows[0]) return new Response('Not found', { status: 404 });
  const file = await get(rows[0].blob_url, { access: 'private' });
  if (!file || file.statusCode !== 200) return new Response('Not found', { status: 404 });
  return new Response(file.stream, {
    headers: {
      'Content-Type': file.blob.contentType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(rows[0].filename)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
