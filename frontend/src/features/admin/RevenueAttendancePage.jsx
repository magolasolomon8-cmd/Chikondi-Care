import { useEffect, useState } from 'react'
import { ArrowLeft, Banknote, CalendarDays, CheckCircle2, CircleAlert, RefreshCw, TrendingUp, UserX } from 'lucide-react'
import { api } from '../../api/api.js'

const panel = 'min-w-0 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const outline = button + ' border border-slate-200 bg-white text-[#075FBD] hover:bg-blue-50'
const input = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal'
const statuses = [
  ['completed', 'Completed', '#087F78'],
  ['checked_in', 'Checked in', '#075FBD'],
  ['booked', 'Booked', '#7854C7'],
  ['cancelled', 'Cancelled', '#D05620'],
]
const day = 86400000
const dateAt = ms => new Date(ms).toISOString().slice(0, 10)
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function monthToDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre', day: '2-digit', month: '2-digit', year: 'numeric',
  }).formatToParts(new Date())
  const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return { from: year + '-' + month + '-01', to: year + '-' + month + '-' + day }
}

function cents(value) {
  const [whole, fraction = ''] = String(value).split('.')
  return BigInt(whole + fraction.padEnd(2, '0'))
}

function amount(value) {
  const n = cents(value)
  return (n / 100n).toLocaleString('en-GB') + '.' + String(n % 100n).padStart(2, '0')
}

function prepare(report) {
  const { daily_revenue: revenue, daily_appointments: appointments, attendance: summary } = report
  const total = revenue.reduce((sum, r) => sum + cents(r.total_paid), 0n)
  const count = revenue.reduce((sum, r) => sum + r.payment_count, 0)
  const keys = ['total_appointments', 'attended', ...statuses.map(([key]) => key)]
  if (total !== cents(report.revenue.total_paid) || count !== report.revenue.payment_count ||
      keys.some(k => appointments.reduce((n, row) => n + row[k], 0) !== summary[k])) {
    throw Error('Daily figures do not match the summary. Refresh the report.')
  }
  return {
    ...report,
    payments: new Map(revenue.map(r => [r.business_date, r])),
    bookings: new Map(appointments.map(r => [r.appointment_date, r])),
  }
}

function Summary({ report }) {
  const a = report.attendance
  const cards = [
    ['Revenue', 'MWK ' + amount(report.revenue.total_paid), Banknote, 'bg-[#075FBD] text-white'],
    ['Appointments', a.total_appointments, CalendarDays, 'bg-[#08BFB8] text-[#083639]'],
    ['Attended', a.attended, CheckCircle2, 'bg-[#A89AFB] text-[#251B54]'],
    ['Cancelled', a.cancelled, UserX, 'bg-[#FFAA83] text-[#482719]'],
    ['Attendance rate', a.attendance_rate_percent == null ? '—' : Number(a.attendance_rate_percent).toFixed(2) + '%', TrendingUp, 'bg-[#D6E9FF] text-[#103A69]'],
  ]
  return <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
    {cards.map(([label, value, Icon, color]) =>
      <div key={label} className={'rounded-2xl p-4 shadow-sm ' + color}>
        <dt className="flex items-center gap-2 text-sm font-medium">
          <span className="rounded-full bg-white p-2 text-[#075FBD]"><Icon size={17} aria-hidden="true" /></span>{label}
        </dt>
        <dd className="mt-2 break-words text-xl font-bold tabular-nums">{value}</dd>
      </div>)}
  </dl>
}

