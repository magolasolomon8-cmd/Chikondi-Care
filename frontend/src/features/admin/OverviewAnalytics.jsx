import { Dialog } from 'radix-ui'
import { useRef, useEffect, useId, useState } from 'react'
import { Banknote, CalendarDays, CheckCircle2, CircleAlert, RefreshCw, TrendingUp } from 'lucide-react'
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
  const visits = report.daily_attendance.reduce((sum, row) =>
    sum + Object.values(row.visits).reduce((a, b) => a + b, 0), 0)
  if (visits !== summary.attended) throw Error('Visit counts do not match attendance.')
  const total = revenue.reduce((sum, r) => sum + cents(r.total_paid), 0n)
  const count = revenue.reduce((sum, r) => sum + r.payment_count, 0)
  const keys = ['total_appointments', 'attended', ...statuses.map(([key]) => key)]
  if (total !== cents(report.revenue.total_paid) || count !== report.revenue.payment_count ||
      keys.some(k => appointments.reduce((n, row) => n + row[k], 0) !== summary[k])) {
    throw Error('Daily figures do not match the summary. Refresh the report.')
  }
  return {
    ...report,
    gender: new Map(report.daily_attendance.map(r => [r.business_date, r])),
    payments: new Map(revenue.map(r => [r.business_date, r])),
    bookings: new Map(appointments.map(r => [r.appointment_date, r])),
  }
}

const labels = { female: 'Female', male: 'Male', other: 'Other', unknown: 'Unrecorded / other values' }


function attendancePath(heights, x) {
  const slopes = heights.map((value, i) => {
    if (i === 0 || i === heights.length - 1) return 0
    const before = value - heights[i - 1]
    const after = heights[i + 1] - value
    return before * after > 0 ? 2 * before * after / (before + after) : 0
  })
  let path = 'M ' + x(0) + ' ' + heights[0]
  for (let i = 1; i < heights.length; i++) {
    const third = (x(i) - x(i - 1)) / 3
    path += ' C ' + [
      x(i - 1) + third, heights[i - 1] + slopes[i - 1] / 3,
      x(i) - third, heights[i] - slopes[i] / 3,
      x(i), heights[i],
    ].join(' ')
  }
  return path
}

function Plot({ rows, metric }) {
  const uid = useId().replace(/:/g, '')
  const [active, setActive] = useState(null)
  const values = rows.map(row => row[metric])
  const groups = ['female', 'male']
  const maximum = Math.max(2, ...values.flatMap(v => groups.map(g => v[g])))
  const step = Math.ceil(maximum / 4)
  const intervals = Math.ceil(maximum / step)
  const top = intervals * step
  const x = i => rows.length === 1 ? 408 : 48 + i * 720 / (Math.max(1, rows.length - 1))
  const y = value => 220 - 184 * value / top
  const extra = ['other', 'unknown'].filter(k => values.some(v => v[k]))
  const keys = [...groups, ...extra]
  const totals = k => values.reduce((sum, v) => sum + v[k], 0)
  const selected = active ?? rows.length - 1
  const unit = metric === 'visits' ? 'Visits' : 'Patients'
  const tooltip = active != null && <div className="space-y-1">
    <strong className="whitespace-nowrap">{rows[selected].business_date}</strong>
    {keys.map(k => <div key={k} className="flex justify-between gap-3">
      <span>{labels[k]}</span><strong>{values[selected][k]}</strong>
    </div>)}
  </div>
  return <>
    <div className="mt-2 flex flex-wrap gap-5 text-xs font-medium">
      <span className="text-[#075FBD]">● Female {metric === 'visits' && ' · ' + totals('female')}</span>
      <span className="text-[#087F78]">● Male {metric === 'visits' && ' · ' + totals('male')}</span>
      {extra.map(k => <span key={k}>{labels[k]} · {totals(k)} {metric === 'visits' ? 'visits' : 'patient-days'}</span>)}
    </div>
    <div className="mb-2 min-h-20 rounded-lg bg-slate-50 p-2 text-sm md:hidden" aria-live="polite">
      {tooltip || 'Tap a date on the graph to see the counts.'}
    </div>
    <div className="overflow-x-auto">
      <div className="relative min-w-[475px]" onMouseLeave={() => setActive(null)}>
        <svg viewBox="0 0 800 260" className="block w-full" role="img" aria-label={unit + ' by gender and appointment date. Daily values are in the table below.'}>
          {Array.from({ length: intervals + 1 }, (_, i) => <g key={i}>
            <line x1="48" x2="768" y1={y(i * step)} y2={y(i * step)} stroke="#eef2f7" />
            <text x="39" y={y(i * step)+5} textAnchor="end" fontSize="14" fill="#475569">{i * step}</text>
          </g>)}
          {groups.map((g, index) => {
            const color = index ? '#05AB9E' : '#0879F9'
            const curve = attendancePath(values.map(v => y(v[g])), x)
            const id = uid + g
            const highlight = active ?? (rows.length === 1 ? 0 : null)
            return <g key={g}>
              <defs><linearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop stopColor={color} stopOpacity=".14" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </linearGradient></defs>
              {rows.length > 1 && <>
                <path d={curve + ' L 768 220 L 48 220 Z'} fill={'url(#' + id + ')'} />
                <path d={curve} fill="none" stroke={color} strokeWidth="2.6"
                  strokeLinecap="round" strokeLinejoin="round" />
              </>}
              {highlight != null && <circle cx={x(highlight)} cy={y(values[highlight][g])}
                r={index ? 4 : 6} fill={index ? color : 'white'} stroke={index ? 'white' : color} strokeWidth="2" />}
            </g>
          })}
          {rows.map((row,i) => (i % Math.ceil((Math.max(1,rows.length-1))/6) === 0 && i <= rows.length - 1 - Math.ceil((Math.max(1,rows.length-1))/12) || i === rows.length-1) &&
            <text key={i} x={x(i)} y="248" fontSize="14" textAnchor="middle" fill="#475569">{dateLabel.format(Date.parse(row.business_date))}</text>)}
          {active != null && <line x1={x(active)} x2={x(active)} y1="22" y2="220" stroke="#64748b" strokeDasharray="4 4" />}
        </svg>
        {rows.map((row,i) => <button key={row.business_date} type="button"
          className="absolute top-0 h-[88%] focus-visible:outline-2 focus-visible:outline-blue-700"
          style={{ left: Math.max(0, (x(i) - 360/(Math.max(1,rows.length-1)))/8) + '%', width: (Math.min(800, x(i) + 360/(Math.max(1,rows.length-1))) - Math.max(0, x(i) - 360/(Math.max(1,rows.length-1))))/8 + '%' }}
          aria-label={row.business_date + ' ' + keys.map(k => labels[k] + ' ' + values[i][k]).join(', ')}
          onFocus={() => setActive(i)} onBlur={() => setActive(null)}
          onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />)}
        {active != null && <div
          className="pointer-events-none absolute top-2 hidden rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg md:block"
          style={{
            width: extra.length ? 200 : 148,
            left: x(selected) / 8 + '%',
            transform: x(selected) > 400 ? 'translateX(-105%)' : 'translateX(5%)',
          }}>
          {tooltip}
        </div>}
      </div>
    </div>
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-semibold text-[#075FBD]">Daily counts</summary>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full text-left">
          <thead><tr><th>Date</th>{keys.map(k => <th key={k}>{labels[k]}</th>)}</tr></thead>
          <tbody>{rows.map((row,i) => <tr key={row.business_date} className="border-t border-slate-100">
            <td className="py-2">{row.business_date}</td>{keys.map(k => <td key={k}>{values[i][k]}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </>
}

function Summary({ report }) {
  const a = report.attendance
  const cards = [
    ['APPINTMENTS', a.total_appointments, CalendarDays, 'bg-[#075FBD] text-white'],
    ['ATTENDED', a.attended, CheckCircle2, 'bg-[#08BFB8] text-white'],
    ['ATTENDANCE RATE', a.attendance_rate_percent == null ? '—' : Number(a.attendance_rate_percent).toFixed(2) + '%', TrendingUp, 'bg-[#A89AFB] text-white'],
    ['REVENUE', 'MWK ' + amount(report.revenue.total_paid), Banknote, 'bg-[#fd550a] text-white font-bold'],
  ]
  return <dl className="cc-overview-cards">
    {cards.map(([label, value, Icon, color]) =>
      <div key={label} className={'relative flex min-w-0 flex-col justify-center overflow-hidden rounded-2xl shadow-sm ' + color}>
        <dt className="font-bold">
          <span className="cc-stat-icon"><Icon size={19} aria-hidden="true" /></span>{label}
        </dt>
        <dd className="relative mt-1 font-bold tabular-nums">{value}</dd>
      </div>)}
  </dl>
}

function Income({ report }) {
  const total = cents(report.revenue.total_paid)
  const days = report.daily_revenue.filter(r => cents(r.total_paid) > 0n)
    .sort((a, b) => Number(cents(b.total_paid) - cents(a.total_paid)))
  const parts = days.slice(0, 2).map(r => ({
    label: r.business_date, value: cents(r.total_paid),
  }))
  if (days.length > 2) parts.push({
    label: days.length === 3 ? days[2].business_date : 'Other days',
    value: days.slice(2).reduce((sum, r) => sum + cents(r.total_paid), 0n),
  })
  const colors = ['#0879f9', '#05bbaa', '#9385ef']
  let end = 0
  const stops = parts.map(({ value }, i) => {
    const start = end
    end += Number(value) / Number(total) * 100
    return colors[i] + ' ' + start + '% ' + end + '%'
  })
  return <section className={panel + ' flex flex-col'}>
    <h2 className="font-semibold">Total income</h2>
    <p className="mt-1 text-xs text-slate-600">{report.revenue.payment_count} {report.revenue.payment_count === 1 ? "payment" : "payments"} · Revenue by day</p>
    <div className="grid grow place-items-center py-3">
      <div className="cc-income-ring" style={{ background: stops.length ? 'conic-gradient(' + stops.join(',') + ')' : '#e2e8f0' }}>
        <div className="grid size-full place-content-center rounded-full bg-white text-center">
          <span className="text-xs text-slate-500">MWK</span>
          <strong className="break-all px-1 text-base">{amount(report.revenue.total_paid)}</strong>
        </div>
      </div>
    </div>
    <ul className="space-y-1 text-xs">{parts.map(({ label, value }, i) =>
      <li key={label} className="flex items-center gap-2">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: colors[i] }} />
        {label}<strong className="ml-auto">{(100 * Number(value) / Number(total)).toFixed(1)}%</strong>
      </li>)}</ul>
  </section>
}

const appointmentBadges = {
  BOOKED: ['Booked', 'bg-violet-50 text-violet-800'],
  CHECKED_IN: ['Checked in', 'bg-blue-50 text-blue-800'],
  COMPLETED: ['Completed', 'bg-teal-50 text-teal-800'],
  CANCELLED: ['Cancelled', 'bg-orange-50 text-orange-900'],
}

function dayFilters(date) {
  return { date, doctor: '', status: '', search: '', page: 1 }
}

function appointmentUrl({ date, doctor, status, search, page }) {
  const params = new URLSearchParams({ date, page: String(page) })
  if (doctor) params.set('doctor_id', doctor)
  if (status) params.set('status', status)
  if (search.trim()) params.set('search', search.trim())
  return '/reports/daily-appointments/list?' + params
}

function AppointmentList({ initialDate }) {
  const [query, setQuery] = useState(() => dayFilters(initialDate))
  const [text, setText] = useState('')
  const [response, setResponse] = useState(null)
  const loading = response?.query !== query
  const result = loading ? null : response.result
  const error = loading ? null : response.error
  const doctors = response?.query.date === query.date ? response.result?.doctors ?? [] : []
  const dirty = query.search !== text.trim()

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const data = await api.get(appointmentUrl(query), controller.signal)
        if (data?.date !== query.date || Number(data.page) !== query.page ||
            !Array.isArray(data.data) || !Array.isArray(data.doctors) ||
            typeof data.has_more !== 'boolean') {
          throw Error('Incomplete appointment list. Please refresh.')
        }
        if (!controller.signal.aborted) setResponse({ query, result: data })
      } catch (e) {
        if (controller.signal.aborted) return
        const message = e.status === 403 ? 'Your account cannot view daily appointments.'
          : e.status === 401 ? 'Your session has ended. Sign in again.'
            : e.message || 'Unable to load appointments. Please try again.'
        setResponse({ query, error: message })
      }
    }
    load()
    return () => controller.abort()
  }, [query])

  function apply(change) {
    setQuery({ ...query, ...change, search: text.trim(), page: 1 })
  }

  function reset(date) {
    setText('')
    setQuery(dayFilters(date))
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Dialog.Title className="text-xl font-bold">Daily appointments</Dialog.Title>
      <Dialog.Close className={outline}>Close</Dialog.Close>
    </div>
    <Dialog.Description className="mt-1 text-sm text-slate-600">
      Read-only schedule · Malawi time · Changing the date here leaves the Overview period unchanged.
    </Dialog.Description>
    <form autoComplete="off" className="mt-5 space-y-3 text-sm" onSubmit={event => {
      event.preventDefault()
      apply({})
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="min-w-0 font-semibold">Appointment date
          <input type="date" className={input} value={query.date} required
            onChange={e => { if (e.target.value && e.target.validity.valid) reset(e.target.value) }} />
        </label>
        <label className="min-w-0 font-semibold">Doctor
          <select className={input} value={query.doctor} onChange={e => apply({ doctor: e.target.value })}>
            <option value="">All doctors</option>
            {query.doctor && !doctors.some(d => String(d.doctor_id) === query.doctor) &&
              <option value={query.doctor}>Doctor #{query.doctor}</option>}
            {doctors.map(d => <option key={d.doctor_id} value={d.doctor_id}>
              {d.doctor_name} · {d.doctor_number}
            </option>)}
          </select>
        </label>
        <label className="min-w-0 font-semibold">Status
          <select className={input} value={query.status} onChange={e => apply({ status: e.target.value })}>
            <option value="">All statuses</option>
            {Object.entries(appointmentBadges).map(([code, [label]]) =>
              <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-60 font-semibold">Patient name or number
          <input className={input} type="search" maxLength={100} placeholder="Enter all or part of a name or number"
            value={text} onChange={e => setText(e.target.value)} />
        </label>
        <button className={button + ' bg-[#075FBD] text-white hover:bg-blue-800'}>Search</button>
        <button type="button" className={outline} onClick={() => reset(query.date)}>Reset</button>
        <button type="button" className={outline} disabled={loading || dirty} onClick={() => setQuery({ ...query })}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
    </form>
    {dirty && <p role="status" className="mt-2 text-sm text-amber-800">Press Search to apply your changes.</p>}
    {loading ? <p role="status" className="py-8">Loading appointments…</p> : error ?
      <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">{error}</p> :
      <>
        <p role="status" className="my-4 text-sm text-slate-600">
          {query.date} · Page {query.page} · {result.data.length} shown
        </p>
        {!result.data.length ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm">
          {query.page > 1 ? 'No more appointments. Select Previous.' :
            query.search || query.status || query.doctor ? 'No matches. Try resetting the filters.' : 'No appointments on this date.'}
        </p> : <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Daily appointments on {query.date}</caption>
            <thead className="bg-slate-50"><tr>{['Time', 'Patient', 'Doctor', 'Status'].map(label =>
              <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
            <tbody>{result.data.map(row => {
              const [label, style] = appointmentBadges[row.status] ?? [row.status, 'bg-slate-100']
              return <tr key={row.appointment_id} className="border-b border-slate-100">
                <td className="p-3 tabular-nums">{row.start_time.slice(0, 5)}
                  <div className="text-xs text-slate-500">#{row.appointment_id}</div>
                </td>
                <th scope="row" className="max-w-60 break-words p-3 font-semibold">{row.patient_name}</th>
                <td className="max-w-60 break-words p-3">{row.doctor_name}
                  <div className="text-xs text-slate-500">{row.doctor_number}</div>
                </td>
                <td className="p-3"><span className={'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ' + style}>{label}</span></td>
              </tr>
            })}</tbody>
          </table>
        </div>}
        <div className="mt-4 flex items-center justify-end gap-2">
          <button className={outline} disabled={dirty || query.page <= 1}
            onClick={() => setQuery({ ...query, page: query.page - 1 })}>Previous</button>
          <button className={outline} disabled={dirty || !result.has_more || query.page >= 10000}
            onClick={() => setQuery({ ...query, page: query.page + 1 })}>Next</button>
        </div>
      </>}
  </>
}

function AppointmentTable({ report }) {
  const [date, setDate] = useState(null)
  const opener = useRef(null)
  function view(event, selected) {
    opener.current = event.currentTarget
    setDate(selected)
  }
  const records = [...report.daily_appointments].reverse()
  return <section className={panel}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Appointments</h2>
      <button type="button" className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-[#075FBD]"
        onClick={event => view(event, report.to)}>View daily list</button>
    </div>
    <Dialog.Root open={date !== null} onOpenChange={open => { if (!open) setDate(null) }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[140] bg-slate-950/40" />
        <Dialog.Content onCloseAutoFocus={event => {
          if (opener.current?.isConnected) {
            event.preventDefault()
            opener.current.focus()
          }
        }} className="fixed left-1/2 top-1/2 z-[141] max-h-[90dvh] w-[94vw] max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl">
          {date && <AppointmentList initialDate={date} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <div className="max-h-64 overflow-auto">
      <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
        <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
          <tr>{['Date','Total','Booked','Checked in','Completed','Cancelled'].map(h =>
            <th className="p-2 first:text-left" key={h} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>{records.map(r => <tr key={r.appointment_date} className="border-b border-slate-100">
          <th className="px-2 py-3 text-left font-medium" scope="row">
            <button type="button" className="font-semibold text-[#075FBD] hover:underline"
              aria-label={'View appointments for ' + r.appointment_date}
              onClick={event => view(event, r.appointment_date)}>{r.appointment_date}</button>
          </th>
          {['total_appointments','booked','checked_in','completed','cancelled'].map(k =>
            <td key={k} className="px-2 py-3">{r[k]}</td>)}
        </tr>)}</tbody>
      </table>
      {!records.length && <p className="p-6 text-center text-sm">No appointments in this period.</p>}
    </div>
  </section>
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
    <p className="mt-1 text-xs text-slate-600">Entire selected period · Attendance rate = attended ÷ all appointments</p>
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

function DailyPanel({ report, filters }) {
  const [metric, setMetric] = useState('visits')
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
  const empty = { female: 0, male: 0, other: 0, unknown: 0 }
  const visits = rows.map(({ date }) => report.gender.get(date) ??
    { business_date: date, visits: empty, patients: empty })
  const layout = 'cc-overview-row'
  return <>
    {pages > 1 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>Daily charts · {rows[0].date} to {rows.at(-1).date}</span>
      <div className="flex items-center gap-2">
        <button className={outline} disabled={!page} onClick={() => changePage(page - 1)}>Earlier</button>
        {page + 1} / {pages}
        <button className={outline} disabled={page + 1 >= pages} onClick={() => changePage(page + 1)}>Later</button>
      </div>
    </div>}
    <div className={layout}>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Patient visits</h2>
          <select aria-label="Counting method" className="bg-white text-xs text-slate-600"
            value={metric} onChange={e => setMetric(e.target.value)}>
            <option value="visits">Visits</option>
            <option value="patients">Unique patients per day</option>
          </select>
          {filters}
        </div>
        <Plot key={page} rows={visits} metric={metric} />
      </section>
      <Income report={report} />
    </div>
    <div className={layout}>
      <AppointmentTable report={report} />
      <StatusChart attendance={report.attendance} />
    </div>
    <div className="min-w-0">
      <section className={panel}>
        <h2 className="font-semibold">Daily revenue</h2>
        <p aria-live="polite" className="my-4 rounded-lg bg-blue-50 p-3 text-sm">
          {current.date} · <strong>MWK {amount(current.paid)}</strong> · {current.count} {current.count === 1 ? 'payment' : 'payments'}
        </p>
        {peak > 0 ? <>
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-1" style={{ minWidth: rows.length * 27 }}>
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

export default function OverviewAnalytics() {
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

  const rangeMenu = useRef(null)
  const filters = <details className="relative ml-auto text-xs" ref={rangeMenu}>
    <summary className="cursor-pointer rounded-lg bg-slate-50 px-2 py-2 font-medium text-slate-700">
      {range.from} – {range.to}
    </summary>
    <div className="absolute right-0 top-full z-30 mt-1 w-64 max-w-[min(78vw,85cqw)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
    <p className="mb-2 font-medium">All analytics · Malawi time</p>
    <form className={'flex flex-wrap items-end gap-3'} onSubmit={event => {
      event.preventDefault()
      if (!invalid) { rangeMenu.current.open = false; setRange({ ...draft }) }
    }}>
      {['from', 'to'].map(k => <label key={k} className="min-w-0 flex-1 basis-36 text-sm font-semibold">
        {k === 'from' ? 'From' : 'To'}
        <input type="date" className={input} required value={draft[k]} min={k === 'to' ? draft.from : undefined}
          onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
      </label>)}
      <button className={button + ' bg-[#075FBD] text-white hover:bg-blue-800'} disabled={invalid || loading}>
        <RefreshCw size={16} /> Refresh analytics
      </button>
      <button type="button" className={outline} onClick={() => {
        const dates = monthToDate()
        setDraft(dates)
        rangeMenu.current.open = false
        setRange(dates)
      }}>This month</button>
      <select aria-label="Quick date range" className={outline} value="" onChange={e => {
        const to = draft.to || monthToDate().to
        const dates = { from: dateAt(Date.parse(to) - (Number(e.target.value) - 1) * day), to }
        setDraft(dates)
        rangeMenu.current.open = false
        setRange(dates)
      }}>
        <option disabled value="">Quick range</option>
        {[7,14,21,30].map(n => <option key={n} value={n}>{n} days</option>)}
      </select>
      {invalid && <p role="alert" className="w-full text-sm text-red-700">Choose an end date on or after the start date.</p>}
    </form>
    </div>
  </details>

  return <section aria-label="Clinic analytics" className="cc-overview min-w-0 text-slate-900">
    <style>{`
      .cc-overview {container-type:inline-size; --gap:clamp(12px,1.25vw,22px); display:grid; grid-template-columns:minmax(0,1fr); gap:var(--gap)}
      .cc-overview-cards,.cc-overview-row {display:grid;gap:var(--gap);align-items:stretch;grid-template-columns:minmax(0,1fr)}
      .cc-overview-row > section {min-width:0;padding:clamp(14px,1.45cqw,24px)}
      .cc-overview-cards > div {min-height:clamp(94px,11.2cqw,144px);padding:14px 8px 14px clamp(58px,7.8cqw,106px)}
      .cc-overview-cards dt {font-size:clamp(12px,1.12cqw,16px)}
      .cc-overview-cards dd {font-size:clamp(18px,1.9cqw,30px);line-height:1.2;overflow-wrap:anywhere}
      .cc-overview-cards > div:last-child dd {font-size:clamp(14px,1.46cqw,24px)}
      .cc-stat-icon {position:absolute;left:clamp(10px,1.45cqw,22px);top:50%;transform:translateY(-50%);display:grid;place-items:center;width:clamp(36px,5cqw,68px);aspect-ratio:1;border-radius:50%;background:white;color:#075fbd}
      .cc-overview-cards > div:nth-child(2) .cc-stat-icon {color:#008f85}
      .cc-overview-cards > div:nth-child(3) .cc-stat-icon {color:#6957c8}
      .cc-overview-cards > div:nth-child(4) .cc-stat-icon {color:#c65417}
      .cc-income-ring {width:min(82%,clamp(132px,16cqw,250px));aspect-ratio:1;padding:clamp(13px,1.7cqw,23px);border-radius:50%}
      @container (min-width:350px){.cc-overview-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @container (min-width:760px){
        .cc-overview-cards{grid-template-columns:repeat(4,minmax(0,1fr))}
        .cc-overview-row{grid-template-columns:minmax(0,2.2fr) minmax(222px,1fr)}
      }
    `}</style>
    {(loading || response.error) && filters}
    {loading ? <p role="status">Loading analytics…</p> : response.error ?
      <div role="alert" className={panel + ' flex flex-wrap items-center gap-3 text-red-800'}>
        <CircleAlert size={18} />{response.error}
        <button className={outline} onClick={() => setRange({ ...range })}>Retry</button>
      </div> : <>
        <Summary report={report} />

        <DailyPanel report={report} filters={filters} />
      </>}
  </section>
}
