import { useEffect, useId, useState } from 'react'
import { api } from '../../api/api.js'

const day = 86400000
const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const labels = { female: 'Female', male: 'Male', other: 'Other', unknown: 'Unrecorded / other values' }
const iso = ms => new Date(ms).toISOString().slice(0, 10)

function today() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return year + '-' + month + '-' + day
}

function series(report) {
  const data = new Map(report.daily_attendance.map(r => [r.business_date, r]))
  const rows = []
  const empty = { female: 0, male: 0, other: 0, unknown: 0 }
  for (let t = Date.parse(report.from); t <= Date.parse(report.to); t += day) {
    const date = iso(t)
    rows.push(data.get(date) ?? { business_date: date, visits: empty, patients: empty })
  }
  const total = rows.reduce((n, row) => n + Object.values(row.visits).reduce((a, b) => a + b, 0), 0)
  if (!rows.length || total !== report.attendance.attended) throw Error('Attendance totals do not match.')
  return rows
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
  const x = i => 48 + i * 720 / (rows.length - 1)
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
    <div className="my-4 flex flex-wrap gap-5 text-sm font-medium">
      <span className="text-[#075FBD]">● Female {metric === 'visits' && ' · ' + totals('female')}</span>
      <span className="text-[#087F78]">◆ Male {metric === 'visits' && ' · ' + totals('male')}</span>
      {extra.map(k => <span key={k}>{labels[k]} · {totals(k)} {metric === 'visits' ? 'visits' : 'patient-days'}</span>)}
    </div>
    <div className="mb-2 min-h-20 rounded-lg bg-slate-50 p-2 text-sm md:hidden" aria-live="polite">
      {tooltip || 'Tap a date on the graph to see the counts.'}
    </div>
    <div className="overflow-x-auto">
      <div className="relative min-w-[620px]" onMouseLeave={() => setActive(null)}>
        <svg viewBox="0 0 800 260" className="block w-full" role="img" aria-label={unit + ' by gender and appointment date. Daily values are in the table below.'}>
          {Array.from({ length: intervals + 1 }, (_, i) => <g key={i}>
            <line x1="48" x2="768" y1={y(i * step)} y2={y(i * step)} stroke="#e2e8f0" />
            <text x="39" y={y(i * step)+5} textAnchor="end" fontSize="14" fill="#475569">{i * step}</text>
          </g>)}
          {groups.map((g, index) => {
            const color = index ? '#087F78' : '#075FBD'
            const points = values.map((v,i) => x(i) + ',' + y(v[g])).join(' ')
            const id = uid + g
            return <g key={g}>
              <defs><linearGradient id={id} x2="0%" y2="100%">
                <stop stopColor={color} stopOpacity=".14" />
                <stop offset="1" stopColor={color} stopOpacity=".01" />
              </linearGradient></defs>
              <polygon points={'48,220 ' + points + ' 768,220'} fill={'url(#' + id + ')'} />
              <polyline fill="none" stroke={color} strokeWidth="2.7" strokeLinejoin="round" strokeDasharray={index ? '7 4' : undefined} points={points} />
              {values.map((v,i) => index
                ? <path key={i} d="M0 -4 L4 0 L0 4 L-4 0Z" transform={'translate(' + x(i) + ' ' + y(v[g]) + ')'} fill={color} />
                : <circle key={i} cx={x(i)} cy={y(v[g])} r="5" fill="white" stroke={color} strokeWidth="2" />)}
            </g>
          })}
          {rows.map((row,i) => (i % Math.ceil((rows.length-1)/6) === 0 && i <= rows.length - 1 - Math.ceil((rows.length-1)/12) || i === rows.length-1) &&
            <text key={i} x={x(i)} y="248" fontSize="14" textAnchor="middle" fill="#475569">{short.format(Date.parse(row.business_date))}</text>)}
          {active != null && <line x1={x(active)} x2={x(active)} y1="22" y2="220" stroke="#64748b" strokeDasharray="4 4" />}
        </svg>
        {rows.map((row,i) => <button key={row.business_date} type="button"
          className="absolute top-0 h-[88%] focus-visible:outline-2 focus-visible:outline-blue-700"
          style={{ left: Math.max(0, (x(i) - 360/(rows.length-1))/8) + '%', width: (Math.min(800, x(i) + 360/(rows.length-1)) - Math.max(0, x(i) - 360/(rows.length-1)))/8 + '%' }}
          aria-label={row.business_date + ' ' + keys.map(k => labels[k] + ' ' + values[i][k]).join(', ')}
          onFocus={() => setActive(i)} onBlur={() => setActive(null)}
          onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />)}
        {active != null && <div
          className="pointer-events-none absolute top-2 hidden rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-lg md:block"
          style={{
            width: extra.length ? 248 : 160,
            left: x(selected) / 8 + '%',
            transform: x(selected) > 400 ? 'translateX(-105%)' : 'translateX(5%)',
          }}>
          {tooltip}
        </div>}
      </div>
    </div>
    <details className="mt-3 text-sm">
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

export default function ClinicAttendanceChart() {
  const [end, setEnd] = useState(today)
  const [days, setDays] = useState(7)
  const [metric, setMetric] = useState('visits')
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState(null)
  const from = iso(Date.parse(end) - (days - 1) * day)
  const key = from + '/' + end + '/' + retry

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const report = await api.get('/reports/revenue-attendance?from=' + from + '&to=' + end, controller.signal)
        if (!Array.isArray(report.daily_attendance)) throw Error('Daily attendance is missing from the report.')
        if (!controller.signal.aborted) setResult({ key, rows: series(report), total: report.attendance.attended })
      } catch (e) {
        if (!controller.signal.aborted) setResult({ key, error: e.message || 'Unable to load attendance.' })
      }
    }
    load()
    return () => controller.abort()
  }, [from, end, key])

  const control = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm'
  return <section className="mt-5 min-w-0 rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold">Clinic attendance by gender</h2>
        <p className="text-sm text-slate-600">{from} to {end} · Malawi time</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className={control} aria-label="Counting method" value={metric} onChange={e => setMetric(e.target.value)}>
          <option value="visits">Visits</option><option value="patients">Unique patients per day</option>
        </select>
        <select className={control} aria-label="Days shown" value={days} onChange={e => setDays(Number(e.target.value))}>
          {[7, 14, 21, 30].map(n => <option key={n} value={n}>{n} days</option>)}
        </select>
        <label className="text-sm">Ending <input type="date" value={end} className={control}
          min="1900-01-30" max={today()} onChange={e => { if (e.target.value && e.target.validity.valid) setEnd(e.target.value) }} /></label>
        <button type="button" className={control + ' font-semibold text-[#075FBD]'} onClick={() => setRetry(n => n+1)}>Refresh</button>
      </div>
    </div>
    {result?.key !== key ? <p role="status" className="py-6">Loading attendance…</p>
      : result.error ? <p role="alert" className="py-5 text-red-700">{result.error}</p>
        : !result.total ? <p className="py-6">No attended appointments in this period.</p>
          : <Plot key={key} rows={result.rows} metric={metric} />}
    <p className="mt-3 text-xs text-slate-600">Checked-in and completed appointments only. {metric === 'visits'
      ? 'Each attended appointment counts as one visit.' : 'A patient counts once on each day they attended.'}</p>
  </section>
}
