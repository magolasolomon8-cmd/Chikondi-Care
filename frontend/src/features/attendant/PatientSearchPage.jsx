import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, CheckCircle2, CircleAlert, Copy, Pencil, Search, UserPlus, WifiOff,
} from 'lucide-react'
import { AlertDialog, Toast } from 'radix-ui'
import { getSession } from '../../api/authApi.js'
import { searchPatients, getPatient } from '../../api/patientApi.js'
import { PatientEditForm } from './PatientEditForm.jsx'
import { PageSizeSelect } from '../../components/PageSizeSelect.jsx'

const card = 'min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50'
const field = 'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#075FBD] '
const options = {
  name: 'Name',
  patient_number: 'Patient number',
  date_of_birth: 'Date of birth',
}
function searchProblem(by, value) {
  if (!value) return 'Enter the patient’s ' + options[by].toLowerCase() + '.'
  if (by === 'name' && value.length < 2) return 'Enter at least two letters of the name.'
  if (by === 'date_of_birth' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Choose a valid date of birth.'
  return ''
}

function checkPatient(data, row) {
  if (!data || String(data.patient_id) !== String(row.patient_id) ||
      data.patient_number !== row.patient_number || typeof data.telephone !== 'string' ||
      typeof data.residential_address !== 'string') throw Error('Invalid patient')
  return data
}

function Loading({ details }) {
  return <div role="status" className={card}>
    <span className="sr-only">{details ? 'Opening patient details…' : 'Finding patients…'}</span>
    <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
      <div className="h-5 w-40 rounded bg-slate-200" />
      {details ? <div className="grid gap-4 sm:grid-cols-2">
        {[1,2,3,4].map(n => <div key={n} className="h-12 rounded-lg bg-slate-100" />)}
      </div> : [1,2,3].map(n => <div key={n} className="h-10 rounded-lg bg-slate-100" />)}
    </div>
  </div>
}

export default function PatientSearchPage({ account, setDirty, setSaving, onBack, onRegister }) {
  const [by, setBy] = useState('name')
  const [term, setTerm] = useState('')
  const [result, setResult] = useState(null)
  const [patient, setPatient] = useState(null)
  const [editing, setEditing] = useState(false)
  const [perPage, setPerPage] = useState(20)
  const [dirty, setEdited] = useState(false)
  const [writing, setWriting] = useState(false)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [discard, setDiscard] = useState('')
  const [stage, setStage] = useState('')
  const [slow, setSlow] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [access, setAccess] = useState('')
  const [copy, setCopy] = useState('')
  const active = useRef(null)
  const input = useRef(null)
  const busy = Boolean(stage)

  useEffect(() => {
    function update() { setOnline(navigator.onLine) }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      active.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [busy])

  useEffect(() => {
    if (!dirty && !writing) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, writing])

  function problem(error) {
    if ([401,419].includes(error.status) || /session|sign in|token expired/i.test(error.message)) {
      setAccess('expired')
    } else if (error.status === 403 || /permission denied|forbidden/i.test(error.message)) {
      setAccess('denied')
    } else if (error.status === 404) {
      setFeedback({ error: 'This record could not be found. Return to the results and search again.' })
    } else {
      setFeedback({ error: error instanceof TypeError
        ? 'Could not reach ChikondiCare. Check your connection and try again.'
        : 'Could not load the patient information. Try again or ask the administrator for help.' })
    }
  }

  async function sameAccount() {
    const current = await getSession()
    if (!current) { setAccess('expired'); return false }
    if (current.username !== account.username || current.role_code !== account.role_code) {
      setAccess('denied')
      return false
    }
    return true
  }

  async function load(row = null, page = 1, size = perPage) {
    if (!online || active.current || busy) return
    const value = term.trim()
    const message = searchProblem(by, value)
    if (message) {
      setErrors({ term: message })
      input.current?.focus()
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    active.current = controller
    setErrors({})
    setFeedback(null)
    setSlow(false)
    setStage(row ? 'details' : 'results')
    try {
      if (row) {
        const response = await getPatient(row.patient_id, signal)
        if (!signal.aborted) {
          setPatient(checkPatient(response.data, row))
          setCopy('')
        }
      } else {
        const body = await searchPatients({ [by]: value, page, per_page: size }, signal)

        if (signal.aborted) return
        if (!Array.isArray(body.data) || body.page !== page || typeof body.has_more !== 'boolean' ||
            body.data.some(r => !/^[1-9]\d*$/.test(String(r.patient_id)) || !r.patient_number)) throw Error('Invalid result')
        setResult(body)
      }
    } catch (error) {
      if (!signal.aborted) problem(error)
    } finally {
      if (active.current === controller) {
        active.current = null
        setStage('')
      }
    }
  }

  function resetSearch(nextBy, nextTerm) {
    setBy(nextBy)
    setTerm(nextTerm)
    setResult(null)
    setErrors({})
    setFeedback(null)
  }

  function exitEdit(destination, confirmed = false) {
    if (writing) return
    if (dirty && !confirmed) {
      setDiscard(destination)
      return
    }
    setDiscard('')
    setDirty(false)
    setEdited(false)
    setEditing(false)
    setFeedback(null)
    if (destination === 'results') setPatient(null)
  }

  // Reload the record after saving, so the screen shows what was stored.
  async function saved() {
    setDirty(false)
    setEdited(false)
    setEditing(false)
    try {
      setPatient((await getPatient(patient.patient_id)).data)
      setFeedback({ success: 'Patient details saved. The patient number stays the same.' })
    } catch (error) {
      problem(error)
    }
  }

  const notice = feedback?.error ? (
    <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
      <CircleAlert size={18} aria-hidden="true" />{feedback.error}
    </p>
  ) : feedback?.success ? (
    <Toast.Provider duration={4500}>
      <Toast.Root className="flex items-center gap-3 rounded-2xl border-l-4 border-teal-500 bg-white p-4 text-sm text-[#17263B] shadow-xl">
        <CheckCircle2 className="shrink-0 text-teal-600" aria-hidden="true" />
        <Toast.Description className="flex-1">{feedback.success}</Toast.Description>
        <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
      </Toast.Root>
      <Toast.Viewport className="fixed left-1/2 top-4 -translate-x-1/2 z-[120] w-96 max-w-[calc(100vw_-_2rem)]" />
    </Toast.Provider>
  ) : null

  if (access) return <div className={card}>
    <h1 className="text-xl font-semibold">{access === 'expired' ? 'Please sign in again' : 'Access denied'}</h1>
    <p role="alert" className="mt-2 text-sm">
      {access === 'expired' ? 'Keep this tab open to keep your changes. Sign in with the same account in a new tab, then return here.'
        : 'You need the same staff account and permission to view patient records. Ask your administrator for help.'}
    </p>
    <div className="mt-4 flex flex-wrap gap-4">
      {access === 'expired' && <>
        <a className={link} href="/" target="_blank" rel="noopener noreferrer">Sign in</a>
        <button className={button} disabled={!online} onClick={async () => {
          try {
            if (!await sameAccount()) return
            if (patient) checkPatient((await getPatient(patient.patient_id)).data, patient)
            setFeedback(null)
            setAccess('')
            if (!patient) setResult(null)
          } catch (error) { problem(error) }
        }}>Check sign-in</button>
      </>}
      <button className={link} onClick={onBack}>Back to overview</button>
    </div>
    {notice}
  </div>

  return (
    <section className="space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{patient ? 'Patient details' : 'Find Patient'}</h1>
        <button className={link} disabled={busy} onClick={() => {
          if (!patient) onBack()
          else exitEdit('results')
        }}><ArrowLeft size={16} aria-hidden="true" />{patient ? 'Back to results' : 'Overview'}</button>
      </div>
      {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <WifiOff size={18} aria-hidden="true" /> You are offline. You can read the last loaded details and keep typing. Reconnect to search or save.
      </p>}
      {busy && slow && <div role="status" className="rounded-xl bg-blue-50 p-3 text-sm">
        {'Still waiting for the clinic server. '}
        {<button className={link} onClick={() => {
          active.current?.abort()
          active.current = null
          setStage('')
        }}>Cancel request</button>}
      </div>}
      {!patient ? <>
        <form className={card} onSubmit={event => { event.preventDefault(); load() }} noValidate>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">Search by
              <select className={field + 'border-slate-300'} value={by} disabled={busy}
                onChange={e => resetSearch(e.target.value, '')}>
                {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="min-w-0 flex-auto text-sm font-medium sm:max-w-md">{options[by]}
              <input ref={input} type={by === 'date_of_birth' ? 'date' : 'text'} autoComplete="off"
                value={term} maxLength={by === 'patient_number' ? 30 : 150} readOnly={busy} required
                aria-invalid={Boolean(errors.term)} aria-describedby={errors.term ? 'term-error' : undefined}
                onChange={event => resetSearch(by, event.target.value)}
                className={field + (errors.term ? 'border-red-500' : 'border-slate-300')} />
            </label>
            <button className={button} disabled={busy || !online}><Search size={16} aria-hidden="true" />Search</button>
          </div>
          {errors.term && <p role="alert" id="term-error" className="mt-2 text-sm text-red-800">{errors.term}</p>}
          {!result && !busy && !feedback && <p className="mt-3 text-sm text-slate-600">Start with part of a name, a full patient number or a date of birth.</p>}
          {notice}
        </form>
        {busy && <Loading details={stage === 'details'} />}
        {result && !busy && <div className={card}>
          {feedback?.error && <p className="mb-3 text-sm text-slate-600">Showing the last results loaded.</p>}
          {!result.data.length ? <div role="status">
            <h2 className="font-semibold">No patients found</h2>
            <p className="mt-2 text-sm text-slate-600">{result.page > 1 ? 'Go back one page.' : by === 'name'
              ? 'Check the spelling or try just the surname.' : 'Check the number or date, or try searching by name.'}</p>
            <button className={link + ' mt-4'} onClick={() => { resetSearch('name', ''); input.current?.focus() }}>Try another name</button>
            {result.page === 1 && <button className={link + ' ml-5'} onClick={onRegister}><UserPlus size={16} aria-hidden="true" />Register a new patient</button>}
          </div> : <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-[#F4F7FB]"><tr>{['Full name','Patient number','Date of birth','Action'].map(label =>
                <th scope="col" key={label} className="p-3">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{result.data.map(row =>
                <tr key={row.patient_id}><th scope="row" className="p-3 font-medium">{row.full_name}</th>
                  <td className="p-3">{row.patient_number}</td><td className="whitespace-nowrap p-3">{row.date_of_birth}</td>
                  <td className="p-3"><button className={link} disabled={!online} onClick={() => load(row)}
                    aria-label={'View details for ' + row.full_name + ' ' + row.patient_number}>View details</button></td>
                </tr>)}</tbody>
            </table>
          </div>}
          <div className="mt-4 flex justify-end">
            <PageSizeSelect value={perPage} disabled={!online} onChange={(size) => {
              setPerPage(size)
              load(null, 1, size)
            }} />
          </div>
          {(result.page > 1 || result.has_more) && <div className="mt-4 flex items-center justify-end gap-4 text-sm">
            <button className={link} disabled={!online || result.page === 1} onClick={() => load(null, result.page - 1)}>Previous</button>
            Page {result.page}
            <button className={link} disabled={!online || !result.has_more || result.page >= 10000} onClick={() => load(null, result.page + 1)}>Next</button>
          </div>}
        </div>}
      </> : <>
        <article className={card}>
          <h2 className="text-lg font-bold">{patient.full_name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
            <span className="select-all break-all">{patient.patient_number}</span>
            <button className={link} onClick={async () => {
              try { await navigator.clipboard.writeText(patient.patient_number); setCopy('Number copied.') }
              catch { setCopy('Select the patient number and copy it manually.') }
            }}><Copy size={15} aria-hidden="true" /> Copy number</button>
            <span role="status">{copy}</span>
          </div>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[['Date of birth',patient.date_of_birth],['Gender',patient.gender],['Doctor',patient.doctor_name],
              ['Phone number',patient.telephone],['Home address',patient.residential_address]].map(([label,value]) =>
              <div key={label}><dt className="text-slate-600">{label}</dt><dd className="break-words font-medium">{value ?? 'Not recorded'}</dd></div>)}
          </dl>
          <h3 className="mt-5 border-t border-slate-100 pt-4 font-semibold">Next of kin</h3>
          <p className="mt-1 text-sm">{patient.next_of_kin ? [patient.next_of_kin.full_name,patient.next_of_kin.relationship,patient.next_of_kin.telephone].join(' · ') : 'No contact was recorded.'}</p>
          {!editing && <>
            <button className={button + ' mt-5'} onClick={() => {
              setFeedback(null)
              setEditing(true)
            }}><Pencil size={16} aria-hidden="true" /> Edit details</button>
            {notice}
          </>}
        </article>
        {editing && <PatientEditForm
          patient={patient}
          online={online}
          onDirty={() => { setEdited(true); setDirty(true) }}
          onSaving={(value) => { setWriting(value); setSaving(value) }}
          onSaved={saved}
          onCancel={() => exitEdit('details')}
        />}
      </>}
      <AlertDialog.Root open={Boolean(discard)} onOpenChange={open => { if (!open) setDiscard('') }}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[131] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 text-[#17263B] shadow-xl">
            <AlertDialog.Title className="text-lg font-semibold">Discard changes?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-sm text-slate-600">
              Your changes to this patient’s details will be lost.
            </AlertDialog.Description>
            <div className="mt-6 flex flex-wrap justify-end gap-4">
              <AlertDialog.Cancel className={link}>Keep editing</AlertDialog.Cancel>
              <AlertDialog.Action className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800" onClick={() => exitEdit(discard, true)}>Discard changes</AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  )
}