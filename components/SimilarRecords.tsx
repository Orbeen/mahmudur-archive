'use client';
import { useEffect, useRef, useState } from 'react';

type Rec = { id: number; title_original: string; url_original: string | null; published_date: string | null; review_status: string; same_link: boolean };

// Shows existing records that match what is being typed, so the same item is not added twice.
export function useSimilar(excludeId = 0) {
  const [recs, setRecs] = useState<Rec[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef('');
  function onFormInput(form: HTMLFormElement) {
    const fd = new FormData(form);
    const text = ['title_original', 'title_en', 'topics'].map((k) => String(fd.get(k) ?? '')).join(' ').trim();
    const urls = [String(fd.get('url_original') ?? ''), ...String(fd.get('sources') ?? '').split('\n').filter((l) => /^\s*$|\|\s*original\b/.test(l) || !l.includes('|')).map((l) => l.split('|')[0])]
      .map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u));
    const key = JSON.stringify([text, urls]);
    if (key === last.current) return;
    last.current = key;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (!text && !urls.length) return setRecs([]);
      const res = await fetch('/api/similar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, urls, excludeId }) });
      if (res.ok) setRecs((await res.json()).records);
    }, 400);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return { recs, onFormInput };
}

export function SimilarList({ recs }: { recs: Rec[] }) {
  if (!recs.length) return null;
  const sameLink = recs.some((r) => r.same_link);
  return (
    <div style={{ border: `1px solid ${sameLink ? '#a3261b' : '#c9a227'}`, padding: 10, borderRadius: 6 }}>
      <b>{sameLink ? 'This link is already in the archive:' : 'Similar records already in the archive. Check before adding:'}</b>
      <ul style={{ margin: '6px 0 0' }}>
        {recs.map((r) => (
          <li key={r.id}>
            <a href={`/admin/record/${r.id}`} target="_blank">#{r.id} {r.title_original}</a>{' '}
            <span className="meta">({[r.published_date && String(r.published_date).slice(0, 10), r.review_status, r.same_link && 'same link'].filter(Boolean).join(' · ')})</span>
          </li>
        ))}
      </ul>
      <p className="meta" style={{ margin: '6px 0 0' }}>Same item? Open it and use "Upload new version" instead of adding a new record.</p>
    </div>
  );
}
