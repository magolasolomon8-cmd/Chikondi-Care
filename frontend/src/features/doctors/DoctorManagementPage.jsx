import PatientListExport from './PatientListExport.jsx'
import { DoctorActions } from './DoctorActions.jsx'
import { Toast } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { Pencil, Trash2, ArrowLeft, CalendarDays, CheckCircle2, CircleAlert, Clock, RefreshCw, Save, Search, UserPlus, Stethoscope, WifiOff } from 'lucide-react'
import { getSession } from '../../api/authApi.js'
import {
  getDoctors,
  getDoctorAccountOptions,
  createDoctor,
  getWeeklyHours,
  addWeeklyHours,
  updateWeeklyHours,
  removeWeeklyHours,
  getVisitingDates,
  addVisitingDates,
  updateVisitingDates,
  removeVisitingDates,
} from '../../api/doctorApi.js'

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const empty = { weekday: '', start_time: '', end_time: '' }
const fields = { weekday: 'Day of the week', start_time: 'Start time', end_time: 'End time' }
const panel = 'min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const field = 'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#075FBD] '
const time = value => value.slice(0, 5)
const active = doctor => Number(doctor.is_active) === 1
const type = doctor => doctor.employment_type === 'VISITING' ? 'Visiting' : 'Full-time'
const validTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)

function minutes(value) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

function validate(values, rows) {
  const errors = {}
  const { weekday, start_time: start, end_time: end } = values
  if (!days[Number(weekday) - 1]) errors.weekday = 'Choose a day.'
  if (!validTime(start)) errors.start_time = 'Enter a start time.'
  if (!validTime(end)) errors.end_time = 'Enter an end time.'
  if (Object.keys(errors).length) return errors
  if (minutes(end) - minutes(start) < 30) {
    errors.end_time = 'Choose an end time at least 30 minutes after the start on the same day.'
  } else {
    const clash = rows.find(r => Number(r.weekday) === Number(weekday) &&
      time(r.start_time) < end && time(r.end_time) > start)
    if (clash) errors.start_time = 'This doctor already works from ' + time(clash.start_time) +
      ' to ' + time(clash.end_time) + ' that day. Choose a different time.'
  }
  return errors
}

function validRow(row, doctorId) {
  return Number(row?.doctor_id) === Number(doctorId) && Number(row.availability_id) > 0 &&
    Boolean(days[Number(row.weekday) - 1]) && typeof row.start_time === 'string' &&
    typeof row.end_time === 'string' && validTime(time(row.start_time)) &&
    validTime(time(row.end_time)) && row.start_time < row.end_time
}

function Flash({ notice }) {
  if (!notice) return null
  if (notice.error) {
    return <p role="alert" className="mt-4 flex gap-2 rounded-xl border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
      <CircleAlert size={18} className="shrink-0" aria-hidden="true" />{notice.message}
    </p>
  }
  return <Toast.Provider duration={4500}>
    <Toast.Root key={notice.message} className="flex items-center gap-3 rounded-2xl border-l-4 border-teal-500 bg-white p-4 text-sm text-[#17263B] shadow-xl">
      <CheckCircle2 className="shrink-0 text-teal-600" aria-hidden="true" />
      <Toast.Description className="min-w-0 flex-1 break-words">{notice.message}</Toast.Description>
      <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
    </Toast.Root>
    <Toast.Viewport className="fixed right-4 top-20 z-[120] w-96 max-w-[calc(100vw_-_2rem)]" />
  </Toast.Provider>
}

