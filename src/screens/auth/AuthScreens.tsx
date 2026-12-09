import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { buttonPrimary, inputClass } from '../../components/styles'
import { useAuth } from '../../context/AuthContext'

function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas pb-[max(2.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <img src="/icons/icon-192.png" alt="" className="mb-4 h-16 w-16 rounded-2xl" width={64} height={64} />
          <h1 className="text-2xl font-normal text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        <div className="rounded-3xl bg-surface p-6">{children}</div>
      </div>
    </main>
  )
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-high-chip/15 px-3 py-2 text-sm text-high">
      {children}
    </p>
  )
}

function EmailField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="email" className="text-sm font-medium text-ink-muted">
        Email
      </label>
      <input
        id="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="off"
        required
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function PasswordField({
  value,
  onChange,
  autoComplete,
  label = 'Password',
  id = 'password',
}: {
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  label?: string
  id?: string
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={autoComplete === 'new-password' ? 8 : undefined}
          className={`${inputClass} pr-16`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-1 top-1/2 min-h-9 -translate-y-1/2 rounded-md px-2 text-xs font-medium text-accent"
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  )
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

export function LoginScreen() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) return setError('Please enter a valid email address.')
    if (!password) return setError('Please enter your password.')
    setBusy(true)
    setError('')
    try {
      await signIn(email, password)
      navigate('/today', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back to your tasks.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <EmailField value={email} onChange={setEmail} />
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={`${buttonPrimary} w-full`} disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <div className="flex flex-col items-center gap-3 pt-2 text-sm">
          <Link to="/forgot-password" className="text-accent hover:underline">
            Forgot password?
          </Link>
          <span className="text-ink-muted">
            New here?{' '}
            <Link to="/signup" className="font-medium text-accent hover:underline">
              Create an account
            </Link>
          </span>
        </div>
      </form>
    </AuthLayout>
  )
}

export function SignUpScreen() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) return setError('Please enter a valid email address.')
    if (password.length < 8) return setError('Use at least 8 characters for your password.')
    if (password !== confirm) return setError('The two passwords don’t match.')
    setBusy(true)
    setError('')
    try {
      const { needsConfirmation } = await signUp(email, password)
      if (needsConfirmation) setCheckEmail(true)
      else navigate('/today', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  if (checkEmail) {
    return (
      <AuthLayout title="Check your email">
        <div className="flex flex-col items-center gap-4 text-center">
          <Icon name="check" className="h-10 w-10 text-low" />
          <p className="text-ink">
            We sent a confirmation link to <strong>{email.trim()}</strong>. Open it, then come back here and sign in.
          </p>
          <p className="text-xs text-ink-muted">
            On iPhone the link opens in Safari. If you use the Home Screen app, just sign in there afterwards.
          </p>
          <Link to="/login" className={`${buttonPrimary} w-full`}>
            Go to sign in
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your account" subtitle="Your tasks, folders and focus history — private to you.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <EmailField value={email} onChange={setEmail} />
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordField
          id="password-confirm"
          label="Password again"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
        <p className="-mt-2 text-xs text-ink-subtle">At least 8 characters.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={`${buttonPrimary} w-full`} disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="pt-2 text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}

export function ForgotPasswordScreen() {
  const { sendPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) return setError('Please enter a valid email address.')
    setBusy(true)
    setError('')
    try {
      await sendPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Reset your password">
      {sent ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-ink">
            If there’s an account for <strong>{email.trim()}</strong>, a reset link is on its way. Open it to choose a
            new password.
          </p>
          <Link to="/login" className={`${buttonPrimary} w-full`}>
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-ink-muted">Enter your email and we’ll send you a link to set a new password.</p>
          <EmailField value={email} onChange={setEmail} />
          {error && <ErrorText>{error}</ErrorText>}
          <button type="submit" className={`${buttonPrimary} w-full`} disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
          <Link to="/login" className="text-center text-sm text-accent hover:underline">
            Back to sign in
          </Link>
        </form>
      )}
    </AuthLayout>
  )
}

/** Opened from the email link: the link signs you in, then you choose a new password. */
export function ResetPasswordScreen() {
  const { user, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user) {
    return (
      <AuthLayout title="Link expired">
        <div className="flex flex-col gap-4 text-center">
          <p className="text-ink">This reset link has expired or was already used. Please ask for a new one.</p>
          <Link to="/forgot-password" className={`${buttonPrimary} w-full`}>
            Send a new link
          </Link>
        </div>
      </AuthLayout>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters for your password.')
    if (password !== confirm) return setError('The two passwords don’t match.')
    setBusy(true)
    setError('')
    try {
      await updatePassword(password)
      navigate('/today', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Choose a new password" subtitle={user.email}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" label="New password" />
        <PasswordField
          id="password-confirm"
          label="New password again"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={`${buttonPrimary} w-full`} disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </AuthLayout>
  )
}

/** Shown when .env.local is missing, so a first-time setup isn't a blank page. */
export function SetupNeededScreen() {
  return (
    <AuthLayout title="Almost there" subtitle="The app isn’t connected to Supabase yet.">
      <ol className="list-decimal space-y-2 pl-5 text-sm text-ink">
        <li>
          Copy <code className="rounded bg-raised px-1">.env.example</code> to{' '}
          <code className="rounded bg-raised px-1">.env.local</code>.
        </li>
        <li>Paste in your Supabase project URL and anon (publishable) key.</li>
        <li>
          Stop and restart <code className="rounded bg-raised px-1">npm run dev</code>.
        </li>
      </ol>
      <p className="mt-4 text-xs text-ink-muted">
        On Vercel, add the same two values under Settings → Environment Variables and redeploy. README.md has the full
        steps.
      </p>
    </AuthLayout>
  )
}
