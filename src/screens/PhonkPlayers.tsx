// The two phonk players (27/12), with our own pictures (rendered by our block renderer, assets/players):
//   race    our car on a neon street at sunset, the street cut open below, the buttons in its tunnel. Seek: the car drives
//           there. Tap the car: nitro. The sun goes down with the song
//   arcade  a game room: the cover is on the big screen, the strips of light change colour and go with the beat. Tap the
//           screen: other colours. The lights go down while the song is paused
import React, { useEffect, useMemo } from 'react';
import { PixelRatio, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { hapticSnap } from '../components/haptics';
import { desktop } from '../desktop/bridge';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { QueueSheet } from '../components/QueueSheet';
import { Book, Buttons, CoverBox, Extras, Head, ShareFeed, styles, Sung, TimeBar, useBlockPlayer } from './BlockPlayers';
import { Lettering, MAX_FONT, Px, TUBE } from './lettering';
import { RACE, ROOM } from './blockPlayersData';
import { RaceScene, RoomScene } from './PhonkScenes';

export function RaceNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const share = useSharedValue(k.duration > 0 && !k.idle ? 0 : 0.3);
  const nitro = useSharedValue(0);
  const extra = useSharedValue(0);
  const push = () => {
    hapticSnap();
    nitro.value = withSequence(withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) }), withDelay(420, withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })));
    extra.value = withTiming(extra.value + 2600, { duration: 1500, easing: Easing.out(Easing.cubic) });
  };

  const u = Math.max(W / 1170, H / 2574);
  const railY = Math.round(H * 0.56);
  const top = railY - RACE.rail * u;
  const farTop = railY - 1180 * u;
  const carX = W * 0.47 - (RACE.carW * u) / 2;
  const carTop = top + (RACE.car - RACE.carH / 2) * u;
  const roadFrom = top + RACE.road[0] * u;
  const roadTo = top + RACE.road[1] * u;
  const scene = useMemo(() => ({ W, H, u, top, farTop, carX, carTop, roadFrom, roadTo }), [W, H, u, top, farTop, carX, carTop, roadFrom, roadTo]);

  // from the top: the cover on its board, the name in neon, a place for two sung lines, their heads
  const fs = Math.min(MAX_FONT, PixelRatio.getFontScale());
  const heads = carTop + 26 * u;
  const signTop = insets.top + 18;
  const nameH = 16 + 50 * fs;
  // a narrow window on a computer has two keys in the left corner
  const { closeCfg } = usePlayerTransition();
  const S = Math.round(Math.min(desktop && closeCfg ? Math.min(W * 0.46, W - 236) : W * 0.46, heads - signTop - 22 - nameH - (20 + 47 * fs)));
  const nameTop = signTop + S + 22;
  const nameEnd = nameTop + nameH;
  const under = roadTo + 12 * (H / 858);
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(56, (low - under - 64) / 2.7);

  // the neon stutters when a new song comes on, then burns still
  const burn = useSharedValue(1);
  useEffect(() => {
    if (!k.live) return;
    burn.value = withSequence(withTiming(0.25, { duration: 40 }), withTiming(1, { duration: 60 }), withTiming(0.35, { duration: 50 }), withDelay(70, withTiming(1, { duration: 40 })), withTiming(0.5, { duration: 60 }), withTiming(1, { duration: 160 }));
  }, [k.track.id, k.live, burn]);
  const lit = useAnimatedStyle(() => ({ opacity: burn.value }));

  return (
    <Lettering face="race" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#140A22', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <RaceScene at={scene} clock={clock} share={share} nitro={nitro} extra={extra} love={k.love} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Pressable onPress={push} style={{ position: 'absolute', left: carX, top: carTop, width: RACE.carW * u, height: RACE.carH * u }} />

      {/* the board: held by two posts from above */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' }}>
        <View style={{ height: signTop, width: S * 0.66, borderLeftWidth: 6, borderRightWidth: 6, borderColor: '#2B2040' }} />
        <Animated.View style={[own.board, lit]}>
          <CoverBox k={k} size={S} />
        </Animated.View>
        <View style={{ height: 10, width: S * 0.66, borderLeftWidth: 6, borderRightWidth: 6, borderColor: '#2B2040' }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, top: nameTop, alignItems: 'center' }}>
        <Animated.View style={[styles.neon, own.name, lit]}>
          <Px as="title" size={28} numberOfLines={1}>{k.title}</Px>
          <Px as="artist" size={19} numberOfLines={1}>{k.artist}</Px>
        </Animated.View>
      </View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 20, right: 20, top: nameEnd, height: Math.max(0, heads - nameEnd), justifyContent: 'center' }} />}

      <ShareFeed v={share} k={k} />
      <Head k={k} onClose={onClose} face="neon" />
      <View style={{ position: 'absolute', left: 22, right: 22, top: under, height: low - under, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FF4FC0" dark="#241438" />
        <Buttons k={k} s={s} face="neon" />
        <Extras k={k} s={s * 0.86} face="neon" />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - under + 8} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}

