import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { authStorage } from "../services/authStorage";
import { authApi } from "../services/authApi";
import { userApi } from "../services/userApi";
import { apiError } from "../services/apiError";
import { onSessionUnauthorized } from "../services/api";
import { createAuthSession } from "../services/createAuthSession";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [session] = useState(() => createAuthSession({ storage: authStorage, authApi, userApi, normalizeError: apiError }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useEffect(() => {
    const unsubscribe = onSessionUnauthorized(session.unauthorized);
    session.initialize();
    return () => { unsubscribe(); session.dispose(); };
  }, [session]);
  return <AuthContext.Provider value={{ ...state, login: session.login, logout: session.logout, clearLocalSession: session.clearLocalSession, retryHydration: session.initialize }}>
    {children}
  </AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
