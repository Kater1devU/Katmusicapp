// The window on a computer, from the left: the sidebar (Sidebar.tsx), the page, the player, which stays open in a column
// the size of a phone. Narrow windows: exactly the phone's app. Pages use their upright layout at every width.
import React, { createContext, useContext, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScreenSizeProvider, useScreenSize } from '../components/ScreenSize';
import { desktop } from './bridge';

// widths of the two columns; 0 = not there
export type Columns = { bar: number; player: number };
const NONE: Columns = { bar: 0, player: 0 };
const Wide = createContext<Columns>(NONE);
export const useColumns = () => useContext(Wide);
// where the player begins, from the window's left edge: a touch says where it is in the window, not in the player
export function usePlayerLeft(): number {
  const { player } = useColumns();
  const { width } = useWindowDimensions();
  return player ? width - player : 0;
}

export function columnsFor(width: number, height: number): Columns {
  if (!desktop || width < 820) return NONE;
  return { bar: width >= 1120 ? 236 : 76, player: Math.round(Math.max(340, Math.min(480, height * 0.54, width * 0.36))) };
}
export function useColumnsHere(): Columns {
  const { width, height } = useScreenSize();
  return useMemo(() => columnsFor(width, height), [width, height]);
}

export function DesktopFrame({ columns, player, children }: { columns: Columns; player: React.ReactNode; children: React.ReactNode }) {
  if (!desktop) return <>{children}</>;
  return (
    <Wide.Provider value={columns}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <ScreenSizeProvider>{children}</ScreenSizeProvider>
        </View>
        {columns.player ? (
          <View style={{ width: columns.player, overflow: 'hidden', borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(255,255,255,0.16)' }}>
            <ScreenSizeProvider>{player}</ScreenSizeProvider>
          </View>
        ) : null}
      </View>
    </Wide.Provider>
  );
}
