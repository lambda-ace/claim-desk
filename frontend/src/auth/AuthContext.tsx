import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  changePassword as changePasswordRequest,
  clearCsrfToken,
  createDemoSession,
  fetchCsrfToken,
  getCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  setUnauthorizedHandler,
  type AuthUser,
  type ChangePasswordPayload,
  type LoginPayload,
} from "../services/api";
import { AuthContext } from "./auth-context";
import i18n from "../i18n";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [initializationError, setInitializationError] = useState<
    string | null
  >(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearCsrfToken();
      setUser(null);
    });

    if (initializedRef.current) return;
    initializedRef.current = true;

    async function restoreSession() {
      try {
        const currentUser = await getCurrentUser();
        setUser(currentUser);
        await fetchCsrfToken();
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) {
          setInitializationError(
            error instanceof Error
              ? error.message
              : i18n.t("errors.restoreSession"),
          );
        }
      } finally {
        setInitializing(false);
      }
    }
    void restoreSession();
  }, []);

  async function login(payload: LoginPayload) {
    setInitializationError(null);
    const currentUser = await loginRequest(payload);
    setUser(currentUser);
    await fetchCsrfToken();
  }

  async function loginDemo() {
    setInitializationError(null);
    await createDemoSession();
    const currentUser = await getCurrentUser();
    setUser(currentUser);
    await fetchCsrfToken();
  }

  async function logout() {
    await logoutRequest();
    setUser(null);
  }

  async function changePassword(payload: ChangePasswordPayload) {
    await changePasswordRequest(payload);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        initializationError,
        login,
        loginDemo,
        logout,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
