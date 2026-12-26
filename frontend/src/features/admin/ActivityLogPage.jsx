import { useEffect, useState } from 'react'
import { CalendarDays, CircleAlert, History, LogIn, RefreshCw, Search, Users } from 'lucide-react'
import { getStaffActivityLogs } from '../../api/staffApi.js'

const panel = 'min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm'
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const control = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm ' + focus
const labels = {
  LOGIN: 'Signed in', LOGOUT: 'Signed out', STAFF_CREATED: 'Created staff account',
  STAFF_NAME_UPDATED: 'Updated staff name', STAFF_ACTIVATED: 'Activated account',
  STAFF_DEACTIVATED: 'Deactivated account', STAFF_UNLOCKED: 'Unlocked account',
  STAFF_PASSWORD_RESET: 'Reset staff password', PASSWORD_CHANGED: 'Changed password',
  LOCAL_CONSOLE_ADMIN_RECOVERY: 'Recovered administrator account locally',
  DOCTOR_AVAILABILITY_CREATED: 'Added weekly hours', DOCTOR_AVAILABILITY_UPDATED: 'Changed weekly hours',
  DOCTOR_AVAILABILITY_REMOVED: 'Removed weekly hours', DOCTOR_PROFILE_CREATED: 'Created doctor profile',
  VISITING_SCHEDULE_CREATED: 'Added visit', VISITING_SCHEDULE_UPDATED: 'Changed visit',
  VISITING_SCHEDULE_REMOVED: 'Removed visit', APPOINTMENT_BOOKED: 'Booked appointment',
  APPOINTMENT_CANCELLED: 'Cancelled appointment', APPOINTMENT_CHECKED_IN: 'Checked in patient',
  CONSULTATION_RECORDED: 'Recorded consultation', PATIENT_REGISTERED: 'Registered patient',
  PATIENT_VIEWED: 'Viewed patient record', PATIENT_QUEUE_VIEWED: 'Viewed patient queue',
  PATIENT_SEARCH_VIEWED: 'Searched patients', PATIENT_CONTACT_UPDATED: 'Updated patient contact',
  PRESCRIPTION_CREATED: 'Added prescription', PRESCRIPTION_VIEWED: 'Viewed prescription',
  INVOICE_DRAFT_CREATED: 'Created draft invoice', INVOICE_ISSUED: 'Issued invoice',
  PAYMENT_RECORDED: 'Recorded payment', PAYMENT_RECEIPT_EXPORTED: 'Exported receipt',
  MEDICINE_DISPENSED: 'Gave medicine', STOCK_RECEIVED: 'Received stock',
}
const groups = [
  ['Accounts', '#0867e8', 'bg-blue-50 text-blue-800', /^(STAFF_|LOGIN$|LOGOUT$|PASSWORD_|LOCAL_CONSOLE_)/],
  ['Schedules', '#0bbab0', 'bg-teal-50 text-teal-900', /^(DOCTOR_|APPOINTMENT_|VISITING_)/],
  ['Patient care', '#9175ed', 'bg-violet-50 text-violet-800', /^(CONSULTATION_|PATIENT_|PRESCRIPTION_|STOCK_|MEDICINE_)/],
  ['Payments', '#ff9b6a', 'bg-orange-50 text-orange-900', /^(INVOICE_|PAYMENT_|RECONCIL)/],
  ['Other', '#8493a8', 'bg-slate-100 text-slate-700', /.*/],
]
const groupOf = row => groups.find(group => group[3].test(row.action))
const words = value => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
const describe = row => Object.hasOwn(labels, row.action) ? labels[row.action] : words(row.action)
const target = row => row.target_type ? words(row.target_type) + (row.target_id == null ? '' : ' #' + row.target_id) : '—'
const actor = row => row.action === 'LOCAL_CONSOLE_ADMIN_RECOVERY' ? 'Local console' : row.actor_username || 'Unknown'
const size = 10

function Summary({ rows }) {
  const cards = [
    ['Activities', rows.length, History, 'bg-[#0867e8] text-white', 'text-blue-700'],
    ['Staff involved', new Set(rows.filter(r => r.actor_username && r.action !== 'LOCAL_CONSOLE_ADMIN_RECOVERY').map(r => r.actor_username)).size, Users, 'bg-[#0bc2b5] text-teal-950', 'text-teal-700'],
    ['Sign-ins', rows.filter(r => r.action === 'LOGIN').length, LogIn, 'bg-[#a18bf8] text-violet-950', 'text-violet-700'],
    ['Bookings', rows.filter(r => r.action === 'APPOINTMENT_BOOKED').length, CalendarDays, 'bg-[#ffa474] text-orange-950', 'text-orange-700'],
  ]
  return <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
    {cards.map(([label, value, Icon, color, ink]) => <div key={label}
      className={'relative flex min-h-24 items-center gap-3 overflow-hidden rounded-2xl p-3 sm:p-4 ' + color}>
      <Icon aria-hidden="true" className="absolute -bottom-4 -right-3 size-20 opacity-10" />
      <span className={'grid size-9 shrink-0 place-items-center rounded-full bg-white ' + ink}><Icon size={18} aria-hidden="true" /></span>
      <div className="relative"><p className="text-xs font-medium sm:text-sm">{label}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p></div>
    </div>)}
  </div>
}

