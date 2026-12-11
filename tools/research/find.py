#!/usr/bin/env python3
"""Find candidate records about Dr. Mahmudur Rahman for the archive.

Offline research tool. It never touches the live site or database. It writes one
JSON file in the same format as data/research/*.json. Every record is
"unverified" and still has to be checked by a person and approved in /admin.

Sources:
  amardesh  Internet Archive captures of amardeshonline.com (Oct 2009 - Apr 2013):
            daily section pages, items he wrote or whose headline names him.
  news      Google News RSS search, month by month.
  youtube   YouTube Data API v3 search (needs a free API key in YT_API_KEY).

Only Python 3.9+ is needed (standard library only). Example:
  python find.py --from 2009 --to 2026
  python find.py --from 2011 --to 2012 --sources amardesh
"""
import argparse
import datetime as dt
import email.utils
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
UA = "MahmudurArchiveResearch/1.0 (non-commercial research; python-urllib)"
DELAY = 2.0  # seconds between requests to the same host
LIVE_EXPORT = "https://mahmudur-archive.vercel.app/export.csv"

NAME_BN = "মাহমুদুর রহমান"
NAME_EN = "mahmudur rahman"
# Other people with the same name. A match followed by these words is dropped.
OTHERS = ["মান্না", "manna"]

TODAY = dt.date.today().isoformat()


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- HTTP ----
_last = {}
_robots = {}


