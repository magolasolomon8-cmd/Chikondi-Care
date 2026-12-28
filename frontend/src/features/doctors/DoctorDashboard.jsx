import PatientListExport from './PatientListExport.jsx'
import { useEffect, useState } from 'react'
import {
  FileBarChart,
  FolderOpen,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  RefreshCw,
  Stethoscope,
} from 'lucide-react'
import DashboardLayout from '../../components/DashboardLayout.jsx'
import CompletedConsultationsPage from './CompletedConsultationsPage.jsx'
import ConsultationQueuePage from './ConsultationQueuePage.jsx'
import { PatientRecordsPage } from './PatientRecordsPage.jsx'
import { ReportsPage } from '../reports/ReportsPage.jsx'

const navigation = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'queue', label: 'Consultation Queue', Icon: ClipboardList },
  { id: 'completed', label: 'Completed Consultations', Icon: ClipboardCheck },
  { id: 'records', label: 'Patient Records', Icon: FolderOpen },
  { id: 'reports', label: 'Reports', Icon: FileBarChart },
]

async function readVisitList(url, signal) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  })

  if (!response.ok) {
    let message = 'ChikondiCare could not load the visit counts. Try refreshing.'

    if (response.status === 401) {
      message = 'Your session expired. Sign in again to view your counts.'
    } else if (response.status === 403) {
      message = 'Your account needs doctor access to view these counts. Check your role in the account menu.'
    }

    const error = new Error(message)
    error.status = response.status
    throw error
  }

  const result = await response.json()

  if (!Array.isArray(result.data) || typeof result.date !== 'string') {
    throw new Error('The server returned an unexpected visit list. Try refreshing.')
  }

  // Prefer an explicit total if the endpoint starts returning paginated data.
  const total = result.total ?? result.meta?.total
  if (Number.isSafeInteger(total) && total >= 0) {
    return { date: result.date, count: total }
  }

  if (
    result.has_more ||
    result.next_page_url ||
    result.links?.next ||
    result.last_page > 1 ||
    result.meta?.last_page > 1
  ) {
    throw new Error('The server returned a partial visit list. A full count is unavailable.')
  }

  return { date: result.date, count: result.data.length }
}

function StatCard({ title, count, Icon, color, loading }) {
  return (
    <div className={`flex min-h-32 items-center gap-4 rounded-2xl p-5 shadow-sm ${color}`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#075FBD]">
        <Icon aria-hidden="true" className="size-5" />
      </span>

      <dl>
        <dt className="text-sm font-medium">{title}</dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums">
          {count != null ? (
            count
          ) : loading ? (
            <>
              <span
                aria-hidden="true"
                className="block h-8 w-14 rounded bg-white/40 motion-safe:animate-pulse"
              />
              <span className="sr-only">Loading count</span>
            </>
          ) : (
            <span aria-label="Count unavailable">—</span>
          )}
        </dd>
      </dl>
    </div>
  )
}

function DoctorOverview({ username }) {
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [slow, setSlow] = useState(false)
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
    setLoading(true)
    setSlow(false)
    setError('')

    const timer = window.setTimeout(() => setSlow(true), 5000)

    async function loadCounts() {
      try {
        const queue = await readVisitList(
          '/staff/consultations/queue',
          controller.signal,
        )

        const params = new URLSearchParams({ date: queue.date })
        const completed = await readVisitList(
          `/staff/consultations/completed?${params}`,
          controller.signal,
        )

        if (completed.date !== queue.date) {
          throw new Error('The visit lists cover different dates. Refresh to load matching counts.')
        }

        if (!controller.signal.aborted) {
          setCounts({
            date: queue.date,
            waiting: queue.count,
            completed: completed.count,
            updatedAt: new Intl.DateTimeFormat('en-GB', {
              timeZone: 'Africa/Blantyre',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date()),
          })
        }
      } catch (error) {
        if (controller.signal.aborted) return

        if (error.status === 401 || error.status === 403) setCounts(null)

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

    loadCounts()

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [attempt, online])

  return (
    <section aria-labelledby="doctor-overview-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 id="doctor-overview-title" className="text-2xl font-bold tracking-tight">
            Doctor overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {username} · {counts?.date ?? 'Today in Malawi'}
            {counts && ` · Updated ${counts.updatedAt} Malawi time`}
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-3">
          <PatientListExport username={username} disabled={!online} />
          <button
            type="button"
            disabled={loading || !online}
            onClick={() => setAttempt((previous) => previous + 1)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {loading ? 'Refreshing…' : 'Refresh counts'}
          </button>
        </div>
      </div>

      <div aria-busy={loading} className="mt-5 grid gap-4 sm:grid-cols-2">
        <StatCard
          title="Patients waiting"
          count={counts?.waiting}
          Icon={ClipboardList}
          color="bg-[#075FBD] text-white"
          loading={loading}
        />
        <StatCard
          title="Consultations completed"
          count={counts?.completed}
          Icon={ClipboardCheck}
          color="bg-[#08BFB8] text-[#12383B]"
          loading={loading}
        />
      </div>

      {!online ? (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {counts
            ? 'You’re offline. The cards show the last loaded counts. They will refresh when you reconnect.'
            : 'You’re offline. The counts will load when you reconnect.'}
        </p>
      ) : error ? (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <span>
            {error}
            {counts && ' The cards show the last successful refresh.'}
          </span>
        </p>
      ) : slow ? (
        <p role="status" className="mt-4 text-sm text-slate-600">
          Still loading the visit counts. You can open the queue from the sidebar.
        </p>
      ) : null}
    </section>
  )
}

export default function DoctorDashboard({ account, onSignOut, signingOut, error }) {
  const [activeScreen, setActiveScreen] = useState('overview')

  return (
    <DashboardLayout
      account={account}
      onSignOut={onSignOut}
      signingOut={signingOut}
      error={error}
      workspaceName="Doctor"
      workspaceIcon={Stethoscope}
      navigation={navigation}
      activeSection={activeScreen}
      onNavigate={setActiveScreen}
    >
      {activeScreen === 'overview' && (
        <DoctorOverview key={account.username} username={account.username} />
      )}
      {activeScreen === 'queue' && <ConsultationQueuePage />}
      {activeScreen === 'completed' && <CompletedConsultationsPage />}
      {activeScreen === 'records' && <PatientRecordsPage />}
      {activeScreen === 'reports' && <ReportsPage account={account} />}
    </DashboardLayout>
  )
}