// The games. A new one: its rules, its two pages (Online, and Here for both at one device), and an entry in this list.
// The database needs nothing new for it
import type React from 'react';
import { openPlay, openRoom, type Room, type Side } from '../../data/rooms';
import type { StringKey } from '../../i18n';
import { CaroArt, FourArt, GuessArt, PairsArt } from './art';
import { CaroHere, CaroOnline } from './Caro';
import { FourHere, FourOnline } from './Four';
import { GuessOnline } from './Guess';
import { PairsHere, PairsOnline } from './Pairs';
import type { Rule } from './rules';
import type { HereProps, OnlineProps } from './seat';

export type Game = {
  id: string; // also in the rooms: never changed
  title: StringKey;
  sub: StringKey;
  Art: React.ComponentType;
  choice?: { label: StringKey; list: { v: string; label: StringKey; hint: StringKey }[] };
  open: (name: string, face: Side, choice: string) => Promise<Room>;
  Online: React.ComponentType<OnlineProps>;
  Here?: React.ComponentType<HereProps>;
};
export const GAMES: Game[] = [
  {
    id: 'guess',
    title: 'guess.title',
    sub: 'guess.sub',
    Art: GuessArt,
    choice: {
      label: 'guess.src',
      list: [
        { v: 'ours', label: 'guess.src.ours', hint: 'guess.src.oursHint' },
        { v: 'hot', label: 'guess.src.hot', hint: 'guess.src.hotHint' },
      ],
    },
    open: (name, face, src) => openPlay('guess', name, face, { src }),
    Online: GuessOnline,
  },
  {
    id: 'caro',
    title: 'caro.title',
    sub: 'games.caro',
    Art: CaroArt,
    choice: {
      label: 'caro.rule',
      list: [
        { v: 'open', label: 'caro.rule.open', hint: 'caro.rule.openHint' },
        { v: 'block2', label: 'caro.rule.block2', hint: 'caro.rule.block2Hint' },
      ],
    },
    open: (name, face, rule) => openRoom(name, rule as Rule, face),
    Online: CaroOnline,
    Here: CaroHere,
  },
  { id: 'four', title: 'four.title', sub: 'four.sub', Art: FourArt, open: (name, face) => openPlay('four', name, face, {}), Online: FourOnline, Here: FourHere },
  { id: 'pairs', title: 'pairs.title', sub: 'pairs.sub', Art: PairsArt, open: (name, face) => openPlay('pairs', name, face, {}), Online: PairsOnline, Here: PairsHere },
];
export const gameOf = (id: string) => GAMES.find((g) => g.id === id);
