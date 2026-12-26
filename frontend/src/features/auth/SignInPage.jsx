import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { AdminDashboard } from '../admin/AdminDashboard.jsx'
import AttendantDashboard from '../attendant/AttendantDashboard.jsx'
import DoctorDashboard from '../doctors/DoctorDashboard.jsx'
import PharmacistDashboard from '../pharmacy/PharmacistDashboard.jsx'
import AccountantDashboard from '../accountant/AccountantDashboard.jsx'
import ReceptionistDashboard from '../reception/ReceptionistDashboard.jsx'
import { getSession, postStaffRequest } from '../../api/authApi.js'
import { PasswordInput } from '../../components/PasswordInput.jsx'
import { ChangePasswordPage } from './ChangePasswordPage.jsx'
import { PasswordChangedContext } from './PasswordChangedContext.js'

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#075FBD]'

const dashboards = new Map([
  ['ADMINISTRATOR', AdminDashboard],
  ['RECEPTIONIST', ReceptionistDashboard],
  ['HEALTH_CARE_ATTENDANT', AttendantDashboard],
  ['DOCTOR', DoctorDashboard],
  ['PHARMACIST', PharmacistDashboard],
  ['ACCOUNTANT', AccountantDashboard],
])

function errorMessage(error) {
  return error instanceof TypeError
    ? 'Could not reach ChikondiCare. Check your connection and try again.'
    : error.message
}

function ErrorNotice({ message, className = '' }) {
  return (
    <p
      role="alert"
      className={`flex items-start gap-2.5 rounded-lg bg-red-900 p-3 text-sm text-white ${className}`}
    >
      <span>{message}</span>
    </p>
  )
}


