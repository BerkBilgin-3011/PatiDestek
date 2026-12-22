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

  logout: clearSession,
};
