import { useEffect, useRef, useState } from 'react'
import { Dialog, Toast } from 'radix-ui'
import { CalendarClock, CircleCheck, CirclePause, History, Plus, RefreshCw, Stethoscope } from 'lucide-react'
import {
  getConsultationFees, getConsultationFeeHistory, createConsultationType,
  scheduleConsultationFee, updateConsultationTypeStatus,
} from '../../api/consultationFeesApi.js'

const panel = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100'
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const secondary = button + ' border border-slate-200 bg-white text-[#075FBD] hover:bg-blue-50'
const primary = button + ' bg-[#075FBD] text-white hover:bg-blue-800'
const input = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-slate-900 focus:outline-2 focus:outline-blue-600'
const filters = [
  ['All types', Stethoscope, 'bg-[#075FBD] text-white', () => true],
  ['Available', CircleCheck, 'bg-[#08BFB8]', r => r.available_for_consultation],
  ['Upcoming fees', CalendarClock, 'bg-[#A89AFB]', r => r.next_fee_setting_id != null],
  ['Inactive', CirclePause, 'bg-[#FFAA83]', r => !r.is_active],
]
const formatter = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function money(value) {
  return value == null ? '—' : 'MWK ' + formatter.format(value)
}

function useFees(id, page = 1) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState(null)
  const key = [id, page, version].join('/')
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      try {
        const report = id == null
          ? await getConsultationFees(signal)
          : await getConsultationFeeHistory(id, page, signal)
        if (!Array.isArray(report?.data) || !report.business_date || report.currency !== 'MWK') {
          throw Error('Incomplete fee details. Refresh to try again.')
        }
        if (!signal.aborted) setResult({ key, report })
      } catch (e) {
        if (!signal.aborted) setResult({ key, error: e.message || 'Could not load fees.' })
      }
    }
    load()
    return () => controller.abort()
  }, [id, page, key])
  return { ...(result?.key === key ? result : {}), refresh: () => setVersion(v => v + 1) }
}

function FeeHistory({ row }) {
  const [page, setPage] = useState(1)
  const { report, error, refresh } = useFees(row.consultation_type_id, page)
  if (error) return <div role="alert">{error} <button className={secondary} onClick={refresh}>Retry</button></div>
  if (!report) return <p role="status">Loading history…</p>
  return <>
    <p className="text-sm text-slate-600">As of {report.business_date} · Malawi time</p>
    {!report.data.length && <p>No fee records on this page.</p>}
    {report.data.map(f => (
      <article key={f.fee_setting_id} className="rounded-xl border border-slate-200 p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-lg">{money(f.fee_amount)}</strong>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{f.status}</span>
        </div>
        <p className="my-2">From {f.effective_from}{f.effective_to && ' through ' + f.effective_to}</p>
        <p>{f.available_for_consultation ? 'Available now' : 'Currently unavailable'}</p>
        <p className="mt-2 text-slate-600">Set by {f.set_by_name || 'Staff #' + f.set_by} · {f.created_at}</p>
      </article>
    ))}
    <div className="flex items-center justify-between text-sm">
      <button className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      Page {page}
      <button className={secondary} disabled={!report.has_more || page >= 10000} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </>
}

function payloadFor(mode, row, fields) {
  if (mode === 'status') return { expected_is_active: row.is_active, is_active: !row.is_active }
  const fee = { fee_amount: fields.fee_amount.trim(), effective_from: fields.effective_from }
  if (mode === 'create') return {
    ...fee, type_code: fields.type_code.trim().toUpperCase(), type_name: fields.type_name.trim(),
  }
  return {
    ...fee, expected_current_fee_setting_id: row.current_fee_setting_id,
    expected_next_fee_setting_id: row.next_fee_setting_id,
  }
}

