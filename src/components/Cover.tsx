import React, { useState } from 'react';
import { mono } from '../theme/skin';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import type { Track } from '../data/mock';
import { Grey, GreyBox, greyOn } from './kit/Img';
import { localCover } from '../data/downloads';
import { coverSize, LITE } from '../data/lite';

// Ảnh video YouTube: i.ytimg.com/vi/<id>/<tên>.jpg (default, mqdefault, hqdefault, sddefault...)
const YT_VIDEO = /^(https?:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/[^/]+)\/[^/?]+\.(?:jpg|webp)(?:\?.*)?$/;

// A size that a video does not have: YouTube answers "not found" and sends a small grey picture with three dots along. The
// phone counts that as an error, a browser shows it as if it were the cover (27/12). It is always 120 × 90, a size that is
// never asked for here. Remembered, so that the next card goes to the right address at once
const missing = new Set<string>();
export const isGreyDots = (w: number, h: number) => w === 120 && h === 90;
export function markMissing(url: string) {
  if (/ytimg\.com/.test(url)) missing.add(url);
}

// Các link ảnh nên thử, tốt nhất trước. Ảnh nào lỗi (video không có bản đó) thì Cover tự chuyển sang link sau.
export function thumbCandidates(url: string, size: number): string[] {
  const all = addresses(url, size);
  const left = missing.size ? all.filter((u) => !missing.has(u)) : all;
  return left.length ? left : all;
}
function addresses(url: string, size: number): string[] {
  const m = url.match(YT_VIDEO);
  if (m) {
    const base = m[1].replace('/vi_webp/', '/vi/');
    // hq720 và maxresdefault là ảnh 16:9 không viền đen, cắt vuông vẫn nét. hqdefault luôn có nhưng nhỏ và có viền đen.
    // Ảnh nhỏ: dùng mqdefault (16:9, không có viền đen) thay vì hqdefault (4:3, có 2 viền đen trên dưới)
    return size >= 300
      ? [`${base}/hq720.jpg`, `${base}/maxresdefault.jpg`, `${base}/hqdefault.jpg`]
      : [`${base}/mqdefault.jpg`, `${base}/hq720.jpg`, `${base}/hqdefault.jpg`];
  }
  // Ảnh YouTube Music có đoạn =w120-h120 (hoặc =s120). Đặt w và h bằng nhau thì server tự cắt giữa thành hình vuông.
  if (/=(w\d+-h\d+|s\d+)/.test(url)) return [url.replace(/=(w\d+-h\d+|s\d+)/, `=w${size}-h${size}`), url];
  return [url];
}

export function bigThumb(url: string, size: number) {
  return thumbCandidates(url, size)[0];
}

// Tải trước ảnh (ví dụ ảnh các playlist của trang vừa tải xong) vào bộ nhớ đệm của expo-image
export function prefetchThumbs(urls: (string | undefined)[], size: number) {
  const list = urls.filter((u): u is string => !!u).map((u) => thumbCandidates(u, size)[0]);
  if (list.length && !LITE) Image.prefetch(list, 'memory-disk').catch(() => {});
}

// Ảnh có dự phòng: link đầu lỗi thì thử link sau.
// Dùng expo-image: lưu ảnh vào bộ nhớ + ổ đĩa (mở lại trang / mở lại app là hiện ngay, không tải lại),
// giải mã ảnh ở luồng nền, và hiện mờ dần thay vì bật ra
export function SmartImage({ url, size, style, blurRadius, fit = 'cover' }: { url: string; size: number; style?: any; blurRadius?: number; fit?: 'cover' | 'contain' }) {
  // 13/12: a downloaded song keeps its cover as a file. Big pictures (the players) use it first, so they show with no
  // network; small ones keep their light network size and only fall back to the file
  const local = localCover(url);
  const net = thumbCandidates(url, coverSize(size));
  const list = !local ? net : size >= 300 ? [local, ...net] : [...net, local];
  const [state, setState] = useState({ url, i: 0 });
  const i = state.url === url ? state.i : 0; // đổi bài thì bắt đầu lại từ link tốt nhất
  const [none, setNone] = useState(''); // no size of it exists: what lies behind the picture is shown
  const uri = list[Math.min(i, list.length - 1)];
  const next = () => (i < list.length - 1 ? setState({ url, i: i + 1 }) : undefined);
  const grey = greyOn(); // Minimal: the picture loses its colour (kit/Img.tsx)
  const pic = (
    <Image
      source={{ uri }}
      contentFit={fit}
      cachePolicy={LITE ? 'disk' : 'memory-disk'}
      transition={LITE ? 0 : 160}
      recyclingKey={url}
      blurRadius={blurRadius}
      style={grey ? StyleSheet.absoluteFill : style}
      onError={next}
      onLoad={(e) => {
        if (!isGreyDots(e.source.width, e.source.height) || !/ytimg\.com/.test(uri)) return;
        const last = net.every((u) => u === uri || missing.has(u));
        markMissing(uri);
        if (last && !local) setNone(url);
        else next();
      }}
    />
  );
  if (none === url) return null;
  return grey ? <GreyBox style={style}>{pic}</GreyBox> : pic;
}

// Ảnh bìa của bài đang phát: có ảnh thì hiện ảnh, chưa có thì hiện màu nền + children (icon).
export function Cover({ track, size, style, children }: { track: Track; size?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[{ backgroundColor: mono(track.color), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {track.thumb ? (
        size ? (
          <SmartImage url={track.thumb} size={size} style={{ width: '100%', height: '100%' }} />
        ) : (
          <>
            <Image source={{ uri: track.thumb }} contentFit="cover" cachePolicy="memory-disk" style={{ width: '100%', height: '100%' }} />
            <Grey />
          </>
        )
      ) : (
        children
      )}
    </View>
  );
}