export default function DoctorManagementPage({ ask, account, onBack, onStaff, onDirty, onSaving }) {
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [visitor, setVisitor] = useState(null)
  const [creating, setCreating] = useState(false)
  const [doctors, setDoctors] = useState(null)
  const [doctor, setDoctor] = useState(null)
  const [filter, setFilter] = useState('')
  const [rows, setRows] = useState(null)
  const [values, setValues] = useState(empty)
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState(null)
  const [status, setStatus] = useState('loading')
  const [online, setOnline] = useState(() => navigator.onLine)
  const [saving, setSaving] = useState(false)
  const [slow, setSlow] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const lock = useRef(false)
  const dirty = Object.values(values).some(Boolean)
  const loading = online && status === 'loading'
  const current = doctor ? rows : doctors
  const reload = () => setAttempt(n => n + 1)
  const canSave = doctor && active(doctor) && online && status === 'ready' && rows !== null && !saving

  useEffect(() => {
    function update() {
      setOnline(navigator.onLine)
      if (!navigator.onLine) setStatus(s => ['expired', 'denied'].includes(s) ? s : 'offline')
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!dirty && !saving) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, saving])

  useEffect(() => {
    if (!loading && !saving) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [loading, saving])

  useEffect(() => {
    if (!online || visitor || creating) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setStatus('loading')
      setSlow(false)
      try {
        const session = await getSession(signal)
        if (signal.aborted) return
        if (!session) { setStatus('expired'); return }
        if (session.username !== account.username || session.role_code !== account.role_code) {
          setStatus('denied')
          return
        }
        const { data } = doctor
          ? await getWeeklyHours(doctor.doctor_id, signal)
          : await getDoctors(signal)
        if (signal.aborted) return
        if (!Array.isArray(data)) throw Error()
        if (doctor) {
          if (!data.every(row => validRow(row, doctor.doctor_id))) throw Error()
          setRows(data)
        } else {
          if (!data.every(d => /^[1-9]\d*$/.test(String(d.doctor_id)) && d.full_name && d.doctor_number)) throw Error()
          setDoctors(data)
        }
        setStatus('ready')
      } catch (error) {
        if (signal.aborted) return
        if ([401, 419].includes(error.status)) setStatus('expired')
        else if (error.status === 403) setStatus('denied')
        else setStatus('failed')
      }
    }
    load()
    return () => controller.abort()
  }, [doctor, online, attempt, account.username, account.role_code, creating, visitor])

  async function select(next) {
    if (saving || (dirty && !(await ask('Discard changes?', 'Leave without saving the new hours?', 'Discard changes', true)))) return
    setEditing(null)
    setValues(empty)
    onDirty(false)
    setErrors({})
    setNotice(null)
    setRows(null)
    setStatus('loading')
    setDoctor(next)
  }

  function resetHours() {
    setEditing(null)
    setValues(empty)
    setErrors({})
    setNotice(null)
    onDirty(false)
  }

  async function edit(row) {
    if (!canSave || (dirty && !(await ask('Discard changes?', 'Discard the current form entries?', 'Discard changes', true)))) return
    setEditing(row)
    setValues({ weekday: String(row.weekday), start_time: time(row.start_time), end_time: time(row.end_time) })
    setErrors({})
    setNotice(null)
    onDirty(true)
    document.getElementById('hours-weekday')?.focus()
  }

  async function save(event, removeRow = null) {
    event.preventDefault()
    if (!canSave || lock.current || !navigator.onLine || (removeRow && dirty)) return
    const target = removeRow || editing
    const describe = row => days[row.weekday - 1] + ' from ' + time(row.start_time) + ' to ' + time(row.end_time)
    let summary = ''
    if (!removeRow) {
      const problems = validate(values, rows.filter(r => r.availability_id !== editing?.availability_id))
      setErrors(problems)
      setNotice(null)
      const first = Object.keys(problems)[0]
      if (first) {
        event.currentTarget.elements.namedItem(first)?.focus()
        return
      }
      summary = describe(values)
      if (editing && describe(editing) === summary) {
        setNotice({ error: true, message: 'Change the day or time before saving.' })
        return
      }
    }
    const question = removeRow ? 'Remove every ' + describe(target) :
      editing ? 'Change every ' + describe(editing) + ' to ' + summary : 'Add every ' + summary
    const approved = await ask(
      removeRow ? 'Remove weekly hours?' : 'Save weekly hours?',
      question + ' for ' + doctor.full_name + ' (Malawi time)? This change repeats every week.',
      removeRow ? 'Remove hours' : 'Save hours',
      Boolean(removeRow),
    )
    if (!approved || lock.current || !navigator.onLine) return
    setNotice(null)
    setRemoving(removeRow?.availability_id ?? null)
    lock.current = true
    setSaving(true)
    onSaving(true)
    setSlow(false)
    let sent = false
    try {
      const session = await getSession()
      if (!session) { setStatus('expired'); return }
      if (session.username !== account.username || session.role_code !== account.role_code) {
        setStatus('denied')
        return
      }
      sent = true
      const payload = removeRow ? {} : { ...values, weekday: Number(values.weekday) }
      if (target) {
        const seconds = t => t.length === 5 ? t + ':00' : t
        payload.original = { weekday: Number(target.weekday), start_time: seconds(target.start_time), end_time: seconds(target.end_time) }
      }
      const { data } = removeRow
        ? await removeWeeklyHours(doctor.doctor_id, target.availability_id, payload)
        : editing
          ? await updateWeeklyHours(doctor.doctor_id, target.availability_id, payload)
          : await addWeeklyHours(doctor.doctor_id, payload)
      if (target && (Number(data?.availability_id) !== Number(target.availability_id) ||
          Number(data?.doctor_id) !== Number(doctor.doctor_id))) throw Error()
      if (removeRow) {
        if (data.removed !== true) throw Error()
        setRows(old => old.filter(r => r.availability_id !== target.availability_id))
        setNotice({ message: 'Removed ' + describe(target) + ' from the weekly schedule.' })
        return
      }
      if (!validRow(data, doctor.doctor_id) || Number(data.weekday) !== Number(values.weekday) ||
          time(data.start_time) !== values.start_time || time(data.end_time) !== values.end_time) throw Error()
      setRows(old => [...(old || []).filter(r => Number(r.availability_id) !== Number(data.availability_id)), data]
        .sort((a,b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)))
      setEditing(null)
      setNotice({ message: 'Hours saved for ' + doctor.full_name + ' every ' + summary + '.' })
      setValues(empty)
      onDirty(false)
    } catch (error) {
      if ([401, 419].includes(error.status) || /session|sign in|token expired/i.test(error.message)) setStatus('expired')
      else if (error.status === 403 || /permission denied|forbidden/i.test(error.message)) setStatus('denied')
      else if (error.status === 429) setNotice({ error: true, message: error.message })
      else if (error.fields) {
        if (error.fields.stale?.[0]) {
          resetHours()
          setNotice({ error: true, message: error.fields.stale[0] })
          setStatus('loading')
          reload()
          return
        }
        if (error.fields.hours?.[0]) {
          setNotice({ error: true, message: error.fields.hours[0] })
          return
        }
        const issues = {}
        for (const key of Object.keys(fields)) {
          const message = error.fields[key]?.[0]
          if (message) issues[key] = /overlap/i.test(message)
            ? 'These hours overlap another shift. Refresh the list and choose another time.' : message
        }
        setErrors(issues)
        setNotice({ error: true, message: 'Check the day and times before saving again.' })
      } else {
        setStatus('failed')
        setNotice({ error: true, message: sent
          ? 'We could not confirm the save. Refresh and check the weekly hours before trying again.'
          : 'We could not check your sign-in. Refresh to try again. Your entries are still here.' })
      }
    } finally {
      setRemoving(null)
      lock.current = false
      onSaving(false)
      setSaving(false)
    }
  }

  if (visitor) return <VisitingDates ask={ask} doctor={visitor} account={account} online={online}
    onDirty={onDirty} onSaving={onSaving} onClose={weekly => {
      setVisitor(null)
      select(weekly ? visitor : null)
    }} />

  if (creating) return (
    <DoctorProfileForm ask={ask} account={account} onStaff={onStaff} online={online}
      onDirty={onDirty} onSaving={onSaving}
      onClose={number => {
        if (number) setFilter(number)
        setStatus('loading')
        setCreating(false)
      }} />
  )

  const matches = (doctors || []).filter(d =>
    (d.full_name + ' ' + d.doctor_number).toLowerCase().includes(filter.trim().toLowerCase()))
  const duration = minutes(values.end_time) - minutes(values.start_time)
  const denied = status === 'denied'
  if (denied || status === 'expired') return <section className={panel}>
    <h1 className="text-xl font-bold">{denied ? 'Access denied' : 'Sign in again'}</h1>
    <p role="alert" className="my-3 text-sm">{denied
      ? 'You need the same administrator account and permission to manage doctors.'
      : 'Your session ended. Keep this tab open to keep your entries. Sign in with the same account in a new tab, then return here.'}</p>
    <div className="flex flex-wrap gap-4">
      {!denied && <a href="/" target="_blank" rel="noopener noreferrer" className={link}>Open sign-in page</a>}
      <button className={button} disabled={!online} onClick={reload}>Check access again</button>
      <button className={link} onClick={onBack}>Back to overview</button>
    </div>
  </section>

  return <section className="space-y-4 text-[#17263B]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={doctor ? 'text-2xl font-bold tracking-tight' : 'sr-only'}>{doctor ? 'Weekly hours' : 'Doctors'}</h1>
      <div className="ml-auto flex flex-wrap gap-4">
        {!doctor && <button className={button} disabled={!online} onClick={() => setCreating(true)}>
          <UserPlus size={17} aria-hidden="true" /> Add doctor profile</button>}
        {doctor && <button className={link} disabled={saving} onClick={() => select(null)}>
          <ArrowLeft size={16} aria-hidden="true" /> All doctors</button>}
        <button className={link} disabled={!online || loading || saving} onClick={() => { setNotice(null); reload() }}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh</button>
      </div>
    </div>
    {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
      <WifiOff size={18} aria-hidden="true" /> You are offline. You can read the last loaded details. Reconnect to refresh or save.
    </p>}
    {status === 'failed' && <Flash notice={{ error: true, message: 'Could not confirm the latest details. Check your connection and click Refresh.' }} />}
    {(loading || saving) && slow && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm">
      {saving ? 'Waiting for confirmation. Keep this page open.' : 'Still loading. You can review any details already shown.'}
    </p>}
    {loading && !current && <div className={panel} role="status">
      <span className="sr-only">Loading {doctor ? 'weekly hours' : 'doctors'}…</span>
      <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
        <div className="h-9 w-1/3 rounded bg-slate-100" />
        {[1,2,3].map(n => <div key={n} className="h-14 rounded-xl bg-slate-100" />)}
      </div>
    </div>}
    {!doctor && doctors && <div className={panel}>
      <label htmlFor="doctor-filter" className="flex items-center gap-2 text-sm font-medium">
        <Search size={17} aria-hidden="true" /> Find a doctor by name or number
      </label>
      <input id="doctor-filter" type="search" className={field + 'max-w-md border-slate-300'}
        value={filter} onChange={e => setFilter(e.target.value)} />
      {!doctors.length ? <div className="mt-5 text-sm">
        <p>No doctor profiles have been added. Check that the doctor has a staff account first.</p>
        <button className={link + ' mt-2'} onClick={onStaff}>Open Staff Accounts</button>
      </div> : !matches.length ? <div role="status" className="mt-5 text-sm">
        No doctor matches that search. Check the spelling or try part of the name.{' '}
        <button className={link} onClick={() => setFilter('')}>Show all doctors</button>
      </div> : <ul className="mt-5 grid gap-4 xl:grid-cols-2">
        {matches.map(d => <li key={d.doctor_id} className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-50 text-[#075FBD]">
              <Stethoscope size={21} aria-hidden="true" />
            </span>
            <div><h2 className="font-semibold">{d.full_name}</h2>
              <p className="text-sm text-slate-600">{d.doctor_number} · {type(d)} · {active(d) ? 'Active' : 'Inactive'}</p>
              {d.consulting_room && <p className="text-sm text-slate-600">Room {d.consulting_room}</p>}
            </div>
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-slate-100 pt-3">
          <DoctorActions doctor={d} disabled={!online || loading} onChanged={reload} />
          <PatientListExport username={account.username} doctor={d} disabled={!online || loading} />
          {d.employment_type === 'VISITING' && active(d) && <button type="button" className={link}
            disabled={!online || loading} onClick={() => setVisitor(d)} aria-label={'Visiting dates for ' + d.full_name}>
            <CalendarDays size={17} aria-hidden="true" /> Visiting dates
          </button>}
          <button className={button} disabled={!online || loading} onClick={() => select(d)}
            aria-label={'Weekly hours for ' + d.full_name}><CalendarDays size={17} aria-hidden="true" /> Weekly hours</button></div>
        </li>)}
      </ul>}
    </div>}
    {doctor && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <article className={panel}>
        <h2 className="text-xl font-semibold">{doctor.full_name}</h2>
        <p className="mt-1 text-sm text-slate-600">{doctor.doctor_number} · {type(doctor)} · Malawi time</p>
        {doctor.employment_type === 'VISITING' && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">Appointments are available only during this doctor’s visiting dates.</p>}
        {rows && !rows.length && <p className="mt-4 text-sm">No weekly hours have been added. {active(doctor) ? 'Choose a day and times to add the first shift.' : 'This account is inactive.'}</p>}
        {rows?.length > 0 && <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="bg-[#F4F7FB]"><tr>{['Day','Start','End','Actions'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.availability_id}>
              <th scope="row" className="p-3 font-medium">{days[row.weekday - 1]}</th>
              <td className="p-3">{time(row.start_time)}</td><td className="p-3">{time(row.end_time)}</td>
              <td className="p-3"><div className="flex flex-wrap gap-3">
                <button type="button" className={link} disabled={!canSave}
                  aria-label={'Edit ' + days[row.weekday - 1] + ' ' + time(row.start_time)}
                  onClick={() => edit(row)}><Pencil size={15} aria-hidden="true" />Edit</button>
                <button type="button" className="inline-flex items-center gap-2 font-semibold text-red-700 hover:underline disabled:opacity-50"
                  aria-label={'Remove ' + days[row.weekday - 1] + ' ' + time(row.start_time)}
                  disabled={!canSave || dirty} onClick={event => save(event, row)}>
                  <Trash2 size={15} aria-hidden="true" />{removing === row.availability_id ? 'Removing…' : 'Remove'}
                </button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {dirty && <p className="mt-3 text-sm text-slate-600">Save or cancel your changes before removing hours.</p>}
        {!dirty && notice?.error && <Flash notice={notice} />}
      </article>
      {!active(doctor) ? <p className={panel}>This doctor’s account is inactive. Check Staff Accounts before adding hours.</p> :
      <form className={panel} onSubmit={save} noValidate>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Clock size={19} className="text-[#075FBD]" aria-hidden="true" />{editing ? 'Edit weekly hours' : 'Add weekly hours'}</h2>
        <p className="mt-1 text-sm text-slate-600">These hours repeat every week. Appointments last 30 minutes.</p>
        {Object.entries(fields).map(([key, label]) => {
          const props = {
            id: 'hours-' + key, name: key, value: values[key], required: true, disabled: saving,
            className: field + (errors[key] ? 'border-red-500' : 'border-slate-300'),
            'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? key + '-error' : undefined,
            onChange: e => {
              const next = { ...values, [key]: e.target.value }
              setValues(next)
              onDirty(Object.values(next).some(Boolean))
              setErrors({})
              setNotice(null)
            },
          }
          return <div className="mt-4" key={key}>
            <label htmlFor={props.id} className="text-sm font-medium">{label}</label>
            {key === 'weekday' ? <select {...props}><option value="">Choose a day</option>
              {days.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select>
              : <input type="time" {...props} />}
            {errors[key] && <p id={key + '-error'} role="alert" className="mt-1 text-sm text-red-800">{errors[key]}</p>}
          </div>
        })}
        {duration >= 30 && <p className="mt-3 text-sm text-slate-600">
          Up to {Math.floor(duration / 30)} appointments per shift.
          {duration % 30 !== 0 && ' The last ' + (duration % 30) + ' minutes will be unused.'}
        </p>}
        <button type="submit" className={button + ' mt-5 w-full'} disabled={!canSave}>
          <Save size={17} aria-hidden="true" />{saving && !removing ? 'Saving…' : editing ? 'Save changes' : 'Save hours'}
        </button>
        {(dirty || !notice?.error) && <Flash notice={notice} />}
        {dirty && <button type="button" disabled={saving} className={link + ' mt-4'} onClick={resetHours}>Cancel</button>}
      </form>}
    </div>}
  </section>
}

const profileLabels = {
  user_id: 'Staff account',
  doctor_number: 'Doctor number',
  telephone: 'Phone number',
  consulting_room: 'Room',
  employment_type: 'Type of work',
}

function DoctorProfileForm({ ask, account, online, onStaff, onClose, onDirty, onSaving }) {
  const [options, setOptions] = useState(null)
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState({})
  const [issues, setIssues] = useState({})
  const [notice, setNotice] = useState(null)
  const [saved, setSaved] = useState(null)
  const [saving, setSaving] = useState(false)
  const [slow, setSlow] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const lock = useRef(false)
  const dirty = Object.values(draft).some(v => v.trim())
  const busy = saving || (online && status === 'loading')
  const selected = options?.find(row => String(row.user_id) === draft.user_id)
  const canSave = status === 'ready' && online && !saving && !uncertain && options?.length > 0

  useEffect(() => {
    if (!dirty && !saving) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, saving])

  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [busy])

  useEffect(() => {
    if (!online || saved) return
    const controller = new AbortController()
    const { signal } = controller
    async function loadOptions() {
      setStatus('loading')
      setSlow(false)
      try {
        const session = await getSession(signal)
        if (signal.aborted) return
        if (!session) { setStatus('expired'); return }
        if (session.username !== account.username || session.role_code !== account.role_code) {
          setStatus('denied')
          return
        }
        const { data } = await getDoctorAccountOptions(signal)
        if (signal.aborted) return
        if (!Array.isArray(data) || data.some(row => !/^[1-9]\d*$/.test(String(row.user_id)) || !row.full_name)) throw Error()
        setOptions(data)
        setStatus('ready')
      } catch (error) {
        if (signal.aborted) return
        if ([401, 419].includes(error.status)) setStatus('expired')
        else if (error.status === 403) setStatus('denied')
        else setStatus('failed')
      }
    }
    loadOptions()
    return () => controller.abort()
  }, [online, saved, attempt, account.username, account.role_code])

  async function back() {
    if (saving || (dirty && !(await ask('Discard changes?', 'Leave without saving this doctor profile?', 'Discard changes', true)))) return
    onDirty(false)
    onClose(saved?.doctor_number)
  }

  async function submit(event) {
    event.preventDefault()
    if (!canSave || lock.current || !navigator.onLine || saved) return
    const data = {}
    const errors = {}
    for (const [key, label] of Object.entries(profileLabels)) {
      data[key] = (draft[key] || '').trim()
      if (!data[key]) errors[key] = 'Enter the ' + label.toLowerCase() + '.'
      else if (data[key].length > 30) errors[key] = 'Use up to 30 characters.'
    }
    if (!selected) errors.user_id = 'Choose an active Doctor account from the list.'
    if (!['FULL_TIME', 'VISITING'].includes(data.employment_type)) errors.employment_type = 'Choose full-time or visiting.'
    setNotice(null)
    setIssues(errors)
    if (Object.keys(errors).length) {
      event.currentTarget.elements.namedItem(Object.keys(errors)[0])?.focus()
      return
    }
    data.user_id = Number(selected.user_id)
    const approved = await ask(
      'Create doctor profile?',
      'Create profile ' + data.doctor_number + ' for ' + selected.full_name +
        ' (' + (selected.username || 'ID ' + selected.user_id) + ')? Check that this is the right account.',
      'Create profile',
    )
    if (!approved || lock.current || !navigator.onLine) return
    lock.current = true
    setSaving(true)
    onSaving(true)
    setSlow(false)
    let sent = false
    try {
      const session = await getSession()
      if (!session) { setStatus('expired'); return }
      if (session.username !== account.username || session.role_code !== account.role_code) {
        setStatus('denied')
        return
      }
      sent = true
      const response = await createDoctor(data)
      const result = response?.data
      if (!Number.isSafeInteger(result?.doctor_id) || result.doctor_id < 1 ||
          result.user_id !== data.user_id || result.doctor_number !== data.doctor_number) throw Error('unconfirmed')
      setSaved({ ...result, full_name: selected.full_name, visiting: data.employment_type === 'VISITING' })
      onDirty(false)
      setDraft({})
    } catch (error) {
      if ([401, 419].includes(error.status) || /session|sign in|token expired/i.test(error.message)) setStatus('expired')
      else if (error.status === 403 || /permission denied|forbidden/i.test(error.message)) setStatus('denied')
      else if (error.status === 429) setNotice({ error: true, message: error.message })
      else if (error.fields) {
        const problems = {}
        for (const key of Object.keys(profileLabels)) {
          if (error.fields[key]?.[0]) problems[key] = error.fields[key][0]
        }
        const conflict = error.fields.doctor_profile?.[0]
        setIssues(problems)
        setNotice({ error: true, message: conflict
          ? 'The account already has a profile or the doctor number is in use. Check the Doctors list and refresh the accounts.'
          : 'Check the highlighted fields and try again.' })
      } else if (sent) {
        setUncertain(true)
        setNotice({ error: true, message: 'We could not confirm the save. Check the Doctors list for this number before trying again.' })
      } else {
        setNotice({ error: true, message: 'We could not check your sign-in. Check your connection and try again.' })
      }
    } finally {
      lock.current = false
      setSaving(false)
      onSaving(false)
    }
  }

  if (saved) return <section className={panel}>
    <h1 className="text-xl font-bold">Doctor profile created</h1>
    <Flash notice={{ message: saved.full_name + ' is now listed as ' + saved.doctor_number + '.' }} />
    <p className="my-4 text-sm">Open the Doctors list and choose Weekly hours to set working times.
      {saved.visiting && ' Visiting doctors also need visiting dates before reception can book appointments.'}</p>
    <button type="button" onClick={back} className={button}>View doctor</button>
  </section>

  return <section className="space-y-4 text-[#17263B]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Add doctor profile</h1>
      <button type="button" onClick={back} disabled={saving} className={link}><ArrowLeft size={16} aria-hidden="true" /> All doctors</button>
    </div>
    {!online && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">You are offline. Your entries stay in this tab. Reconnect to refresh the accounts and save.</p>}
    {status === 'expired' || status === 'denied' ? <div className={panel}>
      <p role="alert" className="mb-3 text-sm">{status === 'expired'
        ? 'Your session ended. Keep this tab open. Sign in with the same account in a new tab, then return here.'
        : 'Use the same administrator account with permission to manage doctors.'}</p>
      <div className="flex flex-wrap gap-4">
        {status === 'expired' && <a className={link} href="/" target="_blank" rel="noopener noreferrer">Sign in</a>}
        <button className={link} disabled={!online} onClick={() => setAttempt(n => n + 1)}>Check access again</button>
      </div>
    </div> : <div className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Choose an active Doctor account that has no profile yet.</p>
        <button type="button" className={link} disabled={busy || !online || uncertain}
          onClick={() => setAttempt(n => n + 1)}><RefreshCw size={16} aria-hidden="true" /> Refresh accounts</button>
      </div>
      {status === 'failed' && <Flash notice={{ error: true, message: 'Could not load staff accounts. Check your connection and click Refresh accounts.' }} />}
      {busy && slow && <p role="status" className="mt-3 text-sm">{saving ? 'Waiting for confirmation. Keep this tab open.' : 'Still loading the account list. You can go back to All doctors.'}</p>}
      {status === 'loading' && !options && <div role="status" className="mt-4 space-y-4 motion-safe:animate-pulse">
        <span className="sr-only">Loading doctor accounts…</span>
        <div className="h-11 rounded-lg bg-slate-100" />
        <div className="grid grid-cols-2 gap-4">{[1,2,3,4].map(n => <div key={n} className="h-11 rounded-lg bg-slate-100" />)}</div>
      </div>}
      {options?.length === 0 && <div className="mt-4 rounded-xl bg-[#F4F7FB] p-4 text-sm">
        <p role="status">No active Doctor accounts are waiting for a profile. Create a staff account with the Doctor role first.</p>
        <button className={link + ' mt-3'} type="button" onClick={onStaff}>Open Staff Accounts</button>
      </div>}
      {(options?.length > 0 || dirty) && <form onSubmit={submit} noValidate className="mt-5">
        <fieldset disabled={saving || uncertain} className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">Doctor details</legend>
          {Object.entries(profileLabels).map(([key, label]) => {
            const props = {
              id: 'profile-' + key, name: key, required: true,
              value: key === 'user_id' && !selected ? '' : (draft[key] || ''),
              className: field + (issues[key] ? 'border-red-500' : 'border-slate-300'),
              'aria-invalid': Boolean(issues[key]), 'aria-describedby': issues[key] ? key + '-issue' : undefined,
              onChange: event => {
                const next = { ...draft, [key]: event.target.value }
                setDraft(next)
                onDirty(Object.values(next).some(v => v.trim()))
                setIssues(old => ({ ...old, [key]: '' }))
                setNotice(null)
              },
            }
            return <div key={key} className={key === 'user_id' ? 'sm:col-span-2' : ''}>
              <label className="text-sm font-medium" htmlFor={props.id}>{label}</label>
              {key === 'user_id' ? <select {...props}>
                <option value="">Choose a doctor</option>
                {options?.map(row => <option key={row.user_id} value={row.user_id}>
                  {row.full_name} ({row.username || 'ID ' + row.user_id})
                </option>)}
              </select> : key === 'employment_type' ? <select {...props}>
                <option value="">Choose a type</option>
                <option value="FULL_TIME">Full-time</option>
                <option value="VISITING">Visiting</option>
              </select> : <input {...props} type={key === 'telephone' ? 'tel' : 'text'} maxLength={30} autoComplete="off" />}
              {issues[key] && <p role="alert" id={key + '-issue'} className="mt-1 text-sm text-red-800">{issues[key]}</p>}
            </div>
          })}
        </fieldset>
        {draft.user_id && !selected && <p role="alert" className="mt-3 text-sm text-amber-900">The selected account is no longer available. Check the Doctors list before continuing.</p>}
        <button className={button + ' mt-5'} disabled={!canSave} type="submit">
          <UserPlus size={17} aria-hidden="true" />{saving ? 'Saving…' : 'Save doctor profile'}
        </button>
        <Flash notice={notice} />
      </form>}
    </div>}
  </section>
}

const blankDates = { start_date: '', end_date: '' }
const prettyDate = value => new Date(value + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})
const period = row => prettyDate(row.start_date) +
  (row.start_date === row.end_date ? '' : ' – ' + prettyDate(row.end_date))

function VisitingDates({ ask, doctor, account, online, onDirty, onSaving, onClose }) {
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null)
  const [dates, setDates] = useState(blankDates)
  const [notice, setNotice] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [stage, setStage] = useState('loading')
  const [busy, setBusy] = useState('')
  const lock = useRef(false)
  const dirty = Boolean(editing || dates.start_date || dates.end_date)
  const ready = online && stage === 'ready' && !busy
  const today = list?.today
  const started = editing && editing.start_date < today

  useEffect(() => {
    if (!dirty && !busy) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setStage('loading')
      try {
        await checkVisitSession(account, signal)
        const body = await getVisitingDates(doctor.doctor_id, signal)
        if (!validVisitList(body, doctor.doctor_id)) throw Error('load')
        if (signal.aborted) return
        setList(body)
        setStage('ready')
      } catch (error) {
        if (!signal.aborted) setStage([401, 403, 419].includes(error.status) || error.message === 'access' ? 'access' : 'failed')
      }
    }
    load()
    return () => controller.abort()
  }, [online, attempt, account, doctor.doctor_id])

  function reset(row = null) {
    setEditing(row)
    setDates(row ? { start_date: row.start_date, end_date: row.end_date } : blankDates)
    setNotice(null)
    onDirty(Boolean(row))
  }

  async function leave(weekly) {
    if (busy || (dirty && !(await ask('Discard changes?', 'Leave without saving these dates?', 'Discard changes', true)))) return
    onDirty(false)
    onClose(weekly)
  }

  async function save(remove = null) {
    if (!ready || lock.current || !navigator.onLine || (remove && dirty)) return
    const row = remove || editing
    const { start_date: start, end_date: end } = dates
    if (!remove) {
      let message
      if (!start || !end) message = 'Choose a start date and an end date.'
      else if (end < start) message = 'The end date must be on or after the start date.'
      else if ((!started && start < today) || end < today) message = 'Choose today or a future date.'
      else if (editing && start === editing.start_date && end === editing.end_date) message = 'Change a date before saving.'
      else if (list.data.some(v => v.visiting_schedule_id !== editing?.visiting_schedule_id &&
        start <= v.end_date && end >= v.start_date)) message = 'These dates overlap another visit.'
      if (message) { setNotice({ error: true, message }); return }
    }
    const question = remove ? 'Remove the visit on ' + period(remove) :
      editing ? 'Change the visit from ' + period(editing) + ' to ' + period(dates) : 'Add a visit on ' + period(dates)
    const approved = await ask(
      remove ? 'Remove visit?' : 'Save visiting dates?',
      question + ' for ' + doctor.full_name + '?',
      remove ? 'Remove visit' : 'Save visit',
      Boolean(remove),
    )
    if (!approved || lock.current || !navigator.onLine) return
    lock.current = true
    onSaving(true)
    setBusy(remove ? 'Removing…' : 'Saving…')
    setNotice(null)
    let sent = false
    try {
      await checkVisitSession(account)
      const payload = remove ? {} : { ...dates }
      if (row) {
        payload.original_start = row.start_date
        payload.original_end = row.end_date
      }
      sent = true
      const body = remove
        ? await removeVisitingDates(doctor.doctor_id, row.visiting_schedule_id, payload)
        : editing
          ? await updateVisitingDates(doctor.doctor_id, row.visiting_schedule_id, payload)
          : await addVisitingDates(doctor.doctor_id, payload)
      if (!validVisitList(body, doctor.doctor_id) ||
        body.action !== (remove ? 'REMOVED' : editing ? 'UPDATED' : 'CREATED')) throw Error('unknown')
      setList(body)
      reset()
      setNotice({ message: remove ? 'Visit removed.' : 'Visiting dates saved.' })
    } catch (error) {
      if (error.fields) {
        setNotice({ error: true, message: Object.values(error.fields).flat()[0] || 'Check the dates and try again.' })
      } else if (error.status === 429) {
        setNotice({ error: true, message: error.message })
      } else if ([401, 403, 419].includes(error.status) || /access|session|permission denied|sign in|token expired/i.test(error.message)) {
        setStage('access')
      } else {
        setStage('failed')
        setNotice({ error: true, message: sent ? 'We could not confirm the change. Refresh and check the dates before trying again.' :
          'We could not check your sign-in. Refresh to try again.' })
      }
    } finally {
      lock.current = false
      setBusy('')
      onSaving(false)
    }
  }

  return <section className="space-y-4 text-[#17263B]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Visiting dates</h1>
      <div className="flex flex-wrap gap-4">
        <button className={link} disabled={!!busy} onClick={() => leave(false)}><ArrowLeft size={16} />All doctors</button>
        <button className={link} disabled={!online || !!busy} onClick={() => leave(true)}><Clock size={16} />Weekly hours</button>
        <button className={link} disabled={!online || !!busy || stage === 'loading'} onClick={() => {
          setNotice(null); setAttempt(n => n + 1)
        }}><RefreshCw size={16} />Refresh</button>
      </div>
    </div>
    {!online ? <p role="alert">You are offline. Reconnect to check the dates.</p> :
      stage === 'access' ? <p role="alert">Sign in with the same administrator account and click Refresh.</p> :
      stage === 'failed' && !notice ? <p role="alert">Could not load visits. Click Refresh to try again.</p> :
      stage === 'loading' ? <div role="status" className="rounded-xl bg-slate-100 p-4 motion-safe:animate-pulse">Loading visits…</div> : null}
    {busy && <p role="status">{busy}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <article className={panel}>
        <h2 className="text-xl font-semibold">{doctor.full_name}</h2>
        <p className="mt-1 text-sm text-slate-600">{doctor.doctor_number} · Visiting · Malawi time</p>
        <p className="my-4 text-sm">Reception can book appointments only on dates that also match this doctor’s weekly hours.</p>
        {list && !list.data.length && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm">No visits yet. Add the first visit to get started.</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {list?.data.map(v => {
            const past = v.end_date < today
            return <li key={v.visiting_schedule_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold">{period(v)}</p>
                <p className="text-xs text-slate-600">{past ? 'Past' : v.start_date > today ? 'Upcoming' : 'In progress'}</p></div>
              {!past && <div className="flex gap-4">
                <button className={link} disabled={!ready || dirty} aria-label={'Edit ' + period(v)}
                  onClick={() => { reset(v); document.getElementById(v.start_date < today ? 'visit-end_date' : 'visit-start_date')?.focus() }}>
                  <Pencil size={15} />Edit</button>
                {v.start_date >= today && <button className="inline-flex items-center gap-2 font-semibold text-red-700 disabled:opacity-50"
                  aria-label={'Remove ' + period(v)} disabled={!ready || dirty} onClick={() => save(v)}>
                  <Trash2 size={15} />Remove</button>}
              </div>}
            </li>
          })}
        </ul>
        {!dirty && <Flash notice={notice} />}
      </article>
      <form className={panel} onSubmit={event => { event.preventDefault(); save() }}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays size={19} className="text-[#075FBD]" />
          {editing ? 'Edit visit' : 'Add visit'}</h2>
        <p className="mt-2 text-sm text-slate-600">{started ? 'This visit has started. You can change its end date.' :
          'Both dates are included. For a one-day visit, choose the same date twice.'}</p>
        {['start_date', 'end_date'].map(key => <label key={key} className="mt-4 block text-sm font-medium">
          {key === 'start_date' ? 'Start date' : 'End date'}
          <input id={'visit-' + key} type="date" required value={dates[key]} className={field + 'border-slate-300'}
            disabled={!ready || Boolean(started && key === 'start_date')}
            min={key === 'end_date' && dates.start_date > today ? dates.start_date : today}
            onChange={event => {
              const next = { ...dates, [key]: event.target.value }
              setDates(next)
              onDirty(Boolean(editing || next.start_date || next.end_date))
              setNotice(null)
            }} />
        </label>)}
        <button className={button + ' mt-5 w-full'} disabled={!ready} type="submit"><Save size={17} />
          {editing ? 'Save changes' : 'Save visit'}</button>
        {dirty && <button type="button" className={link + ' mt-4'} disabled={!!busy} onClick={() => reset()}>Cancel</button>}
        {dirty && <Flash notice={notice} />}
      </form>
    </div>
  </section>
}

async function checkVisitSession(account, signal) {
  const session = await getSession(signal)
  if (!session || session.username !== account.username || session.role_code !== account.role_code) throw Error('access')
}

function validVisitList(body, id) {
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value)
  return Number(body?.doctor_id) === Number(id) && date(body.today) && Array.isArray(body.data) &&
    body.data.every(v => Number(v?.visiting_schedule_id) > 0 && date(v.start_date) &&
      date(v.end_date) && v.end_date >= v.start_date)
}