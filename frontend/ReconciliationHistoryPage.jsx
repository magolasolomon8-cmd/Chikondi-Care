import { useEffect, useState } from 'react'
import {
  ArrowLeft, Banknote, Calculator, CheckCircle2, ClipboardList, RefreshCw,
} from 'lucide-react'
import { getReconciliationHistory } from '../../api/accountantApi.js'

const panel = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#075FBD] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40'
const badges = {
  MATCHED: 'bg-teal-50 text-teal-800',
  SHORTAGE: 'bg-red-50 text-red-800',
  SURPLUS: 'bg-amber-50 text-amber-900',
}
const methods = { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', MOBILE_MONEY: 'Mobile money' }

function initialRange() {
  const to = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  return { from: to.slice(0, 8) + '01', to }
}

// Keep all arithmetic in hundredths of a kwacha.
function cents(value) {
  if (typeof value !== 'string' || !/^-?\d+\.\d{2}$/.test(value)) {
    throw new Error('Invalid amount')
  }
  return BigInt(value.replace('.', ''))
}

function money(value) {
  const amount = value < 0n ? -value : value
  return (value < 0n ? '−' : '') + (amount / 100n).toLocaleString('en-US') +
    '.' + String(amount % 100n).padStart(2, '0')
}

function prepare(response, page) {
  if (response.page !== page || typeof response.has_more !== 'boolean' ||
      !Array.isArray(response.data)) throw new Error('Invalid history response')

  let expected = 0n
  let actual = 0n
  let matched = 0
  const rows = response.data.map(row => {
    const due = cents(row.expected_amount)
    const counted = cents(row.actual_amount)
    const delta = counted - due
    const status = delta === 0n ? 'MATCHED' : delta < 0n ? 'SHORTAGE' : 'SURPLUS'
    if (status !== row.reconciliation_status || delta !== cents(row.difference)) {
      throw new Error('Inconsistent reconciliation')
    }
    expected += due
    actual += counted
    if (delta === 0n) matched += 1
    return { ...row, due, counted, delta, status }
  })
  return { rows, expected, actual, matched, more: response.has_more }
}

function Results({ from, to, page, go }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await getReconciliationHistory({ from, to, page }, controller.signal)
        if (!controller.signal.aborted) setReport(prepare(response, page))
      } catch (err) {
        if (controller.signal.aborted) return
        const messages = {
          401: 'Your session ended. Sign in again.',
          403: 'You do not have permission to view reconciliation history.',
          422: 'Check the date range and page number.',
        }
        setError(messages[err.status] || 'Could not load or verify the reconciliation records.')
      }
    }
    load()
    return () => controller.abort()
  }, [from, to, page])

  if (error) return (
    <div role="alert" className={panel + ' flex flex-wrap items-center gap-3 text-red-800'}>
      {error}
      <button type="button" className={button} onClick={() => go(page)}>Retry</button>
      {page > 1 && <button type="button" className={button} onClick={() => go(1)}>First page</button>}
    </div>
  )
  if (!report) return <p role="status" className={panel}>Loading reconciliation history…</p>

  const { rows, expected, actual, matched, more } = report
  const cards = [
    ['Records', rows.length, ClipboardList, 'bg-[#075FBD] text-white'],
    ['Expected', 'MWK ' + money(expected), Calculator, 'bg-[#0BBDB5]'],
    ['Actual', 'MWK ' + money(actual), Banknote, 'bg-[#AA9BF9]'],
    ['Matched', matched + ' of ' + rows.length, CheckCircle2, 'bg-[#FFAA80]'],
  ]

  return (
    <>
      <h2 className="text-sm font-medium text-slate-600" role="status">
        {from} to {to} · Page {page} · {rows.length} {rows.length === 1 ? 'record' : 'records'}
        {rows.length > 0 && ' · Totals for this page only'}
      </h2>
      {rows.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(([title, value, Icon, color]) => (
              <div key={title} className={color + ' flex min-w-0 items-center gap-3 rounded-2xl p-4 shadow-sm'}>
                <span className="rounded-full bg-white p-2 text-[#075FBD]"><Icon size={20} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums [overflow-wrap:anywhere]">{value}</p>
                </div>
              </div>
            ))}
          </div>
          <div className={panel}>
            <div className="mb-4 flex flex-wrap justify-between gap-2">
              <h2 className="font-semibold">Reconciliations</h2>
              <p className="text-sm">Net difference on this page <strong>MWK {money(actual - expected)}</strong></p>
            </div>
            <div className="overflow-x-auto rounded-xl" role="region" aria-label="Reconciliation records" tabIndex={0}>
              <table className="w-full min-w-[940px] text-left text-sm">
                <caption className="sr-only">Reconciliation amounts in MWK. Difference is actual minus expected.</caption>
                <thead className="bg-slate-50">
                  <tr>
                    {['Business date', 'Method', 'Expected', 'Actual', 'Difference', 'Status', 'Reconciled by', 'Notes'].map((label, i) => (
                      <th key={label} scope="col" className={'p-3 ' + (i >= 2 && i <= 4 ? 'text-right' : '')}>
                        {label}
                        {i >= 2 && i <= 4 && <span className="block text-xs font-normal">MWK</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(row => (
                    <tr key={row.reconciliation_id} className="align-top hover:bg-slate-50">
                      <th scope="row" className="whitespace-nowrap p-3 font-medium">
                        {row.business_date}
                        <span className="block text-xs text-slate-500">#{row.reconciliation_id}</span>
                      </th>
                      <td className="p-3">{methods[row.payment_method] || row.payment_method}</td>
                      <td className="p-3 text-right tabular-nums">{money(row.due)}</td>
                      <td className="p-3 text-right tabular-nums">{money(row.counted)}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{row.delta > 0n && '+'}{money(row.delta)}</td>
                      <td className="p-3">
                        <span className={badges[row.status] + ' rounded-full px-2 py-1 text-xs font-semibold'}>
                          {row.status[0] + row.status.slice(1).toLowerCase()}
                        </span>
                      </td>
                      <td className="p-3">
                        {row.reconciled_by_name || 'Staff #' + row.reconciled_by}
                        <span className="mt-1 block whitespace-nowrap text-xs text-slate-600">{row.reconciled_at}</span>
                      </td>
                      <td className="min-w-44 max-w-xs whitespace-pre-wrap p-3 [overflow-wrap:anywhere]">{row.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : <p className={panel}>{page === 1 ? 'No reconciliations for these dates.' : 'No records on this page.'}</p>}
      <nav aria-label="History pages" className="flex items-center justify-end gap-3">
        <button type="button" disabled={page === 1} onClick={() => go(page - 1)} className={button}>Previous</button>
        <span className="text-sm">Page {page}</span>
        <button type="button" disabled={!more || page >= 10000} onClick={() => go(page + 1)} className={button}>Next</button>
      </nav>
      {more && page >= 10000 && <p>Choose a shorter date range to see more records.</p>}
    </>
  )
}

export default function ReconciliationHistoryPage({ onBack }) {
  const [dates, setDates] = useState(initialRange)
  const [query, setQuery] = useState({ ...dates, page: 1, revision: 0 })
  function apply(event) {
    event.preventDefault()
    setQuery(previous => ({ ...dates, page: 1, revision: previous.revision + 1 }))
  }
  function go(page) {
    setQuery(previous => ({ ...previous, page, revision: previous.revision + 1 }))
  }
  return (
    <section aria-labelledby="history-title" className="min-w-0 space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="history-title" tabIndex={-1} className="text-2xl font-bold tracking-tight">Reconciliation History</h1>
        <button type="button" onClick={onBack} className={button}>
          <ArrowLeft size={16} aria-hidden="true" /> Overview
        </button>
      </div>
      <form onSubmit={apply} className={panel + ' flex flex-wrap items-end gap-4'}>
        {['from', 'to'].map(field => (
          <label key={field} className="min-w-0 grow text-sm font-semibold">
            {field === 'from' ? 'From' : 'To'}
            <input type="date" required value={dates[field]}
              min={field === 'to' ? dates.from : undefined}
              max={field === 'from' ? dates.to : undefined}
              onChange={event => setDates({ ...dates, [field]: event.target.value })}
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" />
          </label>
        ))}
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99]">
          <RefreshCw size={16} aria-hidden="true" /> {dates.from === query.from && dates.to === query.to ? 'Refresh history' : 'Apply dates'}
        </button>
      </form>
      <Results key={query.revision} from={query.from} to={query.to} page={query.page} go={go} />
    </section>
  )
}
