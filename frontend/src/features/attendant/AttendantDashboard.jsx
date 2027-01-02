import { useEffect, useState } from 'react'
import {
  CircleAlert,
  ClipboardCheck,
  Clock,
  HeartPulse,
  LayoutDashboard,
  RefreshCw,
  UserPlus,
  Search,
} from 'lucide-react'
import DashboardLayout from '../../components/DashboardLayout.jsx'
import PatientRegistrationPage from './PatientRegistrationPage.jsx'
import PatientSearchPage from './PatientSearchPage.jsx'
import CheckInPage from './CheckInPage.jsx'

const navigation = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'patients', label: 'Find Patient', Icon: Search },
  { id: 'register', label: 'Register Patient', Icon: UserPlus },
  { id: 'check-in', label: 'Patient Check-in', Icon: ClipboardCheck },
]

const metrics = [
  {
    key: 'awaiting_check_in',
    label: 'AWAITING CHECK-IN',
    Icon: Clock,
    color: 'bg-[#075FBD] text-white font-bold',
  },
  {
    key: 'checked_in_that_day',
    label: 'VISITS CHECKED IN',
    Icon: ClipboardCheck,
    color: 'bg-[#08BFB8] text-white font-bold',
  },
]

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

function clinicDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const { year, month, day } = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  )

  return `${year}-${month}-${day}`
}

