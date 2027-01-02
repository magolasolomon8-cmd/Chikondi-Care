import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowLeft, Banknote, CalendarDays, CheckCircle2,
  Download, FileText, Pill, Receipt, RefreshCw, Stethoscope,
} from 'lucide-react'
import { getFinancialReport } from '../../api/accountantApi.js'

const panel = 'min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-blue-50 disabled:opacity-40'
const methods = { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', MOBILE_MONEY: 'Mobile money' }
const day = 86400000
const iso = time => new Date(time).toISOString().slice(0, 10)

function initialDates() {
  const to = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  return { from: to.slice(0, 8) + '01', to }
}

function amount(value) {
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value)) throw new Error('Invalid amount')
  return BigInt(value.replace('.', ''))
}

function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid count')
  return value
}

function money(n) {
  return (n / 100n).toLocaleString('en-US') + '.' + String(n % 100n).padStart(2, '0')
}

// Only chart proportions use floating point. All money is summed in hundredths.
const percent = (n, total) => total ? Number(n) / Number(total) * 100 : 0

function prepare(body, from, to) {
  if (body.currency !== 'MWK' || body.from !== from || body.to !== to) {
    throw new Error('Unexpected report')
  }
  const s = body.summary
  const total = amount(s.total_paid)
  const payments = count(s.payment_count)
  const review = count(s.payments_needing_review)
  const fees = amount(s.consultation_revenue)
  const meds = amount(s.medicine_revenue)
  const other = amount(s.unallocated_amount)
  if (fees + meds + other !== total || review > payments) throw new Error('Invalid split')

  function breakdown(list, key) {
    const result = new Map()
    let sum = 0n
    let entries = 0
    for (const row of list) {
      const label = row[key]
      if (!label || result.has(label)) throw new Error('Invalid label')
      const value = amount(row.total_paid)
      const quantity = count(row.payment_count)
      sum += value
      entries += quantity
      result.set(label, { value, quantity })
    }
    if (sum !== total || entries !== payments) throw new Error('Totals do not match')
    return result
  }

  const byMethod = breakdown(body.by_method, 'payment_method')
  const daily = breakdown(body.daily, 'business_date')
  for (const date of daily.keys()) {
    if (date < from || date > to || iso(Date.parse(date)) !== date) throw new Error('Invalid day')
  }
  return { total, payments, review, fees, meds, other, byMethod, daily }
}

