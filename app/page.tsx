import Link from 'next/link';
import { q, PUBLIC_WHERE, TIMELINE_PUBLIC, type RecordRow, type Topic } from '@/lib/db';
import { buildWhere, type Filters } from '@/lib/search';
import { TYPE_LABELS, LANG_LABELS, VERIFICATION_LABELS, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 30;

export default async function Home({ searchParams }: { searchParams: Promise<Filters & { page?: string }> }) {
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) return <Portal />;
  const page = Math.max(1, Number(sp.page) || 1);
  const { sql, params, rank } = buildWhere(sp);

  const [rows, [{ total }], counts, years, outlets, topics] = await Promise.all([
    q<RecordRow>(`SELECT * FROM records WHERE ${sql}
      ORDER BY ${rank ? rank + ' DESC, ' : ''}published_date DESC NULLS LAST, id DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, params),
    q<{ total: number }>(`SELECT count(*)::int AS total FROM records WHERE ${sql}`, params),
    q<{ record_type: string; n: number }>(`SELECT record_type, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} GROUP BY 1 ORDER BY 2 DESC`),
    q<{ y: number }>(`SELECT DISTINCT EXTRACT(YEAR FROM published_date)::int y FROM records WHERE ${PUBLIC_WHERE} AND published_date IS NOT NULL ORDER BY 1 DESC`),
    q<{ outlet: string }>(`SELECT DISTINCT outlet FROM records WHERE ${PUBLIC_WHERE} AND outlet IS NOT NULL ORDER BY 1`),
    q<Topic>('SELECT * FROM topics ORDER BY kind, sort, name'),
  ]);

  const qs = (extra: Record<string, string | number>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...extra })) if (v) u.set(k, String(v));
    return '/?' + u.toString();
  };
  const exportHref = '/export.csv?' + new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== 'page') as [string, string][]).toString();

  return (
    <>
      <form className="search" method="get">
        <input name="q" defaultValue={sp.q} placeholder="শিরোনাম, পত্রিকা, চ্যানেল, বিষয় খুঁজুন… / Search titles, outlets, topics…" />
        <div className="filters">
          <select name="type" defaultValue={sp.type ?? ''}>
            <option value="">All types</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select name="lang" defaultValue={sp.lang ?? ''}>
            <option value="">All languages</option>
            {Object.entries(LANG_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select name="year" defaultValue={sp.year ?? ''}>
            <option value="">All years</option>
            {years.map((y) => <option key={y.y} value={y.y}>{y.y}</option>)}
          </select>
          <select name="outlet" defaultValue={sp.outlet ?? ''}>
            <option value="">All outlets</option>
            {outlets.map((o) => <option key={o.outlet} value={o.outlet}>{o.outlet}</option>)}
          </select>
          <select name="topic" defaultValue={sp.topic ?? ''}>
            <option value="">সব বিষয় / All topics</option>
            {topics.map((t) => <option key={t.id} value={t.slug}>{t.name}</option>)}
          </select>
          <button type="submit">Search</button>
        </div>
        <div className="counts">
          {counts.map((c) => (
            <Link key={c.record_type} href={qs({ type: c.record_type, page: '' })}>
              {TYPE_LABELS[c.record_type] ?? c.record_type} ({c.n})
            </Link>
          ))}
        </div>
      </form>

      <section className="home-topics">
        <h2>বিষয় অনুযায়ী দেখুন <Link href="/topics" className="small">সব বিষয় →</Link></h2>
        <div className="counts">
          {topics.map((t) => <Link key={t.id} href={`/topic/${t.slug}`}>{t.name}</Link>)}
        </div>
      </section>

      <p className="meta">
        <span>{total} records</span>
        {total > 0 && <a href={exportHref}>Download CSV</a>}
      </p>

      {total === 0 && <p>No approved records match yet. The archive is being built and every record is checked before it appears here.</p>}

      <ul className="results">
        {rows.map((r) => (
          <li key={r.id}>
            <h3><Link href={`/record/${r.id}`}>{r.title_original}</Link></h3>
            <div className="meta">
              <span>{TYPE_LABELS[r.record_type]}</span>
              <span>{formatDate(r.published_date, r.date_precision)}</span>
              {r.outlet && <span>{r.outlet}</span>}
              {r.language && <span>{LANG_LABELS[r.language] ?? r.language}</span>}
              <span className={`badge ${r.verification_status}`}>{VERIFICATION_LABELS[r.verification_status]}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="pager">
        {page > 1 && <Link className="btn secondary" href={qs({ page: page - 1 })}>← Previous</Link>}
        {page * PAGE_SIZE < total && <Link className="btn secondary" href={qs({ page: page + 1 })}>Next →</Link>}
      </div>
    </>
  );
}

const bn = (n: number) => n.toLocaleString('bn-BD');
const WRITING = ['newspaper_article', 'newspaper_column', 'editorial', 'book_chapter'];
const SPOKEN = ['youtube_video', 'tv_appearance', 'radio_appearance', 'talk_show', 'public_speech', 'lecture', 'interview'];

// Search-first front page: archive name, six portal links with counts, a big search box and topics.
async function Portal() {
  const [[c], topics] = await Promise.all([
    q<{ writing: number; spoken: number; books: number; topics: number; events: number }>(`SELECT
      (SELECT count(*)::int FROM records WHERE ${PUBLIC_WHERE} AND record_type = ANY($1)) writing,
      (SELECT count(*)::int FROM records WHERE ${PUBLIC_WHERE} AND record_type = ANY($2)) spoken,
      (SELECT count(*)::int FROM records WHERE ${PUBLIC_WHERE} AND record_type = 'book') books,
      (SELECT count(*)::int FROM topics) topics,
      (SELECT count(*)::int FROM timeline_events WHERE ${TIMELINE_PUBLIC}) events`, [WRITING, SPOKEN]),
    q<Topic & { n: number }>(`SELECT t.*, count(r.id)::int n FROM topics t
      LEFT JOIN record_topics rt ON rt.topic_id = t.id LEFT JOIN records r ON r.id = rt.record_id AND ${PUBLIC_WHERE.replace(/review_status|verification_status/g, (m) => 'r.' + m)}
      GROUP BY t.id ORDER BY n DESC, t.sort LIMIT 8`),
  ]);
  const links: [string, string, string][] = [
    [`/?type=${WRITING.join(',')}`, 'লেখা ও কলাম', `${bn(c.writing)}টি রেকর্ড`],
    ['/topics', 'বিষয়', `${bn(c.topics)}টি বিষয়`],
    [`/?type=${SPOKEN.join(',')}`, 'ভিডিও ও বক্তব্য', `${bn(c.spoken)}টি রেকর্ড`],
    ['/timeline', 'টাইমলাইন', `${bn(c.events)}টি ঘটনা`],
    ['/books', 'বই', `${bn(c.books)}টি বই`],
    ['/about', 'জীবনী', 'সূত্রসহ তথ্য'],
  ];
  return (
    <div className="portal">
      <img className="mark" src="/portrait.jpg" alt="মাহমুদুর রহমান" width={140} height={140} />
      <h1>মাহমুদুর রহমান আর্কাইভ</h1>
      <p className="tag">সূত্রসহ, যাচাই করা লেখা, বক্তব্য ও তথ্যের উন্মুক্ত ভাণ্ডার</p>
      <div className="ring">
        {links.map(([href, label, n]) => <div key={href}><Link href={href}>{label}</Link><small>{n}</small></div>)}
      </div>
      <form className="portal-search" action="/" method="get" role="search">
        <input name="q" placeholder="আর্কাইভে খুঁজুন… (যেমন: সংবিধান, ভারত, ১৯৭১)" aria-label="আর্কাইভে খুঁজুন" />
        <button type="submit">খুঁজুন</button>
      </form>
      <p className="chips">জনপ্রিয় বিষয়: {topics.map((t) => <Link key={t.id} href={`/topic/${t.slug}`}>{t.name}</Link>)}</p>
      <p className="chips"><Link href="/?q=">সব রেকর্ড দেখুন →</Link></p>
    </div>
  );
}
