import React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

// Chỗ trống ở đầu Home (bản cá nhân không có nút ủng hộ và thanh Bài hát / Bảng tin)
export const HomeBento = React.memo(function HomeBento({ onLayout }: { onLayout?: (e: LayoutChangeEvent) => void }) {
  return <View onLayout={onLayout} style={{ height: 52 }} />;
});
