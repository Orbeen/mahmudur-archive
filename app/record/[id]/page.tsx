import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q, PUBLIC_WHERE, type RecordRow } from '@/lib/db';
import { RecordDetails } from '@/components/RecordDetails';

export const dynamic = 'force-dynamic';

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [r] = await q<RecordRow>(`SELECT * FROM records WHERE id = $1 AND ${PUBLIC_WHERE}`, [id]);
  if (!r) notFound();
  return (
    <>
      <p><Link href="/">← Back to search</Link></p>
      <RecordDetails record={r} />
    </>
  );
}
