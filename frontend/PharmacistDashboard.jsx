import { useCallback, useEffect, useState } from 'react'
import { Toast } from 'radix-ui'
import { getDispensingSummary } from '../../api/pharmacyApi.js'
import {
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  HandHeart,
  LayoutDashboard,
  Package,
  History,
  Pill,
  RefreshCw,
} from 'lucide-react'
import DashboardLayout from '../../components/DashboardLayout.jsx'
import { MedicineInventoryPage } from './MedicineInventoryPage.jsx'
import StockMovementHistoryPage from './StockMovementHistoryPage.jsx'
import GiveMedicinePage from './GiveMedicinePage.jsx'
import PrescriptionLookup from './PrescriptionLookup.jsx'

const navigation = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'prescriptions', label: 'Billing', Icon: ClipboardList },
  { id: 'inventory', label: 'Medicine Inventory', Icon: Package },
  { id: 'stock-history', label: 'Stock Movement History', Icon: History },
  { id: 'give', label: 'Give Medicine', Icon: HandHeart },
]

const metrics = [
  {
    key: 'dispensing_transactions',
    label: 'Times medicine was given',
    Icon: ClipboardCheck,
    color: 'bg-[#075FBD] text-white',
  },
  {
    key: 'different_medicines_dispensed',
    label: 'Types of medicine given',
    Icon: Pill,
    color: 'bg-[#08BFB8] text-[#12383B]',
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

function PharmacyNotice({ message, warning = false }) {
  return (
    <Toast.Provider duration={5500}>
      <Toast.Root className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl ' +
        (warning ? 'border-orange-500 text-orange-950' : 'border-red-600 text-red-950')}>
        <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
        <Toast.Description className="flex-1">{message}</Toast.Description>
        <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
      </Toast.Root>
      <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
    </Toast.Provider>
  )
}

function summaryError(error) {
  if ([401, 419].includes(error.status)) return 'Please sign in again to see the pharmacy totals.'
  if (error.status === 403) return 'You do not have permission to view pharmacy totals.'
  if (error.status === 429) return 'Please wait a minute before refreshing.'
  return 'Could not load pharmacy totals. Check your connection and click Refresh counts.'
}

function PharmacyOverview() {
  const [date, setDate] = useState(clinicDate)
  const [attempt, setAttempt] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [snapshot, setSnapshot] = useState(null)
  const [request, setRequest] = useState(null)

  const requestKey = `${date}:${attempt}`
  const current = request?.key === requestKey ? request : null
  const visible = snapshot?.date === date ? snapshot : null
  const loading = Boolean(date) && online && (!current || current.state === 'slow')

  useEffect(() => {
    function updateConnection() {
      setOnline(navigator.onLine)
      if (navigator.onLine) setAttempt(previous => previous + 1)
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


    const slowTimer = window.setTimeout(() => {
      setRequest({ key: requestKey, state: 'slow' })
    }, 5000)

    async function loadSummary() {
      try {
        const body = await getDispensingSummary(date, controller.signal)
        const valid = metrics.every(({ key }) =>
          Number.isSafeInteger(body.summary?.[key]) && body.summary[key] >= 0,
        )

        if (body.date !== date || !valid) {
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
          if ([401, 403, 419].includes(error.status)) setSnapshot(null)
          setRequest({
            key: requestKey,
            state: 'error',
            message: summaryError(error),
          })
        }
      } finally {
        window.clearTimeout(slowTimer)
      }
    }

    loadSummary()

    return () => {
      controller.abort()
      window.clearTimeout(slowTimer)
    }
  }, [date, online, requestKey])

  return (
    <section aria-labelledby="pharmacy-overview-title">
      {online && current?.state === 'error' && (
        <PharmacyNotice key={requestKey} message={current.message} />
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="pharmacy-overview-title" className="text-2xl font-bold tracking-tight">
            Pharmacy overview
          </h1>
          {visible && (
            <p className="mt-1 text-sm text-slate-600">
              Clinic-wide activity · Updated {visible.updatedAt} Malawi time
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-sm font-medium">
            Clinic date
            <input
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value)
                setAttempt(previous => previous + 1)
              }}
              className={`mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 ${focusStyle}`}
            />
          </label>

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
        aria-label="Pharmacy dispensing totals for the selected date"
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
              {visible ? (
                visible.summary[key]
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
          Choose a clinic date to see medicine records.
        </p>
      ) : !online ? (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {visible
            ? 'You’re offline. The last loaded counts for this date are still visible. They will refresh when you reconnect.'
            : 'You’re offline. The counts for this date will load when you reconnect.'}
        </p>
      ) : current?.state === 'error' ? (
        <p className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <span>
            {current.message}
            {visible && ' The cards show the last successful refresh.'}
          </span>
        </p>
      ) : current?.state === 'slow' ? (
        <p role="status" className="mt-4 text-sm text-slate-600">
          Loading pharmacy totals…
        </p>
      ) : !loading && visible?.summary.dispensing_transactions === 0 ? (
        <p className="mt-4 rounded-lg bg-white p-4 text-sm text-slate-700">
          No medicine was given on this date. Choose another
          date to review activity.
        </p>
      ) : null}
    </section>
  )
}

export default function PharmacistDashboard({ account, onSignOut, signingOut, error }) {
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState('overview')
  const [warning, setWarning] = useState(0)

  const handleSaving = useCallback(value => {
    setSaving(value)
    if (!value) setWarning(0)
  }, [])

  function warnWhileSaving() {
    setWarning(previous => previous + 1)
  }

  return (
    <DashboardLayout
      account={account}
      onSignOut={saving ? warnWhileSaving : onSignOut}
      signingOut={signingOut}
      error={error}
      workspaceName="Pharmacy"
      workspaceIcon={Pill}
      navigation={navigation}
      activeSection={page}
      onNavigate={next => {
        if (saving) {
          warnWhileSaving()
          return
        }
        setPage(next)
      }}
    >
      {saving && warning > 0 && (
        <PharmacyNotice key={warning} warning message="Please wait while we save the medicine record." />
      )}
      {page === 'overview' ? (
        <PharmacyOverview />
      ) : page === 'stock-history' ? (
        <StockMovementHistoryPage onBack={() => setPage('overview')} />
      ) : page === 'inventory' ? (
        <MedicineInventoryPage onBack={() => setPage('overview')} />
      ) : page === 'give' ? (
        <GiveMedicinePage onBack={() => setPage('overview')} onSaving={handleSaving} />
      ) : (
        <PrescriptionLookup onBack={() => setPage('overview')} />
      )}
    </DashboardLayout>
  )
}