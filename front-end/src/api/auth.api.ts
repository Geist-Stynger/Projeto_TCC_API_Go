import { apiClient } from './client';
import type { LoginPayload, LoginResponse } from '@/types/api';

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await apiClient.post<LoginResponse>('/usuarios/login', payload);
    return data;
  },
};