def allowed(url):
    """robots.txt check, cached per host. If robots.txt can't be read, allow."""
    p = urllib.parse.urlsplit(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except Exception:
            rp = None
        _robots[base] = rp
    rp = _robots[base]
    return rp is None or rp.can_fetch(UA, url)


def get(url, data=None, cache=True):
    """GET (or POST) with robots.txt check, per-host delay, retries and a disk cache.
    Returns (status, final_url, text). status 0 = network error, -1 = blocked by robots.txt."""
    key = hashlib.sha1((url + (data or "")).encode()).hexdigest()
    f = CACHE / key[:2] / key
    if cache and f.exists():
        status, final, text = json.loads(f.read_text("utf-8"))
        return status, final, text
    if not allowed(url):
        return -1, url, ""
    host = urllib.parse.urlsplit(url).netloc
    for attempt in range(3):
        wait = DELAY - (time.time() - _last.get(host, 0))
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.time()
        try:
            req = urllib.request.Request(url, data=data.encode() if data else None, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                out = (r.status, r.geturl(), r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(10 * (attempt + 1))
                continue
            out = (e.code, url, "")
        except Exception as e:  # timeout, DNS, reset
            if attempt < 2:
                time.sleep(10 * (attempt + 1))
                continue
            log(f"  network error {url}: {e}")
            return 0, url, ""
        if cache and out[0] in (200, 404):
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps(out, ensure_ascii=False), "utf-8")
        return out
    return 0, url, ""


# ------------------------------------------------------------- helpers ----
def clean(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    s = s.replace("&nbsp;", " ").replace("&amp;", "&").replace("&quot;", '"').replace("&#39;", "'")
    return re.sub(r"\s+", " ", s).replace("﻿", "").strip()


def names_him(text):
    """True if text has his name and it is not followed by another person's surname."""
    t = (text or "").lower()
    for name in (NAME_BN, NAME_EN):
        for m in re.finditer(re.escape(name), t):
            after = t[m.end():m.end() + 12]
            if not any(o in after for o in OTHERS):
                return True
    return False


def norm_url(u):
    u = (u or "").strip().lower()
    u = re.sub(r"^https?://(www\.)?", "", u)
    u = re.sub(r"[?#].*$", "", u) if "youtube.com" not in u else u
    return u.rstrip("/")


def known_urls():
    """URLs already in the archive: local data/research files plus the live public CSV."""
    urls = set()
    research = HERE.parent.parent / "data" / "research"
    for p in sorted(research.glob("*.json")) if research.exists() else []:
        for r in json.loads(p.read_text("utf-8")):
            urls.add(norm_url(r.get("url_original")))
            for s in r.get("sources", []):
                if s.get("kind") in ("original", "archive"):
                    urls.add(norm_url(s.get("url")))
    status, _, text = get(LIVE_EXPORT, cache=False)
    if status == 200:
        urls.update(norm_url(u) for u in re.findall(r"https?://[^\s,\"]+", text))
    else:
        log(f"  could not read {LIVE_EXPORT} (status {status}); checking local files only")
    urls.discard("")
    return urls


def days(start, end):
    d = start
    while d <= end:
        yield d
        d += dt.timedelta(days=1)


# ------------------------------------------------------------ amardesh ----
AD_FIRST, AD_LAST = dt.date(2009, 10, 1), dt.date(2013, 4, 30)
AD_SKIP = {"খেলাধুলা", "বিনোদন", "এক্কাদোক্কা", "ভিমরুল", "হুদার কার্টুন", "শোক ও মৃত্যুবার্ষিকী", "নারী"}
ITEM = re.compile(r'<a href="/pages/details/(\d{4}/\d\d/\d\d/\d+)">(.*?)</a>(.*?)<div class="gray">(.*?)</div>', re.S)


def wb(url, ts, raw=True):
    return f"https://web.archive.org/web/{ts}{'id_' if raw else ''}/{url}"


def amardesh(start, end):
    s, e = max(start, AD_FIRST), min(end, AD_LAST)
    if s > e:
        return
    log(f"amardesh: {s} .. {e} (about {((e - s).days + 1)} days; a full run takes hours, rerun resumes from cache)")
    for d in days(s, e):
        ymd = d.strftime("%Y/%m/%d")
        home = f"http://www.amardeshonline.com/pages/home/{ymd}"
        st, _, html = get(wb(home, d.strftime("%Y%m%d")))
        if st != 200:
            continue
        sections = dict(re.findall(rf'<a href="/pages/news/{ymd}/(\d+)">\s*([^<]+?)\s*</a>', html))
        found = 0
        for sid, sname in sections.items():
            if sname in AD_SKIP:
                continue
            page = f"http://www.amardeshonline.com/pages/news/{ymd}/{sid}"
            st, final, html2 = get(wb(page, d.strftime("%Y%m%d")))
            if st != 200:
                continue
            for path, title, _blurb, byline in ITEM.findall(html2):
                title, byline = clean(title), clean(byline)
                by_him = names_him(byline)
                if not (by_him or names_him(title)):
                    continue
                url = f"http://www.amardeshonline.com/pages/details/{path}"
                cap = final.replace("id_/", "/")
                found += 1
                yield {
                    "record_type": "newspaper_column" if by_him and sname == "সম্পাদকীয়" else "newspaper_article",
                    "title_original": title,
                    "language": "bn",
                    "published_date": d.isoformat(),
                    "date_precision": "day",
                    "role": "author" if by_him else "subject (reported)",
                    "outlet": "The Daily Amar Desh (amardeshonline.com)",
                    "url_original": url,
                    "url_archive": wb(url, d.strftime("%Y%m%d"), raw=False),
                    "verification_status": "unverified",
                    "sources": [{
                        "url": cap,
                        "kind": "archive",
                        "evidence": f'Internet Archive capture of the "{sname}" section page for {d}: headline "{title}", byline "{byline}".',
                    }],
                    "note": f"Found by tools/research/find.py on {TODAY} (section page scan). Not checked by a person: open the archived article and confirm before approving.",
                }
        if found:
            log(f"  {d}: {found}")


# ---------------------------------------------------------------- news ----
def months(start, end):
    d = dt.date(start.year, start.month, 1)
    while d <= end:
        n = dt.date(d.year + (d.month == 12), d.month % 12 + 1, 1)
        yield d, n
        d = n


def news(start, end, loose=False):
    log(f"news: {start} .. {end}, month by month")
    queries = [(f'"{NAME_BN}"', "bn", "BD:bn", "bn"), (f'"Mahmudur Rahman"', "en-US", "US:en", "en")]
    for a, b in months(start, end):
        for q, hl, ceid, lang in queries:
            qs = urllib.parse.urlencode({"q": f"{q} after:{a} before:{b}", "hl": hl, "gl": ceid[:2], "ceid": ceid})
            st, _, xml = get(f"https://news.google.com/rss/search?{qs}")
            if st == -1:
                log("  Google News RSS is disallowed by robots.txt; skipping news")
                return
            if st != 200:
                continue
            try:
                items = ET.fromstring(xml).iter("item")
            except ET.ParseError:
                continue
            for it in items:
                title = clean(it.findtext("title"))
                src = it.find("source")
                outlet = clean(src.text) if src is not None else ""
                if outlet and title.endswith(" - " + outlet):
                    title = title[: -len(outlet) - 3]
                if not loose and not names_him(title):
                    continue
                if any(o in title.lower() for o in OTHERS[:2]):
                    continue
                link = (it.findtext("link") or "").split("?")[0]
                try:
                    date = email.utils.parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
                except Exception:
                    date = None
                yield {
                    "record_type": "newspaper_article",
                    "title_original": title,
                    "language": lang,
                    "published_date": date,
                    "date_precision": "day" if date else "unknown",
                    "role": "subject (reported)",
                    "outlet": outlet or None,
                    "url_original": link,
                    "verification_status": "unverified",
                    "sources": [{
                        "url": link,
                        "kind": "catalog",
                        "evidence": f"Google News RSS result for {q} ({a} to {b}); publisher: {outlet or 'unknown'}"
                                    + (f" ({src.get('url')})" if src is not None and src.get("url") else "") + ".",
                    }],
                    "note": f"Found by tools/research/find.py on {TODAY}. The link is a Google News redirect: open it, then replace url_original with the publisher's own URL and confirm the article is about him before approving.",
                }


# ------------------------------------------------------------- youtube ----
def iso_duration(s):
    m = re.fullmatch(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", s or "")
    if not m:
        return None
    d, h, mi, se = (int(x or 0) for x in m.groups())
    h += d * 24
    return f"{h}:{mi:02d}:{se:02d}" if h else f"{mi}:{se:02d}"


def youtube(start, end):
    key = os.environ.get("YT_API_KEY")
    if not key:
        log("youtube: skipped (set YT_API_KEY to a YouTube Data API v3 key to include it)")
        return
    log(f"youtube: {start} .. {end}, year by year")
    api = "https://www.googleapis.com/youtube/v3/"
    for year in range(start.year, end.year + 1):
        a = max(start, dt.date(year, 1, 1))
        b = min(end, dt.date(year, 12, 31))
        hits = {}
        for q in (NAME_BN, "Mahmudur Rahman Amar Desh"):
            token = ""
            for _ in range(4):  # up to 200 results per query per year
                params = {"part": "snippet", "type": "video", "maxResults": 50, "q": q, "key": key,
                          "publishedAfter": f"{a}T00:00:00Z", "publishedBefore": f"{b}T23:59:59Z"}
                if token:
                    params["pageToken"] = token
                st, _, body = get(api + "search?" + urllib.parse.urlencode(params))
                if st != 200:
                    log(f"  YouTube API error {st} (quota or key?)")
                    break
                j = json.loads(body)
                for it in j.get("items", []):
                    sn = it["snippet"]
                    if names_him(clean(sn["title"])) or names_him(clean(sn.get("description", ""))[:300]):
                        hits[it["id"]["videoId"]] = sn
                token = j.get("nextPageToken", "")
                if not token:
                    break
        ids = list(hits)
        durations = {}
        for i in range(0, len(ids), 50):
            st, _, body = get(api + "videos?" + urllib.parse.urlencode({"part": "contentDetails", "id": ",".join(ids[i:i + 50]), "key": key}))
            if st == 200:
                for v in json.loads(body).get("items", []):
                    durations[v["id"]] = iso_duration(v["contentDetails"]["duration"])
        for vid, sn in hits.items():
            url = f"https://www.youtube.com/watch?v={vid}"
            title = clean(sn["title"])
            yield {
                "record_type": "youtube_video",
                "title_original": title,
                "language": "bn" if re.search(r"[ঀ-৿]", title) else "en",
                "published_date": sn["publishedAt"][:10],
                "date_precision": "day",
                "role": "speaker",
                "outlet": f"YouTube: {sn['channelTitle']}",
                "account_type": "third_party",
                "duration": durations.get(vid),
                "url_original": url,
                "verification_status": "unverified",
                "sources": [{
                    "url": url,
                    "kind": "original",
                    "evidence": f"YouTube Data API: channel \"{sn['channelTitle']}\" ({sn['channelId']}); publishedAt {sn['publishedAt']}.",
                }],
                "note": f"Found by tools/research/find.py on {TODAY} (YouTube API search). Video not watched: confirm he appears before approving.",
            }


# ---------------------------------------------------------------- main ----
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="start", type=int, default=2007, help="first year (default 2007)")
    ap.add_argument("--to", dest="end", type=int, default=dt.date.today().year, help="last year (default this year)")
    ap.add_argument("--sources", default="amardesh,news,youtube", help="comma list: amardesh,news,youtube")
    ap.add_argument("--loose", action="store_true", help="news: keep results even when the headline does not name him")
    ap.add_argument("--out", help="output file (default out/candidates-<date>.json)")
    args = ap.parse_args()

    start = dt.date(args.start, 1, 1)
    end = min(dt.date(args.end, 12, 31), dt.date.today())
    wanted = {s.strip() for s in args.sources.split(",") if s.strip()}
    out = Path(args.out) if args.out else HERE / "out" / f"candidates-{dt.datetime.now():%Y%m%d-%H%M}.json"

    log("Reading URLs already in the archive…")
    seen = known_urls()
    log(f"  {len(seen)} known URLs")

    runners = {"amardesh": lambda: amardesh(start, end), "news": lambda: news(start, end, args.loose),
               "youtube": lambda: youtube(start, end)}
    records, counts = [], {}
    try:
        for name in ("amardesh", "news", "youtube"):
            if name not in wanted:
                continue
            new = dup = 0
            for r in runners[name]():
                k = norm_url(r["url_original"])
                if k in seen:
                    dup += 1
                    continue
                seen.add(k)
                records.append(r)
                new += 1
            counts[name] = (new, dup)
    except KeyboardInterrupt:
        log("\nStopped. Saving what was found so far (rerun resumes from the cache).")

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(records, ensure_ascii=False, indent=1) + "\n", "utf-8")
    log("\nDone.")
    for name, (new, dup) in counts.items():
        log(f"  {name}: {new} new, {dup} already in the archive")
    log(f"  {len(records)} candidates written to {out}")
    log("  Send this file in the project thread. Nothing is published until it is checked and approved.")


if __name__ == "__main__":
    main()