function StatusChart({ attendance }) {
  const total = attendance.total_appointments
  let offset = 0
  const slices = statuses.map(([key, label, color]) => {
    const start = offset
    const share = total ? attendance[key] * 100 / total : 0
    offset += share
    return { label, count: attendance[key], color, share, stop: color + ' ' + start + '% ' + offset + '%' }
  })
  return <section className={panel}>
    <h2 className="font-semibold">Appointment status</h2>
    <p className="mt-1 text-xs text-slate-600">Entire selected period</p>
    <div aria-hidden="true" className="mx-auto my-5 grid size-40 place-items-center rounded-full"
      style={{ background: total ? 'conic-gradient(' + slices.map(s => s.stop).join(',') + ')' : '#e2e8f0' }}>
      <div className="grid size-28 place-content-center rounded-full bg-white text-center">
        <strong className="text-2xl">{total}</strong><span className="text-xs">Appointments</span>
      </div>
    </div>
    <ul>{slices.map(s => <li key={s.label} className="flex items-center gap-2 border-t border-slate-100 py-2 text-sm">
      <span className="size-3 rounded-full" style={{ backgroundColor: s.color }} />
      {s.label}<strong className="ml-auto">{s.count}</strong>
      <span className="w-20 text-right tabular-nums text-slate-600">{total ? s.share.toFixed(2) + '%' : '—'}</span>
    </li>)}</ul>
  </section>
}

// Keep long reports readable without changing the summary date range.
function dailyWindow(report, page) {
  const first = Date.parse(report.from) + page * 31 * day
  const last = Math.min(first + 30 * day, Date.parse(report.to))
  const rows = []
  for (let ms = first; ms <= last; ms += day) {
    const date = dateAt(ms)
    const payment = report.payments.get(date)
    rows.push({
      date, label: dateLabel.format(ms),
      count: payment?.payment_count ?? 0, paid: payment?.total_paid ?? '0.00',
      appointments: report.bookings.get(date),
    })
  }
  return rows
}

