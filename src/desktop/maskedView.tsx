// The masked view for the computer version: the library's own web version draws the mask instead of the content.
// Every mask of this app that matters here is a gradient, which CSS can do; with any other mask the content stays whole.
import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

type Point = { x: number; y: number } | [number, number];
type Gradient = { colors?: string[]; locations?: number[]; start?: Point; end?: Point };
const xy = (p: Point | undefined, d: [number, number]): [number, number] => (!p ? d : Array.isArray(p) ? p : [p.x, p.y]);

function cssMask(el: React.ReactElement | null | undefined): string | null {
  const p = (el?.props ?? {}) as Gradient & { children?: React.ReactNode };
  if (!p.colors) {
    const only = React.Children.count(p.children) === 1 ? React.Children.toArray(p.children)[0] : null;
    return React.isValidElement(only) ? cssMask(only as React.ReactElement) : null;
  }
  const a = xy(p.start, [0.5, 0]);
  const b = xy(p.end, [0.5, 1]);
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 90;
  const n = p.colors.length;
  return `linear-gradient(${angle.toFixed(1)}deg, ${p.colors.map((c, i) => `${c} ${((p.locations?.[i] ?? i / Math.max(1, n - 1)) * 100).toFixed(2)}%`).join(', ')})`;
}

export default function MaskedView({ maskElement, style, children, ...rest }: ViewProps & { maskElement: React.ReactElement }) {
  const mask = cssMask(maskElement);
  const css = mask ? ({ maskImage: mask, WebkitMaskImage: mask } as object) : null;
  return (
    <View {...rest} style={[StyleSheet.flatten(style), css as ViewProps['style']]}>
      {children}
    </View>
  );
}
