import { q, type RecordRow, type Topic } from '@/lib/db';

// Form values for one record (used by the edit page and the Approve popup).
export async function loadRecordInit(id: number) {
  const [r] = await q<RecordRow>('SELECT * FROM records WHERE id = $1', [id]);
  if (!r) return null;
  const [sources, topics] = await Promise.all([
    q<{ url: string; source_kind: string; evidence: string | null }>('SELECT * FROM sources WHERE record_id = $1 ORDER BY id', [id]),
    q<{ name: string }>('SELECT t.name FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = $1', [id]),
  ]);
  return {
    record: r,
    init: {
      ...r,
      published_date: r.published_date ? new Date(r.published_date).toISOString().slice(0, 10) : '',
      sources: sources.map((s) => [s.url, s.source_kind, s.evidence].filter(Boolean).join(' | ')).join('\n'),
      topics: topics.map((t) => t.name).join('\n'),
    } as unknown as Record<string, string>,
  };
}

export const allTopics = () => q<Topic>('SELECT * FROM topics ORDER BY kind, sort, name');