export function ArcadeNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const z = Math.max(W / ROOM.w, H / ROOM.h);
  const ox = (W - ROOM.w * z) / 2;
  // the middle of the picture; lower if the screen on the wall would lie under the phone's own bar
  const oy = Math.min(0, Math.max((H - ROOM.h * z) / 2, insets.top + 12 - ROOM.tv[1] * z));
  const low = H - Math.max(insets.bottom, 12) - 6;
  const ctl = Math.round(H * 0.745);
  const s = Math.min(50, (low - ctl - 58) / 2.32);
  const scene = useMemo(() => ({ W, H, z, ox, oy, ctl }), [W, H, z, ox, oy, ctl]);
  const [tx, ty, tx2, ty2] = ROOM.tv;

  const dim = useSharedValue(k.isPlaying ? 1 : 0);
  useEffect(() => {
    dim.value = withTiming(k.isPlaying ? 1 : 0, { duration: 700 });
  }, [k.isPlaying, dim]);
  // whole numbers: at rest; in between: on the way to the next colours
  const flash = useSharedValue(0);
  const next = () => {
    flash.value = withTiming(Math.floor(flash.value) + 1, { duration: 520, easing: Easing.inOut(Easing.quad) });
  };
  return (
    <Lettering face="arcade" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#0B0614', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <RoomScene at={scene} clock={clock} dim={dim} flash={flash} love={k.love} cover={k.track.thumb} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Pressable
        onPress={() => {
          hapticSnap();
          next();
        }}
        style={{ position: 'absolute', left: ox + tx * z, top: oy + ty * z, width: (tx2 - tx) * z, height: (ty2 - ty) * z }}
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, top: oy + ROOM.frame * z + 8, alignItems: 'center' }}>
        <View style={[styles.neon, own.name, TUBE]}>
          <Px as="title" size={27} numberOfLines={1}>{k.title}</Px>
          <Px as="artist" size={18} numberOfLines={1}>{k.artist}</Px>
        </View>
      </View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 22, right: 22, bottom: H - ctl + 8 }} />}

      <Head k={k} onClose={onClose} face="neon" />
      <View style={{ position: 'absolute', left: 22, right: 22, top: ctl, height: low - ctl, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#A66BFF" dark="#1E1434" />
        <Buttons k={k} s={s} face="neon" />
        <Extras k={k} s={s * 0.8} face="neon" />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - ctl + 6} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}

const own = StyleSheet.create({
  board: { padding: 4, backgroundColor: '#160B26', borderWidth: 4, borderColor: '#FF5FCB', outlineWidth: 6, outlineColor: 'rgba(255,79,192,0.30)', outlineStyle: 'solid' },
  name: { paddingVertical: 3, borderColor: '#FF5FCB', backgroundColor: 'rgba(20,10,34,0.82)' },
});