function FeeDialog({ mode, row, today, close, saved }) {
  const creating = mode === 'create'
  const status = mode === 'status'
  const history = mode === 'history'
  const title = creating ? 'New consultation type' : history ? 'Fee history'
    : status ? (row.is_active ? 'Deactivate type' : 'Activate type') : 'Schedule fee'
  const [fields, setFields] = useState({
    type_code: '', type_name: '', fee_amount: '', effective_from: creating ? today : '',
  })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const pending = useRef(false)

  function field(name, label, options) {
    const issue = errors[name]?.[0]
    return <label className="block text-sm font-semibold">
      {label}
      <input {...options} className={input} required value={fields[name]} disabled={busy}
        aria-invalid={!!issue} onChange={event => {
          setFields({ ...fields, [name]: event.target.value })
          setErrors({ ...errors, [name]: undefined })
        }} />
      {issue && <span className="block pt-1 text-red-700">{issue}</span>}
    </label>
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current || conflict) return
    const body = payloadFor(mode, row, fields)
    pending.current = true
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      const result = creating ? await createConsultationType(body)
        : status ? await updateConsultationTypeStatus(row.consultation_type_id, body)
          : await scheduleConsultationFee(row.consultation_type_id, body)
      saved(result.message || 'Changes saved.')
    } catch (e) {
      setErrors(e.fields || {})
      setMessage(e.message || 'Could not confirm the change. Refresh before trying again.')
      setConflict(e.status === 409 || !e.status || e.status >= 500)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function dismiss() {
    if (!pending.current) close(conflict)
  }

  return <Dialog.Root open onOpenChange={open => { if (!open) dismiss() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/45" />
      <Dialog.Content onInteractOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => { if (pending.current) event.preventDefault() }}
        className="fixed left-1/2 top-1/2 z-[101] max-h-[90dvh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
        <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
        <Dialog.Description className="break-words text-sm text-slate-600">
          {creating ? 'Enter the consultation details and initial fee.' : row.type_name + ' · ' + row.type_code}
        </Dialog.Description>
        {history ? <>
          <FeeHistory row={row} />
          <button className={secondary} onClick={dismiss}>Close</button>
        </> : <form onSubmit={submit} className="space-y-4">
          {creating ? <>
            {field('type_code', 'Code', { maxLength: 40, placeholder: 'e.g. FOLLOW_UP' })}
            {field('type_name', 'Consultation name', { maxLength: 100 })}
          </> : <div className="space-y-1 rounded-xl bg-blue-50 p-4 text-sm">
            <p>Current fee · <strong>{money(row.current_fee)}</strong></p>
            <p>Next fee · {row.next_effective_from ? money(row.next_fee) + ' from ' + row.next_effective_from : 'None scheduled'}</p>
          </div>}
          {status ? <p className="text-sm">{row.is_active
            ? 'Deactivate this type? It will become unavailable for new consultations. Its fee history and scheduled fees will remain.'
            : 'Activate this type? It will be available when it has a fee in effect.'}</p>
            : <>
              {field('fee_amount', creating ? 'Initial fee (MWK)' : 'New fee (MWK)', { inputMode: 'decimal', placeholder: '0.00' })}
              {field('effective_from', 'Effective from (Malawi time)', { type: 'date', min: today })}
              <p className="text-sm text-slate-600">Choose today or a later date. Existing fees are preserved.</p>
            </>}
          {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={dismiss}>{conflict ? 'Close and refresh' : 'Cancel'}</button>
            {!conflict && <button disabled={busy} className={status && row.is_active ? button + ' bg-red-700 text-white' : primary}>
              {busy ? 'Saving…' : creating ? 'Create type' : title}
            </button>}
          </div>
        </form>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function FeeAmount({ value, date }) {
  return <div>
    <strong className="tabular-nums">{money(value)}</strong>
    {date && <div className="mt-1 text-xs text-slate-600">From {date}</div>}
  </div>
}

function selectRows(rows, filter, query) {
  const term = query.trim().toLowerCase()
  return rows.filter(filters[filter][3]).filter(row =>
    (row.type_code + ' ' + row.type_name).toLowerCase().includes(term))
}

export const ConsultationFeesPage = () => {
  const { report, error, refresh } = useFees()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const trigger = useRef(null)
  const heading = useRef(null)
  const rows = report?.data ?? []
  const visible = selectRows(rows, filter, query)

  function open(mode, row) {
    trigger.current = document.activeElement
    setDialog({ mode, row })
  }

  function close(reload) {
    setDialog(null)
    if (reload) refresh()
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected && !reload) trigger.current.focus()
      else heading.current?.focus()
    })
  }

  function saved(message) {
    if (dialog.mode === 'create') {
      setQuery('')
      setFilter(0)
    }
    setNotice({ message })
    close(true)
  }

  return <section aria-labelledby="fees-title" className="min-w-0 space-y-5 text-slate-900">
    <h1 id="fees-title" tabIndex={-1} ref={heading} className="sr-only">Consultation Fees</h1>
    {error ? <div role="alert" className={panel}>{error} <button className={secondary} onClick={refresh}>Retry</button></div>
      : !report ? <p role="status">Loading consultation fees…</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">Fees in MWK · {report.business_date} · Malawi time</p>
          <div className="flex flex-wrap gap-2">
            <button className={secondary} onClick={refresh}><RefreshCw size={16} /> Refresh</button>
            <button className={primary} onClick={() => open('create')}><Plus size={17} /> New consultation type</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Filter consultation types">
          {filters.map(([label, Icon, color, matches], index) =>
            <button key={label} aria-pressed={filter === index} onClick={() => setFilter(index)}
              className={'flex flex-wrap items-center gap-3 rounded-2xl p-4 text-left shadow-sm aria-pressed:ring-2 aria-pressed:ring-blue-700 aria-pressed:ring-offset-2 ' + color}>
              <span className="grid size-9 place-items-center rounded-full bg-white text-[#075FBD]"><Icon size={19} /></span>
              <span className="text-sm font-medium">{label}<strong className="block text-xl">{rows.filter(matches).length}</strong></span>
            </button>)}
        </div>
        <div className={panel}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 basis-52 text-sm font-semibold">Search consultation types
              <input className={input} type="search" placeholder="Name or code" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <label className="text-sm font-semibold">Show
              <select className={input} value={filter} onChange={e => setFilter(Number(e.target.value))}>
                {filters.map(([label], index) => <option key={label} value={index}>{label}</option>)}
              </select>
            </label>
            <button className={secondary} onClick={() => { setFilter(0); setQuery('') }}>Reset</button>
          </div>
          <p role="status" className="my-4 text-sm text-slate-600">Showing {visible.length} of {rows.length} consultation types</p>
          {!visible.length ? <p className="py-6 text-center">{rows.length ? 'No matching types. Try resetting the filters.' : 'Create a consultation type to get started.'}</p>
            : <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <caption className="sr-only">Consultation types and effective fees</caption>
                <thead className="bg-slate-50"><tr>
                  {['Consultation type', 'Current fee', 'Next fee', 'Status', 'Actions'].map(label =>
                    <th key={label} scope="col" className="px-3 py-4">{label}</th>)}
                </tr></thead>
                <tbody>{visible.map(row =>
                  <tr key={row.consultation_type_id} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="max-w-60 break-words px-3 py-5">
                      {row.type_name}<div className="mt-1 text-xs font-normal text-slate-600">{row.type_code}</div>
                    </th>
                    <td className="px-3 py-4"><FeeAmount value={row.current_fee} date={row.current_effective_from} /></td>
                    <td className="px-3 py-4"><FeeAmount value={row.next_fee} date={row.next_effective_from} /></td>
                    <td className="px-3 py-4">
                      <span className={'rounded-full px-2 py-1 text-xs font-semibold ' + (row.available_for_consultation ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-700')}>
                        {row.available_for_consultation ? 'Available' : row.is_active ? 'Awaiting fee' : 'Inactive'}
                      </span>
                    </td>
                    <td className="max-w-64 px-3 py-4">
                      <div role="group" aria-label={row.type_name} className="flex flex-wrap gap-2">
                        <button className={secondary} onClick={() => open('history', row)}><History size={15} /> History</button>
                        {row.is_active && <button className={secondary} onClick={() => open('schedule', row)}>Schedule fee</button>}
                        <button className={button + (row.is_active ? ' text-red-700 hover:bg-red-50' : ' text-teal-800 hover:bg-teal-50')}
                          onClick={() => open('status', row)}>{row.is_active ? 'Deactivate' : 'Activate'}</button>
                      </div>
                    </td>
                  </tr>)}</tbody>
              </table>
            </div>}
        </div>
      </>}
    {dialog && <FeeDialog {...dialog} today={report.business_date} close={close} saved={saved} />}
    <Toast.Provider duration={5000}>
      {notice && <Toast.Root onOpenChange={open => { if (!open) setNotice(null) }}
        className="flex items-center gap-3 rounded-xl border-l-4 border-teal-600 bg-white p-4 text-sm text-teal-900 shadow-xl">
        <CircleCheck size={18} /><Toast.Description className="flex-1">{notice.message}</Toast.Description>
        <Toast.Close aria-label="Dismiss" className="px-2 text-xl">×</Toast.Close>
      </Toast.Root>}
      <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[92vw] -translate-x-1/2" />
    </Toast.Provider>
  </section>
}
