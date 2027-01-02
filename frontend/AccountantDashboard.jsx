import { getDailyPaymentSummary } from '../../api/accountantApi.js'
import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock,
  History,
  LayoutDashboard,
  Receipt,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Stethoscope,
  Wallet,
  WifiOff,
} from 'lucide-react'

import DashboardLayout from '../../components/DashboardLayout.jsx'
import PaymentCollectionPage from './PaymentCollectionPage.jsx'
import PaymentReconciliationForm from './PaymentReconciliationForm.jsx'
import PaymentTransactionHistoryPage from './PaymentTransactionHistoryPage.jsx'
import ReconciliationHistoryPage from './ReconciliationHistoryPage.jsx'

import FinancialReportsPage from './FinancialReportsPage.jsx'

import { ConsultationFeesPage } from './ConsultationFeesPage.jsx'

const navigation = [
  {
    id: 'overview',
    label: 'Overview',
    Icon: LayoutDashboard,
  },
  {
    id: 'payments',
    label: 'Payment Collection',
    Icon: CreditCard,
  },
  {
    id: 'transactions',
    label: 'Payment History',
    Icon: Receipt,
  },
  {
    id: 'history',
    label: 'Reconciliation History',
    Icon: History,
  },
  {
    id: 'financial',
    label: 'Financial Reports',
    Icon: TrendingUp,
  },
  {
    id: 'fees',
    label: 'Consultation Fees',
    Icon: Stethoscope,
  },
]

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

const statusStyles = {
  PENDING: {
    label: 'Pending',
    Icon: Clock,
    color: 'bg-orange-50 text-orange-800',
  },
  MATCHED: {
    label: 'Matched',
    Icon: CheckCircle2,
    color: 'bg-emerald-50 text-emerald-800',
  },
  SHORTAGE: {
    label: 'Shortage',
    Icon: TrendingDown,
    color: 'bg-red-50 text-red-800',
  },
  SURPLUS: {
    label: 'Surplus',
    Icon: TrendingUp,
    color: 'bg-violet-50 text-violet-800',
  },
  REVIEW_REQUIRED: {
    label: 'Review required',
    Icon: AlertTriangle,
    color: 'bg-amber-50 text-amber-800',
  },
}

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

function parseAmount(value) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value))

  if (!match) {
    throw new Error('The server returned an invalid payment amount.')
  }

  const whole = BigInt(match[2])
  const fraction = BigInt((match[3] ?? '').padEnd(2, '0'))
  const amount = whole * 100n + fraction

  return match[1] === '-' ? -amount : amount
}

function formatAmount(amount) {
  if (amount == null) return '\u2014'

  const negative = amount < 0n
  const absolute = negative ? -amount : amount

  const kwacha = (absolute / 100n).toLocaleString('en-GB')
  const fraction = String(absolute % 100n).padStart(2, '0')

  return `${negative ? '-' : ''}MWK ${kwacha}.${fraction}`
}

function StatusBadge({ status }) {
  const { label, Icon, color } = statusStyles[status]

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${color}`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  )
}

function StatCard({
  label,
  value,
  Icon,
  color,
  iconColor,
  loading,
}) {
  return (
    <div
      className={`relative flex min-h-32 items-center gap-4 overflow-hidden rounded-2xl p-5 shadow-sm ${color}`}
    >
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-full bg-white ${iconColor}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>

      <div className="relative z-10 min-w-0">
        <dt className="text-sm font-medium">
          {label}
        </dt>

        <dd className="mt-2 break-words text-xl font-bold tabular-nums xl:text-2xl">
          {value != null ? (
            value
          ) : loading ? (
            <>
              <span
                aria-hidden="true"
                className="block h-7 w-20 rounded bg-current opacity-25 motion-safe:animate-pulse"
              />
              <span className="sr-only">Loading total</span>
            </>
          ) : (
            '\u2014'
          )}
        </dd>
      </div>

      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 -bottom-4 size-24 opacity-10"
      />
    </div>
  )
}

function PaymentTableSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-5 space-y-4 motion-safe:animate-pulse"
    >
      <div className="h-10 rounded-lg bg-slate-100" />

      {[1, 2, 3].map((row) => (
        <div key={row} className="grid grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((column) => (
            <div
              key={column}
              className="h-5 rounded bg-slate-100"
            />
          ))}
        </div>
      ))}
    </div>
  )
}

function prepareReport(body, date) {
  if (body.business_date !== date || !Array.isArray(body.data)) {
    throw new Error('The server returned an unexpected payment report.')
  }

  let paymentCount = 0
  let totalAmount = 0n
  let reconciledCount = 0
  let pendingCount = 0

  const rows = body.data.map((row) => {
    if (
      typeof row.payment_method !== 'string' ||
      !Number.isSafeInteger(row.payment_count) ||
      row.payment_count < 0 ||
      typeof row.is_reconciled !== 'boolean' ||
      !Object.hasOwn(statusStyles, row.reconciliation_status)
    ) {
      throw new Error('The payment report contains incomplete information.')
    }

    const reconciled = row.is_reconciled
    const status = row.reconciliation_status

    if (reconciled === (status === 'PENDING')) {
      throw new Error('The reconciliation status is inconsistent. Refresh the report.')
    }

    const expected = parseAmount(row.expected_amount)

    const actual = reconciled
      ? parseAmount(row.actual_amount)
      : null

    const difference = reconciled
      ? parseAmount(row.difference)
      : null

    const originalExpected = reconciled
      ? parseAmount(row.reconciled_expected_amount)
      : null

    paymentCount += row.payment_count
    totalAmount += expected

    if (reconciled) {
      reconciledCount += 1
    } else {
      pendingCount += 1
    }

    return {
      method: row.payment_method,
      count: row.payment_count,
      expected,
      actual,
      difference,
      originalExpected,
      status,
      reconciled,
      reconciliationId: row.reconciliation_id,
      reconciledAt: row.reconciled_at,
    }
  })

  return {
    date,
    paymentCount,
    totalAmount,
    reconciledCount,
    pendingCount,
    rows,
    updatedAt: new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Blantyre',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()),
  }
}

export default function AccountantDashboard({
  account,
  onSignOut,
  signingOut,
  error,
}) {
  const [collecting, setCollecting] = useState(false)
  const [screen, setScreen] = useState('overview')
  const [date, setDate] = useState(clinicDate)
  const [attempt, setAttempt] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [snapshot, setSnapshot] = useState(null)
  const [request, setRequest] = useState(null)
  const [selectedRow, setSelectedRow] = useState(null)

  const requestKey = `${date}:${attempt}`
  const current = request?.key === requestKey ? request : null
  const visible = snapshot?.date === date ? snapshot : null

  const formOpen = selectedRow !== null

  const loading =
    Boolean(date) &&
    online &&
    !formOpen &&
    (!current || current.state === 'slow')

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
    if (screen !== 'overview' || !date || !online || formOpen) return

    const controller = new AbortController()

    const timer = window.setTimeout(() => {
      setRequest({
        key: requestKey,
        state: 'slow',
      })
    }, 5000)

    async function loadPayments() {
      try {
        const body = await getDailyPaymentSummary(date, controller.signal)
        const report = prepareReport(body, date)

        if (!controller.signal.aborted) {
          setSnapshot(report)

          setRequest({
            key: requestKey,
            state: 'success',
          })
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          if ([401, 403, 419].includes(cause.status)) {
            setSnapshot(null)
          }
          setRequest({
            key: requestKey,
            state: 'error',
            message:
              cause instanceof TypeError
                ? 'Could not reach ChikondiCare. Check your connection and try again.'
                : cause.message,
          })
        }
      } finally {
        window.clearTimeout(timer)
      }
    }

    loadPayments()

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [date, online, requestKey, formOpen, screen])

  function refreshPayments() {
    setAttempt((previous) => previous + 1)
  }

  function navigate(next) {
    if (!navigation.some(({ id }) => id === next)) return
    if (collecting && next !== screen) {
      window.alert('Please wait for payment confirmation before leaving this screen.')
      return
    }

    if (next !== screen) {
      if (formOpen) {
        window.alert('Save or close the open reconciliation before changing screens. Your entries are still in the form.')
        return
      }

      if (next === 'overview') refreshPayments()
      setScreen(next)
    }

    requestAnimationFrame(() => {
      const title = document.getElementById(
        next === 'payments'
          ? 'collection-title'
          : next === 'transactions'
            ? 'transactions-title'
             : next === 'history' ? 'history-title'
              : next === 'financial' ? 'financial-title' : next === 'fees' ? 'fees-title' : 'accounts-title',
      )
      if (title) {
        title.tabIndex = -1
        title.focus()
      }
    })
  }

  function closeReconciliation() {
    setSelectedRow(null)
    refreshPayments()
  }

  return (
    <DashboardLayout
      account={account}
      onSignOut={onSignOut}
      signingOut={signingOut}
      error={error}
      workspaceName="Accounts"
      workspaceIcon={Wallet}
      navigation={navigation}
      activeSection={screen}
      onNavigate={navigate}
    >
      {screen === 'payments' ? (
        <PaymentCollectionPage
          onBack={() => navigate('overview')}
          onBusy={setCollecting}
        />
      ) : screen === 'transactions' ? (
        <PaymentTransactionHistoryPage onBack={() => navigate('overview')} />
      ) : screen === 'fees' ? (
        <ConsultationFeesPage onBack={() => navigate('overview')} />
      ) : screen === 'financial' ? (
        <FinancialReportsPage onBack={() => navigate('overview')} />
      ) : screen === 'history' ? (
        <ReconciliationHistoryPage onBack={() => navigate('overview')} />
      ) : (
        <section aria-labelledby="accounts-title">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1
                id="accounts-title"
                tabIndex={-1}
                className="text-2xl font-bold tracking-tight"
              >
                Accountant overview
              </h1>

              {visible && (
                <p className="mt-1 text-sm text-slate-600">
                  Updated {visible.updatedAt} Malawi time
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <label className="block text-sm font-medium">
                Business date

                <input
                  type="date"
                  value={date}
                  disabled={formOpen}
                  onChange={(event) => setDate(event.target.value)}
                  className={`mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-60 ${focusStyle}`}
                />
              </label>

              <button
                type="button"
                disabled={!date || !online || loading || formOpen}
                onClick={refreshPayments}
                className={`inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 disabled:opacity-60 ${focusStyle}`}
              >
                <RefreshCw
                  aria-hidden="true"
                  className="size-4"
                />

                {loading ? 'Refreshing...' : 'Refresh totals'}
              </button>
            </div>
          </div>

          {/* Dashboard statistics */}

          <dl
            aria-label="Daily payment statistics"
            aria-busy={loading}
            className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              label="Payments received"
              Icon={Receipt}
              color="bg-[#075FBD] text-white"
              iconColor="text-[#075FBD]"
              value={visible?.paymentCount}
              loading={loading}
            />

            <StatCard
              label="Total received"
              Icon={Banknote}
              color="bg-[#08BFB8] text-[#12383B]"
              iconColor="text-teal-700"
              value={
                visible
                  ? formatAmount(visible.totalAmount)
                  : null
              }
              loading={loading}
            />

            <StatCard
              label="Methods reconciled"
              Icon={ClipboardCheck}
              color="bg-[#8B73EF] text-[#171232]"
              iconColor="text-violet-700"
              value={visible?.reconciledCount}
              loading={loading}
            />

            <StatCard
              label="Methods pending"
              Icon={Clock}
              color="bg-[#FFAA83] text-[#482719]"
              iconColor="text-orange-700"
              value={visible?.pendingCount}
              loading={loading}
            />
          </dl>

          {/* Feedback states */}

          {!date ? (
            <p className="mt-5 rounded-xl bg-white p-4 text-sm text-slate-600">
              Choose a business date to view payment records.
            </p>
          ) : !online ? (
            <div
              role="status"
              className="mt-5 flex items-start gap-3 rounded-xl border-l-4 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950"
            >
              <WifiOff className="size-5 shrink-0" />

              <div>
                <strong>You're offline</strong>

                <p className="mt-1">
                  {visible
                    ? 'You can still view the last loaded payment totals. Reconnect to record reconciliations.'
                    : 'Reconnect to load the payment report.'}
                </p>
              </div>
            </div>
          ) : current?.state === 'error' ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-xl border-l-4 border-red-600 bg-red-50 p-4 text-sm text-red-950"
            >
              <CircleAlert className="size-5 shrink-0" />

              <div>
                <strong>Unable to load payments</strong>

                <p className="mt-1">
                  {current.message}
                </p>

                {visible && (
                  <p className="mt-1">
                    The figures shown are from the last successful refresh.
                  </p>
                )}

                <button
                  type="button"
                  onClick={refreshPayments}
                  className="mt-2 font-semibold underline"
                >
                  Try again
                </button>
              </div>
            </div>
          ) : current?.state === 'slow' ? (
            <p
              role="status"
              className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-950"
            >
              Still waiting for the daily payment report.
              {visible && ' You can continue reviewing the previous totals.'}
            </p>
          ) : null}

          {/* Payment records */}

          {(visible || loading) && (
            <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold">
                Payments by method
              </h2>

              {loading && !visible ? (
                <>
                  <p role="status" className="sr-only">
                    Loading payment records...
                  </p>

                  <PaymentTableSkeleton />
                </>
              ) : visible?.rows.length === 0 ? (
                <div className="flex flex-col items-center py-12 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-blue-50">
                    <Receipt className="size-7 text-[#075FBD]" />
                  </span>

                  <h3 className="mt-4 font-semibold">
                    No payments recorded
                  </h3>

                  <p className="mt-2 text-sm text-slate-600">
                    No payments were received on this business date.
                    Choose another date to review collections.
                  </p>
                </div>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-[#F4F7FB]">
                      <tr>
                        <th className="px-4 py-4 font-semibold">
                          Method
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Payments
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Expected
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Actual
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Difference
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Status
                        </th>

                        <th className="px-4 py-4 font-semibold">
                          Action
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {visible?.rows.map((row) => (
                        <tr
                          key={row.method}
                          className="hover:bg-slate-50"
                        >
                          <th
                            scope="row"
                            className="whitespace-nowrap px-4 py-5 font-medium"
                          >
                            {row.method.replaceAll('_', ' ')}
                          </th>

                          <td className="px-4 py-5 tabular-nums">
                            {row.count}
                          </td>

                          <td className="whitespace-nowrap px-4 py-5 tabular-nums">
                            {formatAmount(row.expected)}

                            {row.status === 'REVIEW_REQUIRED' && (
                              <p className="mt-1 text-xs text-amber-800">
                                At reconciliation:
                                {' '}
                                {formatAmount(row.originalExpected)}
                              </p>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-5 tabular-nums">
                            {formatAmount(row.actual)}
                          </td>

                          <td
                            className={`whitespace-nowrap px-4 py-5 font-medium tabular-nums ${
                              row.difference === null
                                ? 'text-slate-500'
                                : row.difference < 0n
                                  ? 'text-red-700'
                                  : row.difference > 0n
                                    ? 'text-violet-700'
                                    : 'text-emerald-700'
                            }`}
                          >
                            {formatAmount(row.difference)}

                            {row.status === 'REVIEW_REQUIRED' && (
                              <p className="mt-1 text-xs text-slate-600">
                                At reconciliation
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-5">
                            <StatusBadge status={row.status} />
                          </td>

                          <td className="px-4 py-5">
                            {row.reconciled ? (
                              <div>
                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600">
                                  <ClipboardCheck
                                    aria-hidden="true"
                                    className="size-4"
                                  />

                                  Reconciled
                                </span>

                                <p className="mt-1 whitespace-nowrap text-xs text-slate-500">
                                  #{row.reconciliationId}
                                </p>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={
                                  !online ||
                                  current?.state !== 'success' ||
                                  formOpen
                                }
                                onClick={() => setSelectedRow(row)}
                                className={`inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-3 py-2 font-semibold text-white hover:bg-[#064D99] disabled:opacity-50 ${focusStyle}`}
                              >
                                <ClipboardCheck
                                  aria-hidden="true"
                                  className="size-4"
                                />

                                Reconcile
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Reconciliation form */}

          {selectedRow && (
            <fieldset disabled={!online} className="min-w-0">
              <PaymentReconciliationForm
                key={`${date}:${selectedRow.method}`}
                businessDate={date}
                paymentMethod={selectedRow.method}
                expectedAmount={formatAmount(selectedRow.expected)}
                onClose={closeReconciliation}
              />
            </fieldset>
          )}
        </section>
      )}
    </DashboardLayout>
  )
}