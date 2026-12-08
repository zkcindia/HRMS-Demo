import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserRole } from '../types/hrms';
import {
  AuthRoleLabel,
  getRoleDashboardRoute,
  mapUserRoleToRoleLabel,
} from '../utils/rbacConfig';
import { apiRequest, refreshAccessToken, setAccessToken } from '../api/client';

export interface AuthUser {
  id: string;
  userId?: string;
  employeeId: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
  branchId?: string;
  role: AuthRoleLabel;
  hrmsRole: UserRole;
}

export interface AuthSession {
  isAuthenticated: boolean;
  user: AuthUser | null;
}

export type AuthScreen = 'login' | 'signup' | 'forgot-password' | 'reset-password';

interface SignUpPayload {
  fullName: string;
  employeeId: string;
  workEmail: string;
  phone: string;
  department: string;
  designation: string;
  role: 'Employee' | 'Manager' | 'HR Manager';
  password: string;
}

interface AuthResult {
  success: boolean;
  error?: string;
  user?: AuthUser;
  resetToken?: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isHydrating: boolean;
  user: AuthUser | null;
  authScreen: AuthScreen;
  setAuthScreen: (screen: AuthScreen) => void;
  login: (
    identifier: string,
    password: string,
    rememberMe: boolean
  ) => Promise<AuthResult>;
  registerUser: (payload: SignUpPayload) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  resetPasswordWithToken: (token: string, newPassword: string) => Promise<AuthResult>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<AuthResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface BackendAuthResponse {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession>({ isAuthenticated: false, user: null });
  const [isHydrating, setIsHydrating] = useState<boolean>(true);
  const [authScreen, setAuthScreenState] = useState<AuthScreen>(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/signup') return 'signup';
    if (path === '/forgot-password') return 'forgot-password';
    if (path === '/reset-password') return 'reset-password';
    return 'login';
  });

  // Restore active server session via HttpOnly refresh cookie + /api/v1/auth/me (never from localStorage)
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const token = await refreshAccessToken();
        if (!token) {
          if (active) setIsHydrating(false);
          return;
        }
        const meRes = await apiRequest<{ user: AuthUser }>('/api/v1/auth/me');
        if (active && meRes.ok && meRes.data?.user) {
          setSession({ isAuthenticated: true, user: meRes.data.user });
        } else {
          setAccessToken(null);
        }
      } finally {
        if (active) setIsHydrating(false);
      }
    };
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.replace(/\/+$/, '');
      if (!session.isAuthenticated) {
        if (path === '/signup') setAuthScreenState('signup');
        else if (path === '/forgot-password') setAuthScreenState('forgot-password');
        else if (path === '/reset-password') setAuthScreenState('reset-password');
        else setAuthScreenState('login');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [session.isAuthenticated]);

  // Immediately refresh active session role when an employee role changes
  useEffect(() => {
    const handleEmployeeRoleChanged = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          employeeId?: string;
          employeeCode?: string;
          email?: string;
          newRole?: UserRole;
        }>
      ).detail;
      if (!detail?.newRole) return;
      const nextRole = detail.newRole;
      const nextRoleLabel = mapUserRoleToRoleLabel(nextRole);

      const matchesIdentity = (u: { id: string; employeeId: string; email: string }) =>
        Boolean(
          (detail.employeeId && u.id.toLowerCase() === detail.employeeId.toLowerCase()) ||
            (detail.employeeId && u.employeeId.toLowerCase() === detail.employeeId.toLowerCase()) ||
            (detail.employeeCode && u.employeeId.toLowerCase() === detail.employeeCode.toLowerCase()) ||
            (detail.email && u.email.toLowerCase() === detail.email.toLowerCase())
        );

      setSession((prev) => {
        if (!prev.isAuthenticated || !prev.user || !matchesIdentity(prev.user)) {
          return prev;
        }
        return {
          isAuthenticated: true,
          user: {
            ...prev.user,
            hrmsRole: nextRole,
            role: nextRoleLabel,
          },
        };
      });
    };

    window.addEventListener('zkc-employee-role-changed', handleEmployeeRoleChanged);
    return () => window.removeEventListener('zkc-employee-role-changed', handleEmployeeRoleChanged);
  }, []);

  const setAuthScreen = (screen: AuthScreen) => {
    setAuthScreenState(screen);
    const targetPath =
      screen === 'signup'
        ? '/signup'
        : screen === 'forgot-password'
        ? '/forgot-password'
        : screen === 'reset-password'
        ? '/reset-password'
        : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  const login = async (
    identifier: string,
    password: string,
    _rememberMe: boolean
  ): Promise<AuthResult> => {
    const trimmedId = (identifier || '').trim();
    if (!trimmedId || !(password || '').trim()) {
      return {
        success: false,
        error: 'Email / Employee ID and password are both required.',
      };
    }

    const res = await apiRequest<BackendAuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: trimmedId, password },
      skipAuth: true,
    });

    if (!res.ok || !res.data?.accessToken || !res.data?.user) {
      return {
        success: false,
        error: !res.ok
          ? res.error
          : 'Invalid email / employee ID or password. Please verify your credentials.',
      };
    }

    setAccessToken(res.data.accessToken);
    const authUser = res.data.user;
    setSession({ isAuthenticated: true, user: authUser });

    const dashboardRoute = getRoleDashboardRoute(authUser.hrmsRole);
    if (window.location.pathname !== dashboardRoute) {
      window.history.pushState({}, '', dashboardRoute);
    }

    window.dispatchEvent(new Event('zkc-auth-login'));
    return { success: true, user: authUser };
  };

  const registerUser = async (payload: SignUpPayload): Promise<AuthResult> => {
    const res = await apiRequest<{ success: boolean }>('/api/v1/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    return { success: true };
  };

  const requestPasswordReset = async (email: string): Promise<AuthResult> => {
    const emailLower = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
      return { success: false, error: 'Please enter a valid work email address.' };
    }
    const res = await apiRequest<{ success: boolean; resetToken?: string }>(
      '/api/v1/auth/forgot-password',
      {
        method: 'POST',
        body: { email: emailLower },
        skipAuth: true,
      }
    );
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    return { success: true, resetToken: res.data?.resetToken };
  };

  const resetPasswordWithToken = async (
    token: string,
    newPassword: string
  ): Promise<AuthResult> => {
    const res = await apiRequest<{ success: boolean }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      skipAuth: true,
    });
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    return { success: true };
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<AuthResult> => {
    if (!session.isAuthenticated || !session.user) {
      return { success: false, error: 'Authentication required to change password.' };
    }
    const res = await apiRequest<{ success: boolean }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    if (!res.ok) {
      return { success: false, error: res.error };
    }
    return { success: true };
  };

  const logout = async (): Promise<void> => {
    await apiRequest('/api/v1/auth/logout', { method: 'POST', body: {} });
    setAccessToken(null);
    setSession({ isAuthenticated: false, user: null });
    setAuthScreenState('login');
    if (window.location.pathname !== '/login') {
      window.history.pushState({}, '', '/login');
    }
    window.dispatchEvent(new Event('zkc-auth-logout'));
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: session.isAuthenticated,
        isHydrating,
        user: session.user,
        authScreen,
        setAuthScreen,
        login,
        registerUser,
        requestPasswordReset,
        resetPasswordWithToken,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
