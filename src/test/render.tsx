import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'
import { DataContext, type DataContextValue } from '../context/DataContext'
import { FocusContext, type FocusContextValue } from '../context/FocusContext'
import { NowProvider } from '../context/NowContext'
import { ToastProvider } from '../context/ToastContext'
import { DEFAULT_PREFS } from '../lib/focus/prefs'
import { NOW } from './fixtures'

export function mockData(overrides: Partial<DataContextValue> = {}): DataContextValue {
  return {
    status: 'ready',
    error: null,
    folders: [],
    tasks: [],
    focusTotals: {},
    refresh: vi.fn(async () => {}),
    refreshFocusTotals: vi.fn(async () => {}),
    createTask: vi.fn(async (input) => ({ ...input, id: 'new', completed_at: null, created_at: '', updated_at: '', files: [] })),
    updateTask: vi.fn(async (id, input) => ({ ...input, id, completed_at: null, created_at: '', updated_at: '', files: [] })),
    setTaskCompleted: vi.fn(async () => ({ nextDate: null })),
    deleteTask: vi.fn(async () => {}),
    createFolder: vi.fn(async (category, parentId, name) => ({ id: 'f-new', category, parent_id: parentId, name, created_at: '' })),
    renameFolder: vi.fn(async () => {}),
    moveFolder: vi.fn(async () => {}),
    deleteFolder: vi.fn(async () => {}),
    getSignedUrls: vi.fn(async () => ({})),
    ...overrides,
  }
}

export function mockFocus(overrides: Partial<FocusContextValue> = {}): FocusContextValue {
  return {
    session: null,
    summary: null,
    background: 'mountains',
    overlayOpen: false,
    prefs: DEFAULT_PREFS,
    setPrefs: vi.fn(),
    pending: [],
    historyVersion: 0,
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    skipBreak: vi.fn(),
    extend: vi.fn(),
    end: vi.fn(),
    openOverlay: vi.fn(),
    closeOverlay: vi.fn(),
    dismissSummary: vi.fn(),
    focusedSecondsFor: () => 0,
    deleteSession: vi.fn(async () => {}),
    ...overrides,
  }
}

export function mockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: { id: 'user-1', email: 'me@example.com' },
    loading: false,
    passwordRecovery: false,
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => ({ needsConfirmation: true })),
    signOut: vi.fn(async () => {}),
    sendPasswordReset: vi.fn(async () => {}),
    updatePassword: vi.fn(async () => {}),
    ...overrides,
  }
}

/** Renders a screen with fake data, a fixed "now" and a router. */
export function renderScreen(
  ui: ReactElement,
  {
    data = mockData(),
    focus = mockFocus(),
    auth = mockAuth(),
    route = '/',
    path = '*',
    now = NOW,
  }: {
    data?: DataContextValue
    focus?: FocusContextValue
    auth?: AuthContextValue
    route?: string
    path?: string
    now?: Date
  } = {},
) {
  const result = render(
    <ToastProvider>
      <NowProvider fixedNow={now}>
        <AuthContext.Provider value={auth}>
          <DataContext.Provider value={data}>
            <FocusContext.Provider value={focus}>
              <MemoryRouter initialEntries={[route]}>
                <Routes>
                  <Route path={path} element={ui} />
                </Routes>
              </MemoryRouter>
            </FocusContext.Provider>
          </DataContext.Provider>
        </AuthContext.Provider>
      </NowProvider>
    </ToastProvider>,
  )
  return { ...result, data, focus, auth }
}
