import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, CircleAlert, Copy, Phone, UserPlus, Users, WifiOff } from 'lucide-react'
import { Toast } from 'radix-ui'
import { getSession } from '../../api/authApi.js'
import { getPatientDoctorOptions, registerPatient } from '../../api/patientApi.js'

const genderOptions = ['Male', 'Female', 'Other']
const main = [
  ['full_name', 'Full name', 150],
  ['date_of_birth', 'Date of birth', 10, 'date'],
  ['gender', 'Gender', 30],
  ['telephone', 'Phone number', 13, 'tel'],
  ['residential_address', 'Home address', 255],
  ['primary_doctor_id', 'Main doctor', 10, 'select'],
]
const kin = [
  ['next_of_kin.full_name', 'Full name', 150],
  ['next_of_kin.relationship', 'Relationship to patient', 60],
  ['next_of_kin.telephone', 'Phone number', 13, 'tel'],
]
const fields = [...main, ...kin]
const panel = 'rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50'
const action = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

function today() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return [year, month, day].join('-')
}

function prepare(values, doctors) {
  const errors = {}
  const data = { next_of_kin: {} }
  for (const [name, label, max, type] of fields) {
    const value = (values[name] || '').trim()
    if (name === 'gender' && !genderOptions.includes(value)) errors[name] = 'Choose a gender.'
    else if (!value) errors[name] = type === 'select' ? 'Choose a doctor.' : 'Enter the ' + label.toLowerCase() + '.'
    else if (value.length > max) errors[name] = 'Use up to ' + max + ' characters.'
    else if (type === 'tel' && !/^(0|\+265)(88|89|98|99)\d{7}$/.test(value)) {
      errors[name] = 'Use 088, 089, 098 or 099 followed by 7 digits, or replace the first 0 with +265. Leave out spaces and dashes.'
    } else if (type === 'date' && (value < '1000-01-01' || value > today())) {
      errors[name] = 'Choose a valid date of birth on or before today.'
    } else if (type === 'select' && !doctors.some(d => String(d.doctor_id) === value)) {
      errors[name] = 'Choose a doctor from the current list.'
    }
    if (name.startsWith('next_of_kin.')) data.next_of_kin[name.split('.')[1]] = value
    else data[name] = type === 'select' ? Number(value) : value
  }
  return { errors, data }
}

