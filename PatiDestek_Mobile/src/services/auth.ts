import { apiRequest, setAccessToken } from './api';

export const authService = {
  login: async (email: string, password: string) => {
    const result = await apiRequest('/auth/login', 'POST', {
      email,
      password,
    });
    setAccessToken(result.access_token);
    return result;
  },

  getProfile: async () => {
    return apiRequest('/users/me');
  },

  setToken: (token: string) => {
    setAccessToken(token);
  },
};
