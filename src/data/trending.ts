import type { Track } from './mock';
import type { TrendingRegion } from '../theme/types';

// Bản cá nhân không có server lưu bảng xếp hạng: trả null để màn hình đọc thẳng từ YouTube Music.
// Top Tháng / Năm (cộng dồn từ server) vì thế không có.
export type SummedRange = 'week' | 'month' | 'year';
export type SummedTrending = { songs: Track[]; gathering?: { have: number; need: number } };

export async function loadTrendingSummed(_range: SummedRange, _region: TrendingRegion, _limit = 50): Promise<SummedTrending | null> {
  return null;
}
export async function loadTrendingWeek(_region: TrendingRegion, _limit = 50, _allowStale = false): Promise<SummedTrending | null> {
  return null;
}

// Mã của danh sách cộng dồn, dùng làm id ngữ cảnh phát / mục "Nghe gần đây" và trang danh sách đầy đủ: "trending:VN:year"
export const trendingId = (region: TrendingRegion, range: SummedRange) => `trending:${region}:${range}`;
export function parseTrendingId(id: string): { region: TrendingRegion; range: SummedRange } | null {
  const m = /^trending:(ZZ|VN|KR|US):(week|month|year)$/.exec(id);
  return m ? { region: m[1] as TrendingRegion, range: m[2] as SummedRange } : null;
}
