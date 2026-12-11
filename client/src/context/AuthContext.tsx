import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getOrgToken, setOrgToken } from '../lib/api';
import { Organization } from '../types';

interface AuthContextValue {
  org: Organization | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (formData: FormData) => Promise<void>;
  logout: () => Promise<void>;
  refreshOrg: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [org, setOrg] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshOrg = useCallback(async () => {
    const token = getOrgToken();
    if (!token) {
      setOrg(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ organization: Organization }>('/api/auth/me', {
        authMode: 'org',
      });
      setOrg(res.organization);
    } catch {
      setOrgToken(null);
      setOrg(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshOrg();
  }, [refreshOrg]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; organization: Organization }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      authMode: 'none',
    });
    setOrgToken(res.token);
    setOrg(res.organization);
  };

  const register = async (formData: FormData) => {
    const res = await apiRequest<{ token: string; organization: Organization }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: formData,
        authMode: 'none',
      }
    );
    setOrgToken(res.token);
    setOrg(res.organization);
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', authMode: 'org' });
    } catch {
      // Ignore network errors on logout
    }
    setOrgToken(null);
    setOrg(null);
  };

  return (
    <AuthContext.Provider value={{ org, loading, login, register, logout, refreshOrg }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
