// A picture of the app for drawing. On a computer it is unpacked beside the page and kept (desktop/webImages.ts)
import { Platform } from 'react-native';
import { useImage, type SkImage } from '@shopify/react-native-skia';
import { useWebImage } from '../desktop/webImages';

type Use = (source: number | string | null) => SkImage | null;
export const usePicture: Use = Platform.OS === 'web' ? (source) => useWebImage(source).pic?.img ?? null : (source) => useImage(source);
