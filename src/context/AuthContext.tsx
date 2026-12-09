import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export interface AuthUser {
  id: string
  email: string
}

export interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  /** True after opening a "reset your password" link, until a new password is saved. */
  passwordRecovery: boolean
  signIn: (email: string, password: string) => Promise<void>
  /** Returns true when the user must confirm their email before signing in. */
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>
  signOut: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
}

const notReady = async () => {
  throw new Error('Supabase is not set up yet.')
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  passwordRecovery: false,
  signIn: notReady,
  signUp: notReady,
  signOut: notReady,
  sendPasswordReset: notReady,
  updatePassword: notReady,
})

/** Friendlier wording for the most common sign-in errors. */
function authMessage(error: { message: string }): string {
  const m = error.message
  if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Please try again.'
  if (/email not confirmed/i.test(m)) return 'Please confirm your email first — check your inbox for the link.'
  if (/user already registered/i.test(m)) return 'There is already an account with that email. Try signing in.'
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.'
  if (/failed to fetch|network/i.test(m)) return 'Can’t reach the server. Check your internet connection.'
  return m
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [passwordRecovery, setPasswordRecovery] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    const toUser = (u: { id: string; email?: string | null } | null | undefined): AuthUser | null =>
      u ? { id: u.id, email: u.email ?? '' } : null

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setUser(toUser(data.session?.user))
      setLoading(false)
    })

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setPasswordRecovery(false)
      // Only replace the user object when the person actually changes, so
      // hourly token refreshes don't reload everything.
      setUser((previous) => {
        const next = toUser(session?.user)
        if (previous?.id === next?.id && previous?.email === next?.email) return previous
        return next
      })
      setLoading(false)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const client = supabase
    if (!client) return { user: null, loading: false, passwordRecovery: false, signIn: notReady, signUp: notReady, signOut: notReady, sendPasswordReset: notReady, updatePassword: notReady }
    return {
      user,
      loading,
      passwordRecovery,
      async signIn(email, password) {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw new Error(authMessage(error))
      },
      async signUp(email, password) {
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/today` },
        })
        if (error) throw new Error(authMessage(error))
        return { needsConfirmation: !data.session }
      },
      async signOut() {
        const { error } = await client.auth.signOut()
        if (error) throw new Error(authMessage(error))
      },
      async sendPasswordReset(email) {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        })
        if (error) throw new Error(authMessage(error))
      },
      async updatePassword(password) {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw new Error(authMessage(error))
        setPasswordRecovery(false)
      },
    }
  }, [user, loading, passwordRecovery])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
