import * as SecureStore from "expo-secure-store";

const KEY = "patidestek_refresh";

/** Telefonda oturum, işletim sisteminin şifreli deposunda tutulur. */
export const sessionStore = {
  read: () => SecureStore.getItemAsync(KEY).catch(() => null),
  write: (token: string) => SecureStore.setItemAsync(KEY, token).catch(() => {}),
  clear: () => SecureStore.deleteItemAsync(KEY).catch(() => {}),
};
