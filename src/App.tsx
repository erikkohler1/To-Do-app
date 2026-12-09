import { useEffect } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { BottomNav } from './components/BottomNav'
import { ReturnToTimer, TimerOverlay } from './components/TimerOverlay'
import { PageHeader, Spinner } from './components/ui'
import { buttonPrimary } from './components/styles'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { FocusProvider } from './context/FocusContext'
import { NowProvider } from './context/NowContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import { isSupabaseConfigured } from './lib/supabase'
import {
  ForgotPasswordScreen,
  LoginScreen,
  ResetPasswordScreen,
  SetupNeededScreen,
  SignUpScreen,
} from './screens/auth/AuthScreens'
import { CalendarScreen } from './screens/calendar/CalendarScreen'
import { FocusScreen } from './screens/FocusScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { TaskDetailScreen } from './screens/TaskDetailScreen'
import { TaskFormScreen } from './screens/TaskFormScreen'
import { TodayScreen } from './screens/TodayScreen'

function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <div className="p-6 text-center">
        <p className="mb-4 text-ink-muted">There’s nothing here.</p>
        <Link to="/today" className={buttonPrimary}>
          Go to Today
        </Link>
      </div>
    </>
  )
}

/** Screens that take the whole page (no bottom bar). */
const FULL_PAGE = /^\/(tasks\/new|tasks\/[^/]+\/edit|reset-password)\/?$/

export function Shell() {
  const location = useLocation()
  const navigate = useNavigate()
  const { passwordRecovery } = useAuth()
  const fullPage = FULL_PAGE.test(location.pathname)

  // Opening a "reset password" email link signs you in; send them to choose a new password.
  useEffect(() => {
    if (passwordRecovery && location.pathname !== '/reset-password') navigate('/reset-password', { replace: true })
  }, [passwordRecovery, location.pathname, navigate])

  // Each screen starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className={`pl-safe pr-safe ${fullPage ? '' : 'pb-[calc(env(safe-area-inset-bottom)+96px)]'}`}>
      <Routes>
        <Route path="/" element={<Navigate to="/today" replace />} />
        <Route path="/today" element={<TodayScreen />} />
        <Route path="/focus" element={<FocusScreen />} />
        <Route path="/calendar" element={<CalendarScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/tasks/new" element={<TaskFormScreen />} />
        <Route path="/tasks/:id" element={<TaskDetailScreen />} />
        <Route path="/tasks/:id/edit" element={<TaskFormScreen />} />
        <Route path="/reset-password" element={<ResetPasswordScreen />} />
        <Route path="/login" element={<Navigate to="/today" replace />} />
        <Route path="/signup" element={<Navigate to="/today" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/today" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!fullPage && <BottomNav />}
      <ReturnToTimer aboveNav={!fullPage} />
      <TimerOverlay />
    </div>
  )
}

function AppRoutes() {
  const { user, loading } = useAuth()
  if (!isSupabaseConfigured) return <SetupNeededScreen />
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner label="Starting" />
      </div>
    )
  }
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/signup" element={<SignUpScreen />} />
        <Route path="/forgot-password" element={<ForgotPasswordScreen />} />
        <Route path="/reset-password" element={<ResetPasswordScreen />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  return (
    <DataProvider userId={user.id}>
      <FocusProvider userId={user.id}>
        <Shell />
      </FocusProvider>
    </DataProvider>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <NowProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </NowProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
