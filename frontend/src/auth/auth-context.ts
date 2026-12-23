import { createContext } from "react";
import type {
  AuthUser,
  ChangePasswordPayload,
  LoginPayload,
} from "../services/api";

export interface AuthContextValue {
  user: AuthUser | null;
  initializing: boolean;
  initializationError: string | null;
  login: (payload: LoginPayload) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (payload: ChangePasswordPayload) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
