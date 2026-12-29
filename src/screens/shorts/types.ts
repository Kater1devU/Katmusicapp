import type { SharedValue } from 'react-native-reanimated';

export type ClipProps = {
  uri: string;
  play: boolean;
  volume: number;
  fit: 'contain' | 'cover';
  at: SharedValue<number>; // how far it is, 0 to 1
  onReady: () => void; // its first picture can be seen
  onFail: (why: string) => void;
  onWait: (waiting: boolean) => void; // the network does not keep up
};