function Breakdown({ rows }) {
  let running = 0
  const slices = groups.map(group => {
    const count = rows.filter(row => groupOf(row) === group).length
    const start = running
    running += count
    return { group, count, stop: group[1] + ' ' + start * 100 / rows.length + '% ' + running * 100 / rows.length + '%' }
  }).filter(item => item.count)
  return <aside className={panel}>
    <h2 className="font-semibold">Activity by type</h2>
    <div aria-hidden="true" className="mx-auto my-5 grid size-36 place-items-center rounded-full"
      style={{ background: 'conic-gradient(' + slices.map(s => s.stop).join(',') + ')' }}>
      <div className="grid size-28 content-center rounded-full bg-white text-center">
        <span className="text-xs text-slate-500">Activities</span><strong className="text-2xl">{rows.length}</strong>
      </div>
    </div>
    <ul className="space-y-3 text-sm">{slices.map(({ group, count }) => <li key={group[0]} className="flex items-center gap-2">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: group[1] }} />
      {group[0]}<strong className="ml-auto">{count}</strong>
    </li>)}</ul>
  </aside>
}

export default function ActivityLogPage() {
  const [attempt, setAttempt] = useState(0)
  const [snapshot, setSnapshot] = useState(null)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [page, setPage] = useState(1)
  const current = snapshot?.attempt === attempt ? snapshot : null
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function load() {
      try {
        const body = await getStaffActivityLogs(signal)

        if (
          !Array.isArray(body?.data) ||
          body.data.some(row =>
            !row?.audit_log_id ||
            typeof row.action !== 'string' ||
            typeof row.created_at !== 'string' ||
            (row.target_type != null && typeof row.target_type !== 'string')
          )
        ) {
          throw new Error('The activity list was incomplete. Click Refresh to try again.')
        }

        if (!signal.aborted) {
          setSnapshot({ attempt, rows: body.data })
        }
      } catch (error) {
        if (signal.aborted) return

        let message = error.message
        if ([401, 419].includes(error.status)) {
          message = 'Your session ended. Sign in again.'
        } else if (error.status === 403) {
          message = 'You need permission to view the activity log.'
        } else if (error instanceof TypeError) {
          message = 'Check your connection and click Refresh.'
        }

        setSnapshot({ attempt, error: message })
      }
    }

    load()
    return () => controller.abort()
  }, [attempt])

  const term = query.trim().toLowerCase()
  const rows = (current?.rows || []).filter(row => (!group || groupOf(row)[0] === group) &&
    [actor(row), describe(row), row.action, target(row), row.created_at].join(' ').toLowerCase().includes(term))
  const pages = Math.ceil(rows.length / size)
  const first = (page - 1) * size
  return <section aria-labelledby="activity-title" className="space-y-4 text-[#17263B]">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h1 id="activity-title" className="sr-only">Activity Log</h1>
        <p className="text-sm text-slate-600">Latest 50 entries · Totals follow your filters</p></div>
      <button type="button" disabled={!current} onClick={() => { setPage(1); setAttempt(n => n + 1) }}
        className={control + ' inline-flex items-center gap-2 font-semibold text-blue-700 disabled:opacity-60'}>
        <RefreshCw size={16} aria-hidden="true" />Refresh</button>
    </header>
    {!current ? <div role="status"><span className="sr-only">Loading activities…</span>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 motion-safe:animate-pulse xl:grid-cols-4">
        {[1,2,3,4].map(n => <div key={n} className="h-24 rounded-2xl bg-slate-200" />)}
        <div className="col-span-full h-64 rounded-2xl bg-white" />
      </div></div> : current.error ?
      <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-900"><CircleAlert size={18} aria-hidden="true" />{current.error}</p> :
      !current.rows.length ? <p role="status" className={panel}>No activity has been recorded yet.</p> :
      <>
        <Summary rows={rows} />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
          <article className={panel}>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-semibold">Recent activity</h2>
              <label className="relative w-full sm:w-56"><Search size={15} aria-hidden="true" className="absolute left-3 top-3 text-slate-500" />
                <input type="search" aria-label="Search activities" placeholder="Search activities" value={query}
                  onChange={e => { setQuery(e.target.value); setPage(1) }} className={control + ' w-full pl-9'} /></label>
              <select aria-label="Activity type" className={control} value={group} onChange={e => { setGroup(e.target.value); setPage(1) }}>
                <option value="">All types</option>{groups.map(([name]) => <option key={name}>{name}</option>)}
              </select>
            </div>
            {!rows.length ? <div role="status" className="py-8 text-center text-sm">No matching activities.{' '}
              <button type="button" onClick={() => { setPage(1); setQuery(''); setGroup('') }} className={'text-blue-700 underline ' + focus}>Clear filters</button></div> :
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600"><tr>{['Date and time','Staff','Action','Record'].map(label =>
                    <th className="p-3 font-semibold" key={label} scope="col">{label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(first, first + size).map(row => <tr key={row.audit_log_id}>
                      <td className="whitespace-nowrap p-3 text-xs tabular-nums">{row.created_at.slice(0,10)}
                        <span className="block text-slate-500">{row.created_at.slice(11,19)}</span></td>
                      <td className="max-w-36 break-words p-3 font-medium">{actor(row)}</td>
                      <td className="p-3"><span className={'inline-block rounded-xl px-2 py-1 text-xs font-medium ' + groupOf(row)[2]}>{describe(row)}</span></td>
                      <td className="p-3 text-xs text-slate-600">{target(row)}</td>
                    </tr>)}
                  </tbody>
                </table>
                {pages > 1 && <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                  <button type="button" disabled={page <= 1} className={control + ' disabled:opacity-50'} onClick={() => setPage(p => p - 1)}>Previous</button>
                  <span aria-live="polite">Page {page} of {pages}</span>
                  <button type="button" disabled={page >= pages} className={control + ' disabled:opacity-50'} onClick={() => setPage(p => p + 1)}>Next</button>
                </div>}
              </div>}
          </article>
          {rows.length > 0 && <Breakdown rows={rows} />}
        </div>
      </>}
  </section>
}