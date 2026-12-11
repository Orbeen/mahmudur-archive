'use client';
import { useState } from 'react';

export function CiteBox({ apa, chicago, permalink }: { apa: string; chicago: string; permalink: string }) {
  const [copied, setCopied] = useState('');
  const copy = (k: string, v: string) => navigator.clipboard.writeText(v).then(() => setCopied(k));
  return (
    <section className="cite">
      <h2>উদ্ধৃত করুন · Cite</h2>
      {([['APA 7', apa], ['Chicago', chicago], ['Permalink', permalink]] as const).map(([k, v]) => (
        <div key={k} className="cite-row">
          <b>{k}</b>
          <code>{v}</code>
          <button type="button" className="secondary" onClick={() => copy(k, v)}>{copied === k ? 'Copied' : 'Copy'}</button>
        </div>
      ))}
    </section>
  );
}