function DailyPanel({ report }) {
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState(null)
  const rows = dailyWindow(report, page)
  const peak = Math.max(...rows.map(r => Number(r.paid)))
  const highest = rows.find(r => Number(r.paid) === peak)
  const current = rows.find(r => r.date === selected) || highest
  const pages = Math.ceil(((Date.parse(report.to) - Date.parse(report.from)) / day + 1) / 31)
  function changePage(next) {
    setPage(next)
    setSelected(null)
  }
  return <>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
      <section className={panel}>
        <h2 className="font-semibold">Daily revenue</h2>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span>{rows[0].date} to {rows.at(-1).date}</span>
          {pages > 1 && <div className="flex items-center gap-2">
            <button className={outline} disabled={!page} onClick={() => changePage(page - 1)}>Earlier</button>
            {page + 1} / {pages}
            <button className={outline} disabled={page + 1 >= pages} onClick={() => changePage(page + 1)}>Later</button>
          </div>}
        </div>
        <p aria-live="polite" className="my-4 rounded-lg bg-blue-50 p-3 text-sm">
          {current.date} · <strong>MWK {amount(current.paid)}</strong> · {current.count} {current.count === 1 ? 'payment' : 'payments'}
        </p>
        {peak > 0 ? <>
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-1" style={{ minWidth: rows.length * 30 }}>
              {rows.map(r => <button key={r.date} type="button"
                className="min-w-0 flex-1 rounded self-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700"
                aria-label={r.date + ', MWK ' + amount(r.paid)} aria-pressed={r === current}
                onClick={() => setSelected(r.date)} onFocus={() => setSelected(r.date)} onMouseEnter={() => setSelected(r.date)}>
                <span className="flex h-52 items-end justify-center border-b border-slate-300"
                  style={{ backgroundImage: 'repeating-linear-gradient(to bottom,#e2e8f0 0 1px,transparent 1px 25%)' }}>
                  <span className={'w-4/5 max-w-10 rounded-t-md ' + (r === current ? 'bg-[#075FBD]' : 'bg-[#08BFB8]')}
                    style={{ height: Number(r.paid) * 100 / peak + '%' }} />
                </span>
                <span className={'mt-2 block text-xs ' + (r === current ? 'font-bold text-blue-800' : '')}>
                  {r.date.slice(-2)}{(r.date.endsWith('-01') || rows.length <= 7) && <span className="block">{r.label.split(' ')[1]}</span>}
                </span>
              </button>)}
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-600">Highest day shown · MWK {amount(highest.paid)}. Select a day to see its total.</p>
        </> : <p className="py-12 text-center text-sm text-slate-600">No revenue for these dates.</p>}
      </section>
      <StatusChart attendance={report.attendance} />
    </div>
    <details className={panel}>
      <summary className="cursor-pointer font-semibold text-[#075FBD]">Daily breakdown · {rows[0].date} to {rows.at(-1).date}</summary>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="bg-slate-50"><tr>{['Date','Payments','Revenue (MWK)','Appointments','Booked','Checked in','Completed','Cancelled','Attended'].map(h =>
            <th scope="col" className="p-3 first:text-left" key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => <tr key={r.date} className="border-t border-slate-100">
            <th scope="row" className="p-3 text-left font-medium">{r.date}</th>
            <td className="p-3">{r.count}</td><td className="p-3">{amount(r.paid)}</td>
            {['total_appointments','booked','checked_in','completed','cancelled','attended'].map(k =>
              <td className="p-3" key={k}>{r.appointments?.[k] ?? 0}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </>
}

export default function RevenueAttendancePage({ onBack }) {
  const [draft, setDraft] = useState(monthToDate)
  const [range, setRange] = useState(draft)
  const [response, setResponse] = useState(null)
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to)
  const loading = response?.range !== range
  const report = loading ? null : response.report

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const data = await api.get('/reports/revenue-attendance?' + new URLSearchParams(range), controller.signal)
        if (data.from !== range.from || data.to !== range.to) throw Error('The returned dates differ from your selection.')
        if (!controller.signal.aborted) setResponse({ range, report: prepare(data) })
      } catch (error) {
        if (!controller.signal.aborted) setResponse({ range, error: error.message || 'Unable to load the report.' })
      }
    }
    load()
    return () => controller.abort()
  }, [range])

  return <section aria-labelledby="analytics-title" className="min-w-0 space-y-5 text-slate-900">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="analytics-title" className="text-2xl font-bold tracking-tight">Revenue &amp; Attendance</h1>
      <button className={outline} onClick={onBack}><ArrowLeft size={16} /> Overview</button>
    </header>
    <form className={panel + ' flex flex-wrap items-end gap-4'} onSubmit={event => {
      event.preventDefault()
      if (!invalid) setRange({ ...draft })
    }}>
      {['from', 'to'].map(k => <label key={k} className="min-w-0 flex-1 basis-48 text-sm font-semibold">
        {k === 'from' ? 'From' : 'To'}
        <input type="date" className={input} required value={draft[k]} min={k === 'to' ? draft.from : undefined}
          onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
      </label>)}
      <button className={button + ' bg-[#075FBD] text-white hover:bg-blue-800'} disabled={invalid || loading}>
        <RefreshCw size={16} /> Refresh report
      </button>
      <button type="button" className={outline} onClick={() => {
        const dates = monthToDate()
        setDraft(dates)
        setRange(dates)
      }}>This month</button>
      {invalid && <p role="alert" className="w-full text-sm text-red-700">Choose an end date on or after the start date.</p>}
    </form>
    {loading ? <p role="status">Loading report…</p> : response.error ?
      <div role="alert" className={panel + ' flex flex-wrap items-center gap-3 text-red-800'}>
        <CircleAlert size={18} />{response.error}
        <button className={outline} onClick={() => setRange({ ...range })}>Retry</button>
      </div> : <>
        <p className="text-sm text-slate-600">{report.from} to {report.to} · Malawi time · {report.revenue.payment_count} {report.revenue.payment_count === 1 ? 'payment' : 'payments'}</p>
        <Summary report={report} />
        <p className="text-sm text-slate-600">Attendance rate counts checked-in and completed appointments out of all appointments, including bookings and cancellations.</p>
        <DailyPanel report={report} />
      </>}
  </section>
}