function Field({ name, label, type = 'text', autoComplete, error, onChange }) {
  const isPassword = type === 'password'
  const Input = isPassword ? PasswordInput : 'input'

  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>

      <Input
        id={name}
        name={name}
        {...(isPassword ? {} : { type })}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        required
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={`mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 outline-none focus:ring-2 ${
          error
            ? 'border-red-500 focus:ring-red-200'
            : 'border-slate-400 focus:border-[#075FBD] focus:ring-[#0878F5]/25'
        }`}
      />

      {error && (
        <p id={`${name}-error`} className="mt-1.5 text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  )
}

export const SignInPage = () => {
  const [account, setAccount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [passwordChangeRequired, setPasswordChangeRequired] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    async function restoreSession() {
      try {
        const currentAccount = await getSession(controller.signal)

        if (!controller.signal.aborted) {
          setAccount(currentAccount)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(errorMessage(error))
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    restoreSession()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!success) return

    const timer = setTimeout(() => setSuccess(''), 2000)
    return () => clearTimeout(timer)
  }, [success])

  function showFieldErrors(form, errors) {
    setFieldErrors(errors)
    const firstField = errors.username ? 'username' : 'password'

    requestAnimationFrame(() => {
      form.elements.namedItem(firstField)?.focus()
    })
  }

  function clearFieldError(event) {
    const { name } = event.currentTarget
    setFieldErrors((current) => ({ ...current, [name]: '' }))
  }

  async function handleSignIn(event) {
    event.preventDefault()
    if (busy || success) return

    const form = event.currentTarget
    const fields = new FormData(form)
    const username = String(fields.get('username') ?? '').trim()
    const password = String(fields.get('password') ?? '')

    setError('')
    setFieldErrors({})
    setPasswordChangeRequired(false)

    if (!username || !password) {
      showFieldErrors(form, {
        username: username ? '' : 'Enter your email address.',
        password: password ? '' : 'Enter your password.',
      })
      return
    }

    setBusy(true)

    try {
      const result = await postStaffRequest('/staff/login', { username, password })

      if (result?.must_change_password) {
        form.reset()
        setPasswordChangeRequired(true)
        return
      }

      const currentAccount = await getSession()

      if (!currentAccount) {
        throw new Error('The server could not confirm your session. Sign in again.')
      }

      form.reset()
      setAccount(currentAccount)
      setSuccess(`Signed in successfully`)
    } catch (error) {
      const errors = {
        username: error.fields?.username?.[0],
        password: error.fields?.password?.[0],
      }

      if (errors.username || errors.password) {
        showFieldErrors(form, errors)
      } else {
        setError(errorMessage(error))
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    if (busy) return

    setError('')
    setBusy(true)

    try {
      await postStaffRequest('/staff/logout')

      if (await getSession()) {
        throw new Error('Your session is still active. Try signing out again.')
      }

      setAccount(null)
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const showWorkspace = account !== null && !success
  const Dashboard = dashboards.get(account?.role_code)

  if (loading) {
    return (
      <main aria-busy="true" className="min-h-dvh bg-[#F4F7FB]">
        <p role="status" className="sr-only">Opening ChikondiCare…</p>
      </main>
    )
  }

  if (showWorkspace && Dashboard) {
    return (
      <PasswordChangedContext
        value={() => {
          setAccount(null)
          setSuccess('Password changed. Sign in with your new password.')
        }}
      >
        <Dashboard
          account={account}
          onSignOut={handleSignOut}
          signingOut={busy}
          error={error}
        />
      </PasswordChangedContext>
    )
  }

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center bg-[#17263B] px-4 py-8 text-[#17263B] sm:px-6">
      <img
        src="/images/clinic-sign-in.jpg"
        alt=""
        className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[#17263B]/45" />

      <section
        aria-labelledby="sign-in-title"
        className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/70 bg-white p-6 shadow-2xl backdrop-blur-sm sm:p-10"
      >
        <header className="mb-8 text-center">
          <img
            src="/images/chikondicare-logo.png"
            alt="ChikondiCare"
            width="64"
            height="64"
            className="mx-auto size-16 rounded-xl object-contain"
          />
          <h1 id="sign-in-title" className="mt-8 text-3xl font-bold tracking-tight">
            {showWorkspace ? 'Staff workspace' : 'Sign in'}
          </h1>
        </header>

        {showWorkspace ? (
          <div className="space-y-5 text-center">
            <p className="text-sm">
              Signed in as <strong>{account.username}</strong>.
            </p>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className={`rounded-lg border border-slate-400 bg-white/45 px-4 py-2.5 font-medium hover:bg-[#F4F7FB] disabled:opacity-60 ${focusStyle}`}
            >
              {busy ? 'Signing out…' : 'Sign out'}
            </button>

            {error && <ErrorNotice message={error} className="text-left" />}
          </div>
        ) : passwordChangeRequired ? (
          <ChangePasswordPage
            onChanged={() => {
              setPasswordChangeRequired(false)
              setSuccess('Password changed. Sign in with your new password.')
            }}
            onCancel={() => setPasswordChangeRequired(false)}
          />
        ) : (
          <form onSubmit={handleSignIn} noValidate className="space-y-5">
            <Field
              name="username"
              label="Email address"
              type="email"
              autoComplete="username"
              error={fieldErrors.username}
              onChange={clearFieldError}
            />

            <Field
              name="password"
              label="Password"
              type="password"
              autoComplete="current-password"
              error={fieldErrors.password}
              onChange={clearFieldError}
            />

            <button
              type="submit"
              disabled={busy || Boolean(success)}
              className={`w-full rounded-lg bg-[#075FBD] px-4 py-3 font-semibold text-white hover:bg-[#064D99] disabled:opacity-60 ${focusStyle}`}
            >
              {busy ? 'Signing in…' : 'Sign in'}
            </button>

            {error && <ErrorNotice message={error} />}

            {success && (
              <p
                role="status"
                className="flex items-start rounded-lg gap-2.5 bg-green-600 p-3 text-sm text-white "
              >
                <span>{success}</span>
              </p>
            )}
          </form>
        )}
      </section>
    </main>
  )
}