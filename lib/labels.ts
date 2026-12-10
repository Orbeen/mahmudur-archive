export const TYPE_LABELS: Record<string, string> = {
  newspaper_article: 'Newspaper article',
  newspaper_column: 'Newspaper column',
  editorial: 'Editorial',
  book: 'Book',
  book_chapter: 'Book chapter / foreword',
  youtube_video: 'YouTube video',
  tv_appearance: 'Television appearance',
  radio_appearance: 'Radio appearance',
  talk_show: 'Talk show / discussion',
  public_speech: 'Public speech',
  lecture: 'Lecture',
  interview: 'Interview',
  social_media_post: 'Social media post',
  event: 'Event',
  newspaper_archive: 'Newspaper archive / scan',
  reference: 'Fact / reference material',
};

export const VERIFICATION_LABELS: Record<string, string> = {
  verified: 'Verified',
  partially_verified: 'Partially Verified',
  unverified: 'Unverified',
  source_unavailable: 'Source Unavailable',
  duplicate: 'Duplicate',
};

export const LANG_LABELS: Record<string, string> = { bn: 'বাংলা', en: 'English' };

export function formatDate(d: Date | null, precision: string) {
  if (!d) return 'Date not stated';
  const iso = new Date(d).toISOString().slice(0, 10);
  if (precision === 'year') return iso.slice(0, 4);
  if (precision === 'month') return iso.slice(0, 7);
  if (precision === 'unknown') return 'Date not stated';
  return iso;
}
