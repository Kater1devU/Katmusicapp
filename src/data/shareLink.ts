// Link kat://yt/... : dán vào ghi chú rồi bấm để mở đúng playlist / album trong app
//   kat://yt/playlist/<id>    playlist YouTube Music
//   kat://yt/album/<id>       album YouTube Music
import type { Page } from '../nav/Nav';

export const ytLink = (kind: 'playlist' | 'album', id: string) => `kat://yt/${kind}/${id}`;

// kat://… → trang cần mở, null nếu không phải link của app
export function pageForLink(url: string): Page | null {
  const m = url.match(/^kat:\/\/([^?#]*)/i);
  if (!m) return null;
  const parts = m[1].split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'yt' && (parts[1] === 'playlist' || parts[1] === 'album') && parts[2])
    return { type: 'collection', source: 'yt', kind: parts[1], id: parts[2], title: '' };
  return null;
}

// Link playlist / album của app nằm bất kỳ đâu trong đoạn chữ dán vào (cho màn Nhập)
export type AppList = { source: 'yt'; kind: 'playlist' | 'album'; id: string };
export function appListIn(text: string): AppList | null {
  for (const m of text.matchAll(/kat:\/\/[^\s"'<>]+/gi)) {
    let page: Page | null = null;
    try {
      page = pageForLink(m[0].replace(/[.,;:!)\]]+$/, ''));
    } catch {}
    if (page?.type === 'collection' && page.source === 'yt' && (page.kind === 'playlist' || page.kind === 'album')) return { source: 'yt', kind: page.kind, id: page.id };
  }
  return null;
}