function Trend({ from, to, daily }) {
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState(null)
  const start = Date.parse(from)
  const length = 1 + (Date.parse(to) - start) / day
  const width = 31
  const dates = Array.from({ length: Math.min(width, length - offset) }, (_, i) => {
    const date = iso(start + (offset + i) * day)
    return { date, ...(daily.get(date) || { quantity: 0, value: 0n }) }
  })
  const peak = dates.reduce((a, b) => a.value >= b.value ? a : b)
  const point = dates.find(d => d.date === selected) || peak
  function move(index) {
    setOffset(index)
    setSelected(null)
  }
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><CalendarDays size={18} />Daily revenue</h2>
        {length > width && (
          <div className="flex gap-2">
            <button className={button} disabled={!offset} onClick={() => move(offset - width)}>Earlier</button>
            <button className={button} disabled={offset + width >= length} onClick={() => move(offset + width)}>Later</button>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-600">{dates[0].date} to {dates.at(-1).date} · Select a day for details</p>
      <p aria-live="polite" className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-950">
        {point.date} · <strong>MWK {money(point.value)}</strong> · {point.quantity} {point.quantity === 1 ? 'payment' : 'payments'}
      </p>
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="relative flex h-48 gap-1" style={{ minWidth: dates.length * 25 }}>
          {[0, 25, 50, 75, 100].map(tick => (
            <div key={tick} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200"
              style={{ bottom: 24 + tick * 1.6 }} />
          ))}
          {dates.map(d => (
            <button type="button" key={d.date} aria-pressed={point.date === d.date}
              aria-label={d.date + ', MWK ' + money(d.value) + ', payments ' + d.quantity}
              title={d.date + ' · MWK ' + money(d.value)}
              onClick={() => setSelected(d.date)} onFocus={() => setSelected(d.date)}
              className="relative flex min-w-0 flex-1 flex-col items-center justify-end rounded-md hover:bg-blue-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700">
              <span className={'w-3/4 max-w-12 rounded-t-md ' + (point.date === d.date ? 'bg-[#075FBD]' : d.value ? 'bg-teal-500' : 'bg-slate-300')}
                style={{ height: d.value ? Math.max(3, percent(d.value, peak.value) * 1.6) : 2 }} />
              <span className="h-6 pt-1 text-xs">{d.date.slice(8)}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-600">Highest day shown · MWK {money(peak.value)}</p>
    </section>
  )
}

function Distribution({ report }) {
  const { total, fees, meds, other } = report
  const items = [
    ['Consultations', fees, '#087F79'],
    ['Medicines', meds, '#7254CF'],
    ['Unallocated', other, '#EA832C'],
  ]
  const first = percent(fees, total)
  const second = percent(fees + meds, total)
  const background = total
    ? 'conic-gradient(#087F79 0 ' + first + '%, #7254CF ' + first + '% ' + second + '%, #EA832C ' + second + '% 100%)'
    : '#e2e8f0'
  return (
    <section className={panel}>
      <h2 className="font-semibold">Revenue by source</h2>
      <div className="mx-auto my-4 grid size-36 place-items-center rounded-full" style={{ background }} aria-hidden="true">
        <div className="grid size-24 place-content-center rounded-full bg-white text-center">
          <span className="text-xl font-bold">{report.payments}</span>
          <span className="text-xs text-slate-600">{report.payments === 1 ? 'Payment' : 'Payments'}</span>
        </div>
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {items.map(([name, value, color]) => (
          <li key={name} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ backgroundColor: color }} />{name}</span>
            <span className="tabular-nums">MWK {money(value)} · <strong>{percent(value, total).toFixed(2)}%</strong></span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Breakdown({ title, heading, rows, total }) {
  return (
    <section className={panel}>
      <h2 className="mb-4 font-semibold">{title}</h2>
      <div className="max-h-96 overflow-auto rounded-xl" role="region" aria-label={title} tabIndex={0}>
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="sticky top-0 bg-slate-50">
            <tr>
              <th scope="col" className="p-3 text-left">{heading}</th>
              <th scope="col" className="p-3">Payments</th>
              <th scope="col" className="p-3">Revenue (MWK)</th>
              <th scope="col" className="p-3">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(([label, { quantity, value }]) => (
              <tr key={label}>
                <th scope="row" className="p-3 text-left font-medium">{label}</th>
                <td className="p-3">{quantity}</td>
                <td className="p-3 font-semibold">{money(value)}</td>
                <td className="p-3">{percent(value, total).toFixed(2)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ExportButtons({ from, to, changed }) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const active = useRef(null)

  useEffect(() => () => active.current?.abort(), [])

  async function download(format) {
    if (changed || active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(format)
    setMessage('')
    try {
      const query = new URLSearchParams({ from, to })
      const type = format === 'pdf' ? 'application/pdf' : 'text/csv'
      // These two staff endpoints return files rather than the JSON used by api.get.
      const response = await fetch('/staff/reports/financial/' + format + '?' + query, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: { Accept: 'application/json, ' + type },
      })
      if (!response.ok) {
        const messages = {
          401: 'Your session ended. Sign in again.',
          403: 'You do not have permission to export financial reports.',
          419: 'Your session expired. Sign in again.',
          422: 'Check the reporting dates and try again.',
        }
        setMessage(messages[response.status] || 'Export failed. Refresh the report and try again.')
        return
      }
      const received = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
      if (received !== type) {
        setMessage('The server returned an unexpected file type. Check your session and retry.')
        return
      }
      const file = await response.blob()
      if (controller.signal.aborted) return
      if (!file.size) {
        setMessage('The exported file was empty. Please retry.')
        return
      }
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      try {
        link.href = url
        link.download = 'ChikondiCare-financial-' + from + '-to-' + to + '.' + format
        document.body.appendChild(link)
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    } catch {
      if (!controller.signal.aborted) setMessage('Could not download the report. Check your connection and retry.')
    } finally {
      active.current = null
      if (!controller.signal.aborted) setBusy('')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="Report exports" role="group">
      <button type="button" disabled={changed || Boolean(busy)} onClick={() => download('pdf')}
        className="inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064D99] disabled:cursor-not-allowed disabled:opacity-50">
        <FileText size={16} aria-hidden="true" /> {busy === 'pdf' ? 'Preparing PDF…' : 'Export PDF'}
      </button>
      <button type="button" disabled={changed || Boolean(busy)} onClick={() => download('csv')}
        className={button + ' disabled:cursor-not-allowed'}>
        <Download size={16} aria-hidden="true" /> {busy === 'csv' ? 'Preparing CSV…' : 'Export CSV'}
      </button>
      {changed && <span className="text-sm text-amber-800" role="status">Apply the new dates before exporting.</span>}
      {message && <span className="text-sm text-red-800" role="alert">{message}</span>}
    </div>
  )
}

function Report({ from, to, retry, changed }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await getFinancialReport({ from, to }, controller.signal)
        if (!controller.signal.aborted) setData(prepare(response, from, to))
      } catch (err) {
        if (controller.signal.aborted) return
        const messages = {
          401: 'Your session ended. Sign in again.',
          403: 'You do not have permission to view financial reports.',
          422: 'Check the report dates and try again.',
        }
        setError(messages[err.status] || 'Could not load or verify the report. Please retry.')
      }
    }
    load()
    return () => controller.abort()
  }, [from, to])

  if (error) return (
    <div role="alert" className={panel + ' flex flex-wrap items-center gap-3 text-red-800'}>
      {error}<button type="button" className={button} onClick={retry}>Retry</button>
    </div>
  )
  if (!data) return <p className={panel} role="status">Loading financial report…</p>

  const { total, payments, fees, meds, review, other, daily, byMethod } = data
  const cards = [
    ['Total revenue', 'MWK ' + money(total), Banknote, 'bg-[#075FBD] text-white'],
    ['Consultations', 'MWK ' + money(fees), Stethoscope, 'bg-[#0BBDB5]'],
    ['Medicines', 'MWK ' + money(meds), Pill, 'bg-[#AA9BF9]'],
    ['Payments', payments.toLocaleString('en-US'), Receipt, 'bg-[#FFAA80]'],
  ]
  return (
    <>
      <ExportButtons from={from} to={to} changed={changed} />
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
      {review > 0 || other > 0n ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="shrink-0" aria-hidden="true" />
          <p><strong>Payments needing review · {review}</strong><br />
            MWK {money(other)} is included in total revenue. Check the invoice lines before assigning this amount to consultations or medicines.
          </p>
        </div>
      ) : payments > 0 && (
        <p className="flex items-center gap-2 text-sm text-teal-800">
          <CheckCircle2 size={17} aria-hidden="true" /> All payments match their invoice totals.
        </p>
      )}
      {payments === 0 ? (
        <p className={panel} role="status">No payments were recorded for these dates.</p>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(350px,1fr)]">
            <Trend from={from} to={to} daily={daily} />
            <Distribution report={data} />
          </div>
          <Breakdown title="Payments by method" heading="Method" total={total}
            rows={Array.from(byMethod, ([key, row]) => [methods[key] || key, row])} />
          <Breakdown title="Days with payments" heading="Business date" total={total}
            rows={Array.from(daily).reverse()} />
        </>
      )}
    </>
  )
}

export default function FinancialReportsPage({ onBack }) {
  const [dates, setDates] = useState(initialDates)
  const [query, setQuery] = useState({ ...dates, revision: 0 })
  function request(range) {
    setQuery(previous => ({ ...range, revision: previous.revision + 1 }))
  }
  const changed = dates.from !== query.from || dates.to !== query.to
  return (
    <section aria-labelledby="financial-title" className="min-w-0 space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="financial-title" tabIndex={-1} className="text-2xl font-bold tracking-tight">Financial Reports</h1>
        <button type="button" className={button} onClick={onBack}><ArrowLeft size={16} /> Overview</button>
      </div>
      <form className={panel + ' flex flex-wrap items-end gap-4'}
        onSubmit={event => { event.preventDefault(); request(dates) }}>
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
          <RefreshCw size={16} /> {changed ? 'Apply dates' : 'Refresh report'}
        </button>
        <button type="button" className={button} onClick={() => {
          const range = initialDates()
          setDates(range)
          request(range)
        }}>This month</button>
      </form>
      <p className="text-sm text-slate-600">Payments received · {query.from} to {query.to} · Malawi time</p>
      <Report key={query.revision} changed={changed} from={query.from} to={query.to} retry={() => request(query)} />
    </section>
  )
}
