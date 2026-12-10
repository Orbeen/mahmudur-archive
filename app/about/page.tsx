import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function About() {
  const [p] = await q<{ name_en: string; name_bn: string; bio: string | null; bio_source_url: string | null }>(
    'SELECT * FROM person_profile ORDER BY id LIMIT 1');
  return (
    <article>
      <h1>{p?.name_bn} · {p?.name_en}</h1>
      {p?.bio ? (
        <>
          <p style={{ whiteSpace: 'pre-wrap' }}>{p.bio}</p>
          {p.bio_source_url && <p className="meta">Source: <a href={p.bio_source_url}>{p.bio_source_url}</a></p>}
        </>
      ) : <p>A sourced biography will be added after verification.</p>}
      <h2>About this archive</h2>
      <p>This archive documents publicly available materials authored, delivered, published by, or directly featuring Dr. Mahmudur Rahman, Editor of The Daily Amar Desh, from 2007 to the present.</p>
      <p>Every record links to an original or authoritative source. Titles and quotations are kept exactly as published. Records that cannot be verified are not shown in the public archive.</p>
      <p>Labels: <b>Verified</b> (confirmed through an original or authoritative source), <b>Partially Verified</b> (some details confirmed, others not available).</p>
    </article>
  );
}
