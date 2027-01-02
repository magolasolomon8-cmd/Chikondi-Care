import { useEffect, useState } from 'react'
import {
  FileBarChart,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CalendarX,
  CircleAlert,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  RefreshCw,
  Users,
} from 'lucide-react'
import DashboardLayout from '../../components/DashboardLayout.jsx'
import AppointmentConfirmationPage from '../appointments/AppointmentConfirmationPage.jsx'
import AppointmentsPage from '../appointments/AppointmentsPage.jsx'
import BookAppointmentPage from '../appointments/BookAppointmentPage.jsx'
import { ReportsPage } from '../reports/ReportsPage.jsx'

const navigation = [
  { id: 'dashboard', label: 'Overview', Icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', Icon: CalendarDays },
  { id: 'reports', label: 'Reports', Icon: FileBarChart },
]

const metrics = [
  { key: 'total', label: 'TOTAL APPOINTMENTS', Icon: CalendarDays, color: 'bg-[#075FBD] text-white font-bold' },
  { key: 'BOOKED', label: 'BOOKED', Icon: Clock, color: 'bg-[#08BFB8] text-white font-bold' },
  { key: 'CHECKED_IN', label: 'CHECKED IN', Icon: CalendarCheck, color: 'bg-[#8B73EF] text-white font-bold' },
  { key: 'COMPLETED', label: 'COMPLETED', Icon: ClipboardCheck, color: 'bg-[#fd550a] text-white font-bold' },
  { key: 'CANCELLED', label: 'CANCELLED', Icon: CalendarX, color: 'border border-slate-200 bg-[#0d1426] text-white font-bold' },
]

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

const primaryButton =
  `inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:opacity-60 ${focusStyle}`

const printLayoutStyle =
  'print:[&>div]:block print:[&>div]:min-h-0 print:[&>div]:bg-white print:[&>div>header]:hidden print:[&>div>div]:block print:[&>div>div>aside]:hidden print:[&>div>div>main]:p-0 print:[&>div>div>main>[role=alert]]:hidden'

function clinicDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

async function readCounts(date, signal, onPageLoaded) {
  const visits = new Map()
  let page = 1

  while (true) {
    const params = new URLSearchParams({ date, page: String(page) })
    const response = await fetch(`/staff/appointments?${params}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    })

    if (!response.ok) {
      const body = await response.json().catch(() => null)
      const error = new Error(
        response.status === 401
          ? 'Your session expired. Sign in again to view the schedule.'
          : response.status === 403
            ? 'Your account needs appointment-list access. Check your role in the account menu.'
            : body?.message || 'ChikondiCare could not load the appointment counts. Try refreshing.',
      )
      error.status = response.status
      throw error
    }

    const result = await response.json()

    if (
      !Array.isArray(result.data) ||
      Number(result.page) !== page ||
      typeof result.has_more !== 'boolean' ||
      (result.has_more && result.data.length === 0)
    ) {
      throw new Error('The appointment list returned an unexpected page. Refresh to try again.')
    }

    for (const visit of result.data) {
      if (!visit.appointment_date || visit.appointment_id == null || !visit.status) {
        throw new Error('An appointment is missing the details needed to calculate the counts.')
      }

      if (visit.appointment_date === date) {
        visits.set(String(visit.appointment_id), visit.status)
      }
    }

    onPageLoaded(page)
    if (!result.has_more) break
    page += 1
  }

  const counts = { total: visits.size, BOOKED: 0, CHECKED_IN: 0, COMPLETED: 0, CANCELLED: 0 }

  for (const status of visits.values()) {
    if (Object.hasOwn(counts, status) && status !== 'total') counts[status] += 1
  }

  return counts
}

function ReceptionOverview({ onBook }) {
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [slow, setSlow] = useState(false)
  const [pagesLoaded, setPagesLoaded] = useState(0)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)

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
    if (!online) {
      setLoading(false)
      setSlow(false)
      return
    }

    const controller = new AbortController()
    const date = clinicDate()

    setLoading(true)
    setSlow(false)
    setPagesLoaded(0)
    setError('')

    const timer = window.setTimeout(() => setSlow(true), 5000)

    async function load() {
      try {
        const counts = await readCounts(date, controller.signal, (page) => {
          if (!controller.signal.aborted) setPagesLoaded(page)
        })

        if (!controller.signal.aborted) {
          const time = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Africa/Blantyre',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date())

          setSnapshot({ counts, date, time })
        }
      } catch (error) {
        if (controller.signal.aborted) return

        if (error.status === 401 || error.status === 403) setSnapshot(null)
        setError(
          error instanceof TypeError
            ? 'Could not reach ChikondiCare. Check your connection and refresh.'
            : error.message,
        )
      } finally {
        window.clearTimeout(timer)
        if (!controller.signal.aborted) {
          setLoading(false)
          setSlow(false)
        }
      }
    }

    load()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [attempt, online])

  return (
    <section aria-labelledby="reception-overview-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="reception-overview-title" className="text-2xl font-bold tracking-tight">
            Reception overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Clinic appointments · {snapshot?.date ?? clinicDate()}
            {snapshot && ` · Updated ${snapshot.time} Malawi time`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || !online}
            onClick={() => setAttempt((current) => current + 1)}
            className={`inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#075FBD] disabled:opacity-60 ${focusStyle}`}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {loading ? 'Refreshing…' : 'Refresh counts'}
          </button>

          <button type="button" onClick={onBook} className={primaryButton}>
            <CalendarPlus aria-hidden="true" className="size-4" />
            Book Appointment
          </button>
        </div>
      </div>

      <dl
        aria-label="Clinic appointment counts"
        aria-busy={loading}
        className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        {metrics.map(({ key, label, Icon, color }) => (
          <div key={key} className={`min-w-0 rounded-2xl p-4 shadow-sm ${color}`}>
            <dt className="flex items-center gap-2 text-sm font-semibold">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-[#075FBD]">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              {label}
            </dt>
            <dd className="mt-3 text-3xl font-bold tabular-nums">
              {snapshot ? snapshot.counts[key] : loading ? (
                <>
                  <span aria-hidden="true" className="block h-8 w-12 rounded bg-current opacity-25 motion-safe:animate-pulse" />
                  <span className="sr-only">Loading count</span>
                </>
              ) : (
                <span aria-label="Count unavailable">—</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {!online ? (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {snapshot
            ? 'You’re offline. The last loaded counts are still visible. They will refresh when you reconnect.'
            : 'You’re offline. The counts will load when you reconnect.'}
        </p>
      ) : error ? (
        <p role="alert" className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <span>{error}{snapshot && ' The cards show the last successful refresh.'}</span>
        </p>
      ) : slow ? (
        <p role="status" className="mt-4 text-sm text-slate-600">
          {pagesLoaded
            ? `Loaded ${pagesLoaded} appointment ${pagesLoaded === 1 ? 'page' : 'pages'}. Checking the remaining appointments…`
            : 'Waiting for the appointment list. You can open Appointments from the sidebar.'}
        </p>
      ) : !loading && snapshot?.counts.total === 0 ? (
        <p className="mt-4 rounded-lg bg-white p-4 text-sm text-slate-700">
          No appointments are scheduled for this date. Use Book Appointment to add one.
        </p>
      ) : null}
    </section>
  )
}

export default function ReceptionistDashboard({ account, onSignOut, signingOut, error }) {
  const [activeScreen, setActiveScreen] = useState('dashboard')
  const [confirmationId, setConfirmationId] = useState(null)
  const [appointmentRefreshKey, setAppointmentRefreshKey] = useState(0)

  const activeSection = activeScreen === 'book-appointment' ? 'appointments' : activeScreen
  const viewingConfirmation = activeScreen === 'appointments' && confirmationId !== null

  function returnToAppointments() {
    setConfirmationId(null)
    setAppointmentRefreshKey((previous) => previous + 1)
  }

  function navigate(screen) {
    if (screen === 'appointments' && viewingConfirmation) {
      returnToAppointments()
      return
    }

    setConfirmationId(null)
    setActiveScreen(screen)
  }

  return (
    <div className={printLayoutStyle}>
      <DashboardLayout
        account={account}
        onSignOut={onSignOut}
        signingOut={signingOut}
        error={error}
        workspaceName="Reception"
        workspaceIcon={Users}
        navigation={navigation}
        activeSection={activeSection}
        onNavigate={navigate}
      >
        {activeScreen === 'book-appointment' ? (
          <BookAppointmentPage onBack={() => navigate('appointments')} />
        ) : activeScreen === 'appointments' ? (
          <>
            <div hidden={viewingConfirmation} className="print:hidden">
              <div className="mb-4 flex sm:justify-end">
                <button
                  type="button"
                  onClick={() => navigate('book-appointment')}
                  className={primaryButton}
                >
                  <CalendarPlus aria-hidden="true" className="size-4" />
                  Book Appointment
                </button>
              </div>

              <AppointmentsPage
                onViewConfirmation={setConfirmationId}
                refreshKey={appointmentRefreshKey}
              />
            </div>

            {viewingConfirmation && (
              <AppointmentConfirmationPage
                appointmentId={confirmationId}
                onBack={returnToAppointments}
              />
            )}
          </>
        ) : activeScreen === 'reports' ? (
          <ReportsPage account={account} />
        ) : (
          <ReceptionOverview onBook={() => navigate('book-appointment')} />
        )}
      </DashboardLayout>
    </div>
  )
}