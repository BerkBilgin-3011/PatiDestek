const KEY = "patidestek_refresh";

/** Gizli pencere gibi depolamanın kapalı olduğu yerlerde oturum yalnızca sekme açıkken sürer. */
const attempt = <T,>(action: () => T, fallback: T): T => {
  try {
    return action();
  } catch {
    return fallback;
  }
};

/** Yalnızca yenileme anahtarı saklanır; şifre hiçbir zaman saklanmaz. */
export const sessionStore = {
  read: async () => attempt(() => window.localStorage.getItem(KEY), null),
  write: async (token: string) => attempt(() => window.localStorage.setItem(KEY, token), undefined),
  clear: async () => attempt(() => window.localStorage.removeItem(KEY), undefined),
};
