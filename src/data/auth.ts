// Bản cá nhân: không có tài khoản hay máy chủ. App luôn chạy ở chế độ "khách", dữ liệu nằm trong máy.
export type Session = { mode: 'guest' } | { mode: 'account'; id?: string; username: string; email: string };
type Current = Extract<Session, { mode: 'account' }>;

const GUEST: Session = { mode: 'guest' };

export function useSession(): Session {
  return GUEST;
}

export function currentAccount(): Current | null {
  return null;
}