export default function PatientRegistrationPage({ onBack, setDirty, setSaving }) {
  const [values, setValues] = useState({})
  const [errors, setErrors] = useState({})
  const [online, setOnline] = useState(() => navigator.onLine)
  const [doctors, setDoctors] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [notice, setNotice] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [saved, setSaved] = useState(null)
  const [copy, setCopy] = useState('')
  const lock = useRef(false)
  const form = useRef(null)
  const title = useRef(null)
  const owner = useRef(null)
  const dirty = Object.values(values).some(Boolean)
  const loading = status === 'loading' && online
  const expired = status === 'expired'
  const denied = status === 'denied'

  useEffect(() => {
    function connection() {
      setOnline(navigator.onLine)
      if (!navigator.onLine) setStatus(old => ['expired','denied'].includes(old) ? old : 'offline')
    }
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    return () => {
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
    }
  }, [])

  useEffect(() => {
    if (!dirty && !busy) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])

  useEffect(() => {
    if (!loading && !busy) return
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => clearTimeout(timer)
  }, [loading, busy])

  useEffect(() => {
    if (!online || saved) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setSlow(false)
      setStatus('loading')
      try {
        const session = await getSession(signal)
        if (signal.aborted) return
        if (!session) { setStatus('expired'); return }
        if (session.role_code !== 'HEALTH_CARE_ATTENDANT' ||
            (owner.current && owner.current !== session.username)) {
          setStatus('denied')
          return
        }
        owner.current = session.username
        const { data } = await getPatientDoctorOptions(signal)
        if (signal.aborted) return
        if (!Array.isArray(data) || data.some(d => !d.doctor_id || !d.full_name)) throw Error()
        setDoctors(data)
        setStatus(data.length ? 'ready' : 'empty')
      } catch (error) {
        if (signal.aborted) return
        if ([401, 419].includes(error.status)) setStatus('expired')
        else if (error.status === 403) setStatus('denied')
        else setStatus('failed')
      }
    }
    load()
    return () => controller.abort()
  }, [attempt, online, saved])

  function report(problems) {
    setErrors(problems)
    const first = fields.find(([name]) => problems[name])
    if (first) requestAnimationFrame(() => form.current?.elements.namedItem(first[0])?.focus())
    setNotice('Check the highlighted fields and try again.')
  }

  async function submit(event) {
    event.preventDefault()
    if (lock.current || uncertain || saved || !navigator.onLine || status !== 'ready') return
    const { data, errors: problems } = prepare(values, doctors)
    if (Object.keys(problems).length) { report(problems); return }
    lock.current = true
    setBusy(true)
    setSaving(true)
    setNotice('')
    setSlow(false)
    setErrors({})
    let sent = false
    try {
      const session = await getSession()
      if (!session) { setStatus('expired'); return }
      if (session.username !== owner.current || session.role_code !== 'HEALTH_CARE_ATTENDANT') {
        setStatus('denied')
        return
      }
      sent = true
      const result = await registerPatient(data)
      const record = result?.data
      if (!Number.isSafeInteger(record?.patient_id) || record.patient_id <= 0 ||
          typeof record.patient_number !== 'string' || !record.patient_number.startsWith('PAT-')) throw Error()
      setDirty(false)
      setValues({})
      setSaved(record.patient_number)
      requestAnimationFrame(() => title.current?.focus())
    } catch (cause) {
      const problems = {}
      for (const [name] of fields) {
        const message = cause.fields?.[name]?.[0]
        if (message) problems[name] = message
      }
      if (Object.keys(problems).length) {
        report(problems)
        if (problems.primary_doctor_id) setAttempt(n => n + 1)
      } else if ([401, 419].includes(cause.status)) setStatus('expired')
      else if (cause.status === 403) setStatus('denied')
      else if (cause.status === 429) setNotice('Please wait a minute before trying again.')
      else if (cause.status === 422) setNotice('Check the patient details and try again.')
      else if (!sent) setNotice('We could not check your sign-in. Check your connection and try again.')
      else {
        setUncertain(true)
        setNotice('We could not confirm whether the patient was saved. Ask reception to check the patient list by name and date of birth before trying again.')
      }
    } finally {
      setBusy(false)
      setSaving(false)
      lock.current = false
    }
  }

  function renderField([name, label, max, type = 'text']) {
    const id = 'register-' + name.replace('.', '-')
    const props = {
      id, name, required: true, value: values[name] ?? '',
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? id + '-error' : undefined,
      className: 'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#075FBD] disabled:bg-slate-50 ' +
        (errors[name] ? 'border-red-600' : 'border-slate-300'),
      onChange: event => {
        const next = { ...values, [name]: event.target.value }
        setValues(next)
        setDirty(Object.values(next).some(Boolean))
        setErrors(old => ({ ...old, [name]: '' }))
        setNotice('')
      },
    }
    return (
      <div key={name} className="min-w-0">
        <label className="text-sm font-medium" htmlFor={id}>{label}</label>
        {name === 'gender' ? (
          <select {...props}>
            <option value="">Choose a gender</option>
            {genderOptions.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
        ) : type === 'select' ? (
          loading && !doctors.length
            ? <div role="status" className="mt-2 h-11 rounded-lg bg-slate-100 motion-safe:animate-pulse"><span className="sr-only">Loading doctors…</span></div>
            : <select {...props} disabled={status !== 'ready'}>
                <option value="">Choose a doctor</option>
                {doctors.map(d => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} ({d.doctor_number})</option>)}
              </select>
        ) : <input {...props} type={type} maxLength={max} autoComplete="off"
              max={type === 'date' ? today() : undefined}
              placeholder={type === 'tel' ? '088, 089, 098 or 099 followed by 7 digits' : undefined} />}
        {errors[name] && <p id={id + '-error'} className="mt-1 text-sm text-red-800">{errors[name]}</p>}
      </div>
    )
  }

  if (saved) return (
    <section className={panel}>
      <Toast.Provider duration={4500}>
        <Toast.Root className="flex items-center gap-3 rounded-2xl border-l-4 border-teal-500 bg-white p-4 text-sm text-[#17263B] shadow-xl">
          <CheckCircle2 aria-hidden="true" className="shrink-0 text-teal-600" />
          <Toast.Description className="flex-1">Patient registered successfully.</Toast.Description>
          <Toast.Close type="button" aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="fixed right-4 top-20 z-[120] w-96 max-w-[calc(100vw_-_2rem)]" />
      </Toast.Provider>
      <div role="status" className="rounded-xl border-l-4 border-teal-600 bg-teal-50 p-4 text-teal-950">
        <h1 ref={title} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold">
          <CheckCircle2 aria-hidden="true" /> Patient number
        </h1>
        <p className="mt-3 text-sm">Give this number to reception to book an appointment.</p>
        <p className="mt-2 select-all break-all font-semibold">{saved}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-4">
        <button className={link} type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(saved); setCopy('Number copied.') }
          catch { setCopy('Select the number above and copy it manually.') }
        }}><Copy size={16} aria-hidden="true" /> Copy patient number</button>
        <button className={action} type="button" onClick={() => {
          setStatus('loading'); setCopy(''); setSaved(null)
        }}>Register another patient</button>
        <button className={link} type="button" onClick={onBack}>Overview</button>
      </div>
      <p role="status" className="mt-2 text-sm">{copy}</p>
    </section>
  )

  return (
    <section aria-labelledby="registration-heading" className="space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="registration-heading" className="text-2xl font-bold tracking-tight">Register Patient</h1>
        <button type="button" disabled={busy} onClick={onBack} className={link}><ArrowLeft size={16} aria-hidden="true" /> Overview</button>
      </div>
      {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <WifiOff size={18} aria-hidden="true" /> You are offline. Your entries stay in this tab. Reconnect to load doctors and save.
      </p>}
      {(expired || denied) && <div role="alert" className="rounded-xl border-l-4 border-amber-500 bg-amber-50 p-4 text-sm">
        {expired ? <>Your session ended. Keep this tab open. <a className={link} href="/" target="_blank" rel="noopener noreferrer">Sign in again in a new tab</a> with the same account, then return here. </>
          : 'Only the same attendant with permission to register patients can continue. Go back to Overview or ask your administrator for help. '}
        <button type="button" className={link} disabled={!online} onClick={() => setAttempt(n => n + 1)}>Check access again</button>
      </div>}
      <form ref={form} onSubmit={submit} noValidate autoComplete="off" className="space-y-4" hidden={expired || denied}>
        <fieldset className={panel + ' min-w-0'} disabled={busy || uncertain}>
          <legend className="sr-only">Patient details</legend>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="text-[#075FBD]" size={20} aria-hidden="true" /> Patient details</h2>
          <p className="mt-1 text-sm text-slate-600">All fields are required. Check for an existing patient number before registering someone new.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{main.map(renderField)}</div>
          {online && ['empty','failed'].includes(status) && <div role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            {status === 'empty' ? 'No active doctors are listed. Ask the administrator to add a doctor. ' : 'Could not load doctors. Check your connection. '}
            <button type="button" onClick={() => setAttempt(n => n + 1)} className={link}>Reload doctors</button>
          </div>}
          {loading && slow && <p role="status" className="mt-3 text-sm">Still loading doctors. You can fill in the other details while you wait.</p>}
        </fieldset>
        <fieldset className={panel + ' min-w-0'} disabled={busy || uncertain}>
          <legend className="sr-only">Next of kin</legend>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Phone size={18} className="text-teal-700" aria-hidden="true" /> Next of kin</h2>
          <p className="mt-1 text-sm text-slate-600">Enter one person the clinic can contact for this patient.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{kin.map(renderField)}</div>
        </fieldset>
        <button type="submit" className={action} disabled={busy || uncertain || !online || status !== 'ready'}>
          <UserPlus size={18} aria-hidden="true" /> {busy ? 'Saving…' : 'Register patient'}
        </button>
        {busy && slow && <p role="status" className="text-sm">Waiting for confirmation. Keep this tab open and avoid submitting again.</p>}
        {notice && <div role="alert" className="rounded-xl border-l-4 border-red-600 bg-red-50 p-4 text-sm text-red-950">
          <p className="flex items-start gap-2"><CircleAlert size={18} className="shrink-0" aria-hidden="true" />{notice}</p>
          {uncertain && <button type="button" className={link + ' mt-3'} onClick={() => {
            setUncertain(false); setNotice('')
          }}>I checked and no record was found. Enable the form.</button>}
        </div>}
      </form>
    </section>
  )
}
