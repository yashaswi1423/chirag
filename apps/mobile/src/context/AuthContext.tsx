/**
 * Auth context — holds JWT token, user role, and userId in memory.
 * Token is NOT persisted across app restarts (demo-grade; real app would
 * use SecureStore for token too).
 */
import React, { createContext, useContext, useState, type ReactNode } from 'react';

interface AuthState {
  token:       string | null;
  role:        string | null;
  userId:      string | null;
  publicKeyId: string | null;
  username:    string | null;
}

interface AuthContextValue extends AuthState {
  setAuth: (state: AuthState) => void;
  clearAuth: () => void;
  isLoggedIn: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    token: null, role: null, userId: null, publicKeyId: null, username: null,
  });

  const setAuth = (s: AuthState) => setState(s);
  const clearAuth = () => setState({ token: null, role: null, userId: null, publicKeyId: null, username: null });

  return (
    <AuthContext.Provider value={{ ...state, setAuth, clearAuth, isLoggedIn: !!state.token }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
