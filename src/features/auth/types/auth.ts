import { User } from "@/features/users/types/users"

export interface Auth extends User {
  access_token: string;
  refresh_token: string;
}

export interface AuthResponse {
  data:Auth
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}


export interface LoginPayload {
  username?: string;
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  code: string;
  newPassword: string;
}