function AttendantOverview() {
  const [date, setDate] = useState(clinicDate)
  const [snapshot, setSnapshot] = useState(null)
  const [request, setRequest] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)

  const requestKey = `${date}:${attempt}`
  const currentRequest = request?.key === requestKey ? request : null
  const currentSnapshot = snapshot?.date === date ? snapshot : null
  const loading = Boolean(date) && online &&
    (!currentRequest || currentRequest.state === 'slow')
  const error = currentRequest?.state === 'error' ? currentRequest.message : ''

  useEffect(() => {
    function updateConnection() {
      setOnline(navigator.onLine)
    }

    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)

    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])

  useEffect(() => {
    if (!date || !online) return

    const controller = new AbortController()
    setRequest(null)

    const timer = window.setTimeout(() => {
      setRequest({ key: requestKey, state: 'slow' })
    }, 5000)

    async function loadSummary() {
      try {
        const query = new URLSearchParams({ date, page: '1' })
        const response = await fetch(`/staff/appointments/check-in-list?${query}`, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal,
        })

        if (response.status === 401 || response.status === 403) {
          if (!controller.signal.aborted) setSnapshot(null)

          throw new Error(
            response.status === 401
              ? 'Your session expired. Sign in again to view the counts.'
              : 'Your account needs check-in permission. Check your role in the account menu.',
          )
        }

        if (!response.ok) {
          throw new Error('ChikondiCare could not load the counts. Use Refresh counts to try again.')
        }

        const body = await response.json()
        const validSummary = metrics.every(({ key }) =>
          Number.isSafeInteger(body.summary?.[key]) && body.summary[key] >= 0,
        )

        if (body.date !== date || !validSummary) {
          throw new Error('The server returned an incomplete summary for this date. Try refreshing.')
        }

        if (!controller.signal.aborted) {
          const updatedAt = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Africa/Blantyre',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date())

          setSnapshot({ date, summary: body.summary, updatedAt })
          setRequest({ key: requestKey, state: 'success' })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setRequest({
            key: requestKey,
            state: 'error',
            message: error instanceof TypeError
              ? 'Could not reach ChikondiCare. Check your connection and refresh.'
              : error.message,
          })
        }
      } finally {
        window.clearTimeout(timer)
      }
    }

    loadSummary()

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [date, online, requestKey])

  return (
    <section aria-labelledby="attendant-overview-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {/* <div>
          <h1 id="attendant-overview-title" className="text-2xl font-bold tracking-tight">
            Attendant overview
          </h1>
          {currentSnapshot && (
            <p className="mt-1 text-sm text-slate-600">
              Updated {currentSnapshot.updatedAt} Malawi time
            </p>
          )}
        </div> */}

        <div className="flex flex-wrap items-end gap-2">
          
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={`mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 ${focusStyle}`}
            />

          <button
            type="button"
            disabled={!date || !online || loading}
            onClick={() => setAttempt((previous) => previous + 1)}
            className={`inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 disabled:opacity-60 ${focusStyle}`}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {loading ? 'Refreshing…' : 'Refresh counts'}
          </button>
        </div>
      </div>

      <dl
        aria-label="Clinic check-in counts for the selected date"
        aria-busy={loading}
        className="mt-5 grid gap-4 sm:grid-cols-2"
      >
        {metrics.map(({ key, label, Icon, color }) => (
          <div key={key} className={`rounded-2xl p-5 shadow-sm ${color}`}>
            <dt className="flex items-center gap-3 text-sm font-semibold">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-[#075FBD]">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              {label}
            </dt>

            <dd className="mt-3 text-3xl font-bold tabular-nums">
              {currentSnapshot ? (
                currentSnapshot.summary[key]
              ) : loading ? (
                <>
                  <span
                    aria-hidden="true"
                    className="block h-8 w-14 rounded bg-current opacity-25 motion-safe:animate-pulse"
                  />
                  <span className="sr-only">Loading count</span>
                </>
              ) : (
                <span aria-label="Count unavailable">—</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {!date ? (
        <p className="mt-4 text-sm text-slate-600">
          Choose a clinic date to view check-in counts.
        </p>
      ) : !online ? (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {currentSnapshot
            ? 'You’re offline. You can still read the last loaded counts for this date. They will refresh when you reconnect.'
            : 'You’re offline. The counts for this date will load when you reconnect.'}
        </p>
      ) : error ? (
        <p role="alert" className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <span>
            {error}
            {currentSnapshot && ' The cards show the last successful refresh.'}
          </span>
        </p>
      ) : currentRequest?.state === 'slow' ? (
        <p role="status" className="mt-4 text-sm text-slate-600">
          Still waiting for the clinic’s check-in summary.
        </p>
      ) : currentSnapshot?.summary.awaiting_check_in === 0 &&
          currentSnapshot.summary.checked_in_that_day === 0 ? (
        <p className="mt-4 rounded-lg bg-white p-4 text-sm text-slate-700">
          No visits are awaiting check-in or recorded as checked in for this date.
          Choose another date to review activity.
        </p>
      ) : null}
    </section>
  )
}

export default function AttendantDashboard({ account, onSignOut, signingOut, error }) {
  const [activeScreen, setActiveScreen] = useState('overview')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  function canLeave() {
    if (saving) {
      window.alert('Please wait while the patient record is being saved.')
      return false
    }
    return !dirty || window.confirm('Leave without saving? Your changes will be lost.')
  }

  function navigate(next) {
    if (next === activeScreen || !canLeave()) return
    setDirty(false)
    setActiveScreen(next)
  }

  return (
    <DashboardLayout
      account={account}
      onSignOut={() => { if (canLeave()) onSignOut() }}
      signingOut={signingOut}
      error={error}
      workspaceName="Health Care Attendant"
      workspaceIcon={HeartPulse}
      navigation={navigation}
      activeSection={activeScreen}
      onNavigate={navigate}
    >
      {activeScreen === 'overview' && <AttendantOverview />}
      {activeScreen === 'patients' && (
        <PatientSearchPage account={account} setDirty={setDirty} setSaving={setSaving}
          onBack={() => navigate('overview')} onRegister={() => navigate('register')} />
      )}
      {activeScreen === 'register' && (
        <PatientRegistrationPage onBack={() => navigate('overview')}
          setDirty={setDirty} setSaving={setSaving} />
      )}
      {activeScreen === 'check-in' && <CheckInPage />}
    </DashboardLayout>
  )
}