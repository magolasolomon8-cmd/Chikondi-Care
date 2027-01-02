import { useEffect, useState } from 'react'
import {
  ArrowLeft, Banknote, FileText, Landmark, Receipt, Search, Smartphone,
} from 'lucide-react'
import { getPaymentTransactions, getPaymentReceiptUrl } from '../../api/accountantApi.js'
import { PageSizeSelect } from '../../components/PageSizeSelect.jsx'

const panel = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#075FBD] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40'
const methods = { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', MOBILE_MONEY: 'Mobile money' }

function initialRange() {
  const to = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  return { from: to.slice(0, 8) + '01', to, method: '', search: '' }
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

  const totals = { CASH: 0n, MOBILE_MONEY: 0n, BANK_TRANSFER: 0n }
  let total = 0n
  const rows = response.data.map(row => {
    const amount = cents(row.amount_paid)
    if (!Object.hasOwn(totals, row.payment_method) || amount < 0n ||
        typeof row.paid_at !== 'string') throw new Error('Unexpected payment details')
    totals[row.payment_method] += amount
    total += amount
    return { ...row, amount, url: getPaymentReceiptUrl(row.payment_id) }
  })
  return { rows, totals, total, more: response.has_more }
}

function Results({ from, to, method, search, page, go, perPage, resize }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await getPaymentTransactions({
          from, to, payment_method: method, search, page, per_page: perPage,
        }, controller.signal)
        if (!controller.signal.aborted) setReport(prepare(response, page))
      } catch (err) {
        if (controller.signal.aborted) return
        const messages = {
          401: 'Your session ended. Sign in again.',
          403: 'You do not have permission to view payment history.',
          422: 'Check the date range and page number.',
        }
        setError(messages[err.status] || 'Could not load or verify the payment records.')
      }
    }
    load()
    return () => controller.abort()
  }, [from, to, method, search, page, perPage])

  if (error) return (
    <div role="alert" className={panel + ' flex flex-wrap items-center gap-3 text-red-800'}>
      {error}
      <button type="button" className={button} onClick={() => go(page)}>Retry</button>
      {page > 1 && <button type="button" className={button} onClick={() => go(1)}>First page</button>}
    </div>
  )
  if (!report) return <p role="status" className={panel}>Loading payment history…</p>

  const { rows, totals, total, more } = report
  const cards = [
    ['Total received', total, Receipt, 'bg-[#075FBD] text-white'],
    ['Cash', totals.CASH, Banknote, 'bg-[#0BBDB5]'],
    ['Mobile money', totals.MOBILE_MONEY, Smartphone, 'bg-[#AA9BF9]'],
    ['Bank transfer', totals.BANK_TRANSFER, Landmark, 'bg-[#FFAA80]'],
  ]

  return (
    <>
      <h2 className="text-sm font-medium text-slate-600" role="status">
        {from} to {to} · {methods[method] || 'All methods'}
        {search && ' · Reference “' + search + '”'} · Page {page} · {rows.length} {rows.length === 1 ? 'record' : 'records'}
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
                  <p className="mt-1 text-xl font-bold tabular-nums [overflow-wrap:anywhere]">MWK {money(value)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className={panel}>
            <h2 className="mb-4 text-lg font-semibold">Payments received</h2>
            <div className="overflow-x-auto rounded-xl" role="region" aria-label="Payment transactions" tabIndex={0}>
              <table className="w-full min-w-[970px] text-left text-sm">
                <caption className="sr-only">Payments in MWK, newest first. Receipt PDFs open in a new tab.</caption>
                <thead className="bg-slate-50">
                  <tr>
                    {['Paid at', 'Patient', 'Invoice and receipt', 'Method', 'Amount (MWK)', 'Collected by', 'Receipt'].map(label => (
                      <th key={label} scope="col" className={'p-3 ' + (label === 'Amount (MWK)' ? 'text-right' : '')}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(row => (
                    <tr key={row.payment_id} className="hover:bg-slate-50">
                      <th scope="row" className="whitespace-nowrap p-3 font-medium">
                        {row.paid_at.slice(0, 10)}
                        <span className="block text-xs text-slate-600">{row.paid_at.slice(11, 19)} · #{row.payment_id}</span>
                      </th>
                      <td className="max-w-56 p-3 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{row.patient_name || 'Name unavailable'}</span>
                        <span className="mt-1 block text-xs text-slate-600">{row.patient_number || '—'}</span>
                      </td>
                      <td className="max-w-64 p-3 [overflow-wrap:anywhere]">
                        <span className="font-medium">Invoice #{row.invoice_id}</span>
                        <span className="block text-xs text-slate-600">{row.invoice_number || '—'}</span>
                        <span className="block text-xs text-slate-600">{row.receipt_number}</span>
                      </td>
                      <td className="p-3"><span className="inline-block rounded-xl bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">{methods[row.payment_method]}</span></td>
                      <td className="p-3 text-right font-semibold tabular-nums">{money(row.amount)}</td>
                      <td className="p-3">{row.collected_by_name || 'Staff #' + row.collected_by}</td>
                      <td className="p-3">
                        <a href={row.url} target="_blank" rel="noopener noreferrer"
                          aria-label={'Open receipt PDF for payment #' + row.payment_id + ' in a new tab'}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 font-semibold text-[#075FBD] hover:bg-blue-100">
                          <FileText size={16} aria-hidden="true" /> PDF
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : <p className={panel}>{page === 1 ? 'No payments match these filters.' : 'No records on this page.'}</p>}
      <nav aria-label="History pages" className="flex flex-wrap items-center justify-end gap-3">
        <PageSizeSelect value={perPage} onChange={resize} />
        <button type="button" disabled={page === 1} onClick={() => go(page - 1)} className={button}>Previous</button>
        <span className="text-sm">Page {page}</span>
        <button type="button" disabled={!more || page >= 10000} onClick={() => go(page + 1)} className={button}>Next</button>
      </nav>
      {more && page >= 10000 && <p>Choose a shorter date range to see more records.</p>}
    </>
  )
}

export default function PaymentTransactionHistoryPage({ onBack }) {
  const [filters, setFilters] = useState(initialRange)
  const [query, setQuery] = useState({ ...filters, page: 1, revision: 0 })
  const [perPage, setPerPage] = useState(20)

  function resize(size) {
    setPerPage(size)
    go(1)
  }
  function apply(event) {
    event.preventDefault()
    setQuery(previous => ({ ...filters, search: filters.search.trim(), page: 1, revision: previous.revision + 1 }))
  }
  function go(page) {
    setQuery(previous => ({ ...previous, page, revision: previous.revision + 1 }))
  }
  return (
    <section aria-labelledby="transactions-title" className="min-w-0 space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="transactions-title" tabIndex={-1} className="text-2xl font-bold tracking-tight">Payment Transaction History</h1>
        <button type="button" onClick={onBack} className={button}>
          <ArrowLeft size={16} aria-hidden="true" /> Overview
        </button>
      </div>
      <form onSubmit={apply} className={panel + ' flex flex-wrap items-end gap-4'}>
        {['from', 'to'].map(field => (
          <label key={field} className="min-w-0 grow text-sm font-semibold">
            {field === 'from' ? 'From' : 'To'}
            <input type="date" required value={filters[field]}
              min={field === 'to' ? filters.from : undefined}
              max={field === 'from' ? filters.to : undefined}
              onChange={event => setFilters({ ...filters, [field]: event.target.value })}
              className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" />
          </label>
        ))}
        <label className="grow text-sm font-semibold">
          Payment method
          <select value={filters.method} onChange={event => setFilters({ ...filters, method: event.target.value })}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="">All methods</option>
            {Object.entries(methods).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <label className="min-w-0 grow basis-72 text-sm font-semibold">
          Receipt, invoice or patient number
          <input type="search" autoComplete="off" maxLength={80} value={filters.search}
            placeholder="Enter all or part of a number"
            className="mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
            onChange={event => setFilters({ ...filters, search: event.target.value })} />
        </label>
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99]">
          <Search size={16} aria-hidden="true" /> Search
        </button>
        <button type="button" className={button} onClick={() => {
          const defaults = initialRange()
          setFilters(defaults)
          setQuery(previous => ({ ...defaults, page: 1, revision: previous.revision + 1 }))
        }}>Reset</button>
      </form>
      <Results key={query.revision} from={query.from} to={query.to} method={query.method}
        search={query.search} page={query.page} go={go} perPage={perPage} resize={resize} />
    </section>
  )
}