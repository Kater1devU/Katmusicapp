export function timeAgo(at: number, lang: 'vi' | 'en'): string {
  const s = Math.max(0, (Date.now() - at) / 1000);
  const vi = lang === 'vi';
  if (s < 60) return vi ? 'Vừa xong' : 'now';
  if (s < 3600) return `${Math.floor(s / 60)}${vi ? ' phút' : 'm'}`;
  if (s < 86400) return `${Math.floor(s / 3600)}${vi ? ' giờ' : 'h'}`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}${vi ? ' ngày' : 'd'}`;
  const d = new Date(at);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}
