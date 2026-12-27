// Whether movement should be left out: the phone's own setting, or light mode (data/lite.ts). Used in place of the
// animation library's own hook everywhere, which knows only the phone's setting
import { useReducedMotion as system } from 'react-native-reanimated';
import { LITE } from './data/lite';

export const useReducedMotion: () => boolean = LITE ? () => true : system;
