// The computer version (desktop/, Electron) runs the web build of this app and hands it a few things a web page does not
// have: a database, files, requests without the browser's cross-site limits. On a phone all of this is null/false.
import { Platform } from 'react-native';

export type DesktopBridge = {
  version: string;
  db: { exec(sql: string): void; all(sql: string, args: unknown[]): Record<string, unknown>[]; run(sql: string, args: unknown[]): { changes: number; lastInsertRowId: number } };
  // one short text that only this Windows account can open (the sign-in); set: false = this computer cannot lock it
  secret?: { get(): string; set(text: string): boolean };
  // Google in the ordinary browser; null = given up. error: what came back instead of a code, 'port' = the address is taken
  login?: { start(url: string): Promise<{ code: string; error: string } | null>; stop(): void };
  // paths are relative to the app's own folder ("document/..." or "cache/..."); nothing outside it can be reached
  fs: {
    stat(p: string): { dir: boolean; size: number } | null;
    list(p: string): { name: string; dir: boolean }[];
    mkdir(p: string): void;
    remove(p: string): void;
    read(p: string): Uint8Array;
    write(p: string, data: Uint8Array | string, append: boolean): void;
    copy(from: string, to: string): void;
    move(from: string, to: string): void;
  };
};

export const desktop: DesktopBridge | null = Platform.OS === 'web' ? ((globalThis as unknown as { katDesktop?: DesktopBridge }).katDesktop ?? null) : null;
// the app opened as an ordinary web page (previews only): no music, no saved data
export const plainWeb = Platform.OS === 'web' && !desktop;

export const FILES = 'kat://app/file/'; // where the shell serves the app's own files
export const isLocalFile = (uri: string) => uri.startsWith('file:') || uri.startsWith(FILES);
// a web address as the page may load it: through the shell, which adds what YouTube's servers need
export const viaShell = (uri: string) => (desktop && /^https:/.test(uri) ? `kat://app/net/${encodeURIComponent(uri)}` : uri);
