import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { authStorage } from "../services/authStorage";
import { authApi } from "../services/authApi";
import { userApi } from "../services/userApi";
import { apiError } from "../services/apiError";
import { onSessionUnauthorized } from "../services/api";
import { createAuthSession } from "../services/createAuthSession";
import { firebaseIdentity } from "../services/firebaseIdentity";
import { googleError } from "../services/googleAuth";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [session] = useState(() => createAuthSession({ storage: authStorage, authApi, userApi, normalizeError: apiError, googleIdentity: firebaseIdentity, normalizeGoogleError: googleError }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useEffect(() => {
    const unsubscribe = onSessionUnauthorized(session.unauthorized);
    session.initialize();
    return () => { unsubscribe(); session.dispose(); };
  }, [session]);
  return <AuthContext.Provider value={{ ...state, login: session.login, loginGoogle: session.loginGoogle, logout: session.logout, clearLocalSession: session.clearLocalSession, retryHydration: session.initialize, updateUser: session.updateUser }}>
    {children}
  </AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
