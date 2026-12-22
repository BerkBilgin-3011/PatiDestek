import { apiRequest, clearSession, restoreSession, setSession } from "./api";

export const authService = {
  login: async (email: string, password: string) => {
    clearSession();
    const result = await apiRequest("/auth/login", "POST", { email, password });
    setSession(result.access_token, result.refresh_token);
    return result;
  },

  restore: restoreSession,

  getProfile: () => apiRequest("/users/me"),

  /** Sunucu eski oturumları kapatır ve bu cihaz için yenisini verir. */
  changePassword: async (current: string, next: string) => {
    const result = await apiRequest("/users/me/password", "POST", { current_password: current, new_password: next });
    setSession(result.access_token, result.refresh_token);
  },

  logout: clearSession,
};
