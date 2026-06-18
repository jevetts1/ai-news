export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignUpResult {
  session: AuthSession | null;
  message: string | null;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
