import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { apiFetch, getCsrfToken, setCsrfToken } from '../../lib/apiClient'
import type { AuthUser, LoginResponse, MeResponse } from '../../types/auth'

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  dbConfigured: boolean
  authError: string | null
  login: (email: string, password: string, loginTab: 'admin' | 'student') => Promise<AuthUser>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [dbConfigured, setDbConfigured] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setAuthError(null)
    try {
      const res = await apiFetch<MeResponse>('/api/auth/me.php')
      setDbConfigured(res.db_configured)
      setCsrfToken(res.csrf_token)
      setUser(res.authenticated ? res.user : null)
    } catch (err) {
      setUser(null)
      setAuthError(err instanceof Error ? err.message : 'Could not verify login status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(
    async (
      email: string,
      password: string,
      loginTab: 'admin' | 'student',
    ): Promise<AuthUser> => {
      if (!getCsrfToken()) {
        const me = await apiFetch<MeResponse>('/api/auth/me.php')
        setCsrfToken(me.csrf_token)
      }
      const res = await apiFetch<LoginResponse>('/api/auth/login.php', {
        method: 'POST',
        body: JSON.stringify({ email, password, login_tab: loginTab }),
      })
      setCsrfToken(res.csrf_token)
      setUser(res.user)
      setDbConfigured(true)
      return res.user
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await apiFetch<{ ok: true }>('/api/auth/logout.php', { method: 'POST' })
    } finally {
      setCsrfToken(null)
      setUser(null)
      // Hydrate a fresh guest CSRF token cleanly
      void refresh()
    }
  }, [refresh])

  return (
    <AuthContext.Provider
      value={{ user, loading, dbConfigured, authError, login, logout, refresh }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
