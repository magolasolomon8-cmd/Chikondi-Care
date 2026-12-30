import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, ClipboardList, FilePlus2, Search } from 'lucide-react'
import { AlertDialog, Toast } from 'radix-ui'
import {
  getPharmacyPrescriptions,
  createDraftInvoice,
  getPharmacyInvoice,
  issueInvoice,
} from '../../api/pharmacyApi.js'
import { BillingQueue } from './BillingQueue.jsx'

function InvoiceDialog({ title, description, label, onConfirm, children }) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>{children}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-[#17263B] shadow-xl">
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-3 text-sm leading-6 text-slate-700">{description}</AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</AlertDialog.Cancel>
            <AlertDialog.Action onClick={onConfirm} className="rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064D99]">{label}</AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

function InvoiceNotice({ error, success }) {
  return (
    <Toast.Provider duration={error ? 7000 : 4500}>
      <Toast.Root key={error || success} className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl ' +
        (error ? 'border-red-600 text-red-950' : 'border-teal-500 text-teal-950')}>
        <Toast.Description className="flex-1">{error || success}</Toast.Description>
        <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
      </Toast.Root>
      <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
    </Toast.Provider>
  )
}

const inputStyle =
  'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD]'

function lookupError(status) {
  if (status === 401 || status === 419) {
    return 'Your session expired. Note the consultation ID above, then sign in again to continue.'
  }

  if (status === 403) {
    return 'Your account needs pharmacy prescription access. Return to your workspace or ask an administrator to check your permissions.'
  }

  if (status === 404) {
    return 'No consultation was found for this ID. Check the number on the consultation record and search again.'
  }

  return 'ChikondiCare could not load the prescriptions. Try the lookup again.'
}

export default function PrescriptionLookup({ onBack }) {
  const [review, setReview] = useState(null)
  const [consultationId, setConsultationId] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine)
  const [request, setRequest] = useState(null)
  const [result, setResult] = useState(null)
  const [creating, setCreating] = useState(false)
  const [draftSlow, setDraftSlow] = useState(false)
  const [outcomes, setOutcomes] = useState({})
  const posting = useRef(false)
  const inputRef = useRef(null)
  const activeRequest = useRef(null)

  useEffect(() => {
    function updateConnection() {
      setOnline(navigator.onLine)
    }

    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)

    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
      activeRequest.current?.abort()
    }
  }, [])

  async function handleSearch(event, chosenId) {
    event?.preventDefault()

    if (posting.current) return
    const id = (chosenId ?? consultationId).trim()
    if (chosenId) setConsultationId(chosenId)

    if (!/^[1-9]\d*$/.test(id)) {
      setFieldError('Enter a positive whole consultation ID, such as 6.')
      inputRef.current?.focus()
      return
    }

    if (activeRequest.current || !navigator.onLine) return

    setFieldError('')
    const controller = new AbortController()
    activeRequest.current = controller
    setRequest({ id, state: 'loading' })

    const slowTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) setRequest({ id, state: 'slow' })
    }, 5000)

    try {
      const { data, consultation_id } = await getPharmacyPrescriptions(id, controller.signal)
      if (controller.signal.aborted) return

      if (String(consultation_id) !== id || !Array.isArray(data)) {
        throw new Error('ChikondiCare returned an unexpected response. Try the lookup again.')
      }

      setResult({ id, prescriptions: data })
      setRequest({ id, state: 'success' })
    } catch (error) {
      if (!controller.signal.aborted) {
        if ([401, 403, 404, 419].includes(error.status)) setResult(null)
        setRequest({
          id,
          state: 'error',
          message: error instanceof TypeError
            ? 'Could not reach ChikondiCare. Check your connection and try again.'
            : lookupError(error.status),
        })
      }
    } finally {
      window.clearTimeout(slowTimer)

      if (activeRequest.current === controller) {
        activeRequest.current = null
      }
    }
  }

  function cancelLookup() {
    activeRequest.current?.abort()
    activeRequest.current = null
    setRequest(null)
  }

  const outcome = result ? outcomes[result.id] : null
  const fresh = request?.state === 'success' && request.id === result?.id

  async function createDraft() {
    if (!result || !fresh || posting.current || outcome || !navigator.onLine) return
    const { id, prescriptions } = result
    if (id !== consultationId.trim()) return

    posting.current = true
    setCreating(true)
    const timer = window.setTimeout(() => setDraftSlow(true), 5000)

    function remember(value) {
      setOutcomes((previous) => ({ ...previous, [id]: value }))
    }

    try {
      const result = await createDraftInvoice(id)
      const invoice = result?.data
      if (
        String(invoice?.consultation_id) !== id ||
        !Number.isSafeInteger(invoice?.invoice_id) ||
        invoice.invoice_id < 1 ||
        !invoice.invoice_number ||
        !Number.isInteger(invoice.line_count) ||
        invoice.issued_at !== null
      ) {
        throw new Error('Unexpected invoice response')
      }

      remember({ invoice, expectedLines: prescriptions.length + 1 })
    } catch (cause) {
      const message = cause?.message || ''
      if ([401, 419].includes(cause.status) || /sign in|session|token expired/i.test(message)) {
        setResult(null)
        setOutcomes({})
        setRequest({ id, state: 'error', message: lookupError(401) })
      } else if (cause.status === 403 || /permission denied|forbidden/i.test(message)) {
        remember({ error: 'Your account needs invoice management permission. Return to the workspace and ask the administrator for access.' })
      } else if (/already has an invoice/i.test(message)) {
        remember({ error: 'This consultation already has an invoice. Check the existing invoice before continuing.' })
      } else if (/consultation fee is unavailable/i.test(message)) {
        remember({ error: 'The consultation fee is unavailable. Ask the administrator to check the fee setting, then reopen Prescription Lookup.' })
      } else {
        remember({ error: `Could not confirm whether the draft was saved. Check invoices for consultation #${id} before trying again. Use Review existing invoice if you have its ID.` })
      }
    } finally {
      window.clearTimeout(timer)
      posting.current = false
      setCreating(false)
      setDraftSlow(false)
    }
  }

  const loading = request?.state === 'loading' || request?.state === 'slow'
  const showResult = result && result.id === consultationId.trim()
  const showRequestError = request?.state === 'error'
    && request.id === consultationId.trim()

  if (review !== null) {
    return (
      <InvoiceReview
        initialId={review}
        online={online}
        onBack={() => {
          setReview(null)
          setResult(null)
          setRequest(null)
          setFieldError('')
        }}
      />
    )
  }

  return (
    <section
      aria-labelledby="pharmacy-lookup-title"
      className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-5 text-[#17263B] sm:p-6"
    >
      {showRequestError && <InvoiceNotice error={request.message} />}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          disabled={creating}
          className="mb-4 text-sm font-semibold text-[#075FBD] underline"
        >
          Back to workspace
        </button>
      )}

      <h2 id="pharmacy-lookup-title" className="flex items-center gap-2.5 text-xl font-bold">
        <ClipboardList aria-hidden="true" className="size-5 shrink-0 text-[#075FBD]" />
        Prescription Lookup
      </h2>

      <button type="button" disabled={creating || loading} onClick={() => setReview('')}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-[#075FBD] hover:bg-blue-100 disabled:opacity-50">
        <FilePlus2 size={17} aria-hidden="true" /> Review existing invoice
      </button>

      <BillingQueue
        key={Object.keys(outcomes).length}
        disabled={creating || loading || !online}
        onPrepare={(id) => handleSearch(undefined, id)}
        onReview={setReview}
      />

      <form onSubmit={handleSearch} noValidate className="mt-5">
        <label htmlFor="pharmacy-consultation-id" className="block text-sm font-medium">
          Consultation ID
        </label>

        <input
          ref={inputRef}
          id="pharmacy-consultation-id"
          inputMode="numeric"
          value={consultationId}
          onChange={(event) => {
            setConsultationId(event.target.value)
            setFieldError('')
          }}
          readOnly={loading || creating}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? 'pharmacy-consultation-error' : undefined}
          className={`${inputStyle} ${fieldError ? 'border-red-500' : 'border-slate-300'}`}
        />

        {fieldError && (
          <p id="pharmacy-consultation-error" className="mt-1.5 text-sm text-red-800">
            {fieldError}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || creating || !online}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-60"
        >
          <Search aria-hidden="true" className="size-4" />
          {loading ? 'Looking up…' : 'Find prescriptions'}
        </button>
      </form>

      {!online && (
        <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          {showResult
            ? 'You’re offline. The last loaded result is still visible for this consultation. Reconnect to search or create invoices.'
            : 'You’re offline. You can enter a consultation ID now and search when you reconnect.'}
        </p>
      )}

      {loading && (
        <div className="mt-4">
          <p role="status" className="text-sm text-slate-700">
            {request.state === 'slow'
              ? 'Still waiting for ChikondiCare to return the prescriptions.'
              : 'Loading prescriptions…'}
          </p>

          {!showResult && (
            <div aria-hidden="true" className="mt-3 space-y-3 motion-safe:animate-pulse">
              <div className="h-20 rounded-lg bg-slate-100" />
              <div className="h-20 rounded-lg bg-slate-100" />
            </div>
          )}

          {request.state === 'slow' && (
            <button
              type="button"
              onClick={cancelLookup}
              className="mt-3 text-sm font-semibold text-[#075FBD] underline"
            >
              Cancel lookup
            </button>
          )}
        </div>
      )}

      {showRequestError && (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950"
        >
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          <span>
            {request.message}
            {showResult && ' The result below is from your previous lookup.'}
          </span>
        </p>
      )}

      {showResult && (
        <div className="mt-5">
          <h3 className="font-semibold">Consultation #{result.id}</h3>

          {result.prescriptions.length === 0 ? (
            <p role="status" className="mt-3 rounded-lg bg-[#F4F7FB] p-4 text-sm text-slate-700">
              This consultation has no saved prescriptions, so the invoice will
              contain the consultation fee only. Check with the doctor if you expected one.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {result.prescriptions.map((prescription) => (
                <li
                  key={prescription.prescription_id}
                  className="rounded-lg border border-slate-200 bg-[#F4F7FB] p-4"
                >
                  <h4 className="font-semibold">{prescription.medicine_name}</h4>
                  <p className="mt-1 text-sm text-slate-600">
                    {[prescription.medicine_code, prescription.strength]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="font-medium text-slate-600">Dosage</dt>
                      <dd>{prescription.dosage}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">Frequency</dt>
                      <dd>{prescription.frequency}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">Duration</dt>
                      <dd>{prescription.duration}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">Quantity prescribed</dt>
                      <dd>{prescription.quantity_prescribed} {prescription.dispensing_unit}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-600">Stock at lookup</dt>
                      <dd>{prescription.quantity_in_stock} {prescription.dispensing_unit}</dd>
                    </div>
                    {prescription.instructions && (
                      <div className="col-span-full">
                        <dt className="font-medium text-slate-600">Instructions</dt>
                        <dd className="whitespace-pre-wrap">{prescription.instructions}</dd>
                      </div>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
          )}

          {result.prescriptions && (
            <section aria-labelledby="draft-title" className="mt-5 border-t border-slate-200 pt-5">
              <h3 id="draft-title" className="flex items-center gap-2 font-semibold">
                <FilePlus2 aria-hidden="true" className="size-5 text-[#075FBD]" />
                Consultation invoice
              </h3>

              {!outcome && (
                <>
                  <p className="mt-2 text-sm text-slate-600">
                    Check the consultation ID and quantities before creating the draft.
                    It includes the consultation fee and all saved prescriptions.
                  </p>
                  <InvoiceDialog
                    title="Create a draft invoice?"
                    description={`Consultation #${result.id} will include the consultation fee and all saved prescriptions. You can check the total before issuing the invoice.`}
                    label="Create draft"
                    onConfirm={createDraft}
                  >
                    <button
                      type="button"
                      disabled={!online || !fresh || creating}
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-60"
                    >
                      <FilePlus2 aria-hidden="true" className="size-4" />
                      {creating ? 'Creating draft…' : 'Create draft invoice'}
                    </button>
                  </InvoiceDialog>
                  {creating && (
                    <p role="status" className="mt-3 text-sm text-slate-600">
                      {draftSlow
                        ? 'Still waiting for confirmation. Keep this screen open and avoid resubmitting.'
                        : 'Waiting for the server to confirm your draft.'}
                    </p>
                  )}
                  {!fresh && !loading && (
                    <p className="mt-2 text-sm text-slate-600">
                      Run the lookup again to confirm the prescriptions before billing.
                    </p>
                  )}
                </>
              )}

              {fresh && outcome && !showRequestError && (
                <InvoiceNotice error={outcome.error} success="Draft invoice created." />
              )}
              {outcome?.error && (
                <p role="alert" className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
                  <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
                  {outcome.error}
                </p>
              )}

              {outcome?.invoice && (
                <div role="status" className="mt-4 rounded-lg border-l-4 border-teal-600 bg-teal-50 p-4 text-sm text-teal-950">
                  <p className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 aria-hidden="true" className="size-5" />
                    Draft invoice created
                  </p>
                  <p className="mt-2 break-all">{outcome.invoice.invoice_number}</p>
                  <p className="mt-1">
                    Invoice ID #{outcome.invoice.invoice_id} · {outcome.invoice.line_count} line items
                  </p>
                  <button type="button" disabled={loading}
                    className="mt-3 rounded-lg bg-[#075FBD] px-4 py-2 font-semibold text-white hover:bg-[#064D99]"
                    onClick={() => setReview(String(outcome.invoice.invoice_id))}>
                    Review invoice
                  </button>
                  {outcome.invoice.line_count !== outcome.expectedLines && (
                    <p className="mt-2 rounded-lg bg-amber-50 p-3 text-amber-950">
                      The line count differs from the lookup. Check the draft against the saved prescriptions before proceeding.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {!request && !result && (
        <p className="mt-4 rounded-lg bg-[#F4F7FB] p-4 text-sm text-slate-700">
          No consultation has been looked up yet. Enter an ID to view its prescriptions.
        </p>
      )}
    </section>
  )
}

const action =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

function money(value) {
  const [whole, fraction] = value.split('.')
  return 'MWK ' + BigInt(whole).toLocaleString('en-GB') + '.' + fraction
}

function cents(value) {
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value)) {
    throw new Error('Invalid amount')
  }
  return BigInt(value.replace('.', ''))
}

function validateInvoice(invoice, id) {
  if (!invoice || String(invoice.invoice_id) !== id ||
      !invoice.invoice_number || !Number.isSafeInteger(invoice.consultation_id) ||
      invoice.currency !== 'MWK' || !Array.isArray(invoice.items) ||
      !invoice.items.length || invoice.items.length !== invoice.item_count ||
      !['DRAFT', 'ISSUED'].includes(invoice.invoice_status) ||
      (invoice.invoice_status === 'DRAFT' ? invoice.issued_at !== null : !invoice.issued_at)) {
    throw new Error('Invalid invoice')
  }

  let sum = 0n
  for (const item of invoice.items) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
        BigInt(item.quantity) * cents(item.unit_price) !== cents(item.subtotal)) {
      throw new Error('Invalid line')
    }
    sum += cents(item.subtotal)
  }
  if (sum !== cents(invoice.grand_total)) throw new Error('Invalid total')
  return invoice
}

function InvoiceReview({ initialId, online, onBack }) {
  const [input, setInput] = useState(initialId)
  const [query, setQuery] = useState(() => initialId ? { id: initialId } : null)
  const [record, setRecord] = useState(null)
  const [ready, setReady] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [notice, setNotice] = useState(null)
  const [checked, setChecked] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [slow, setSlow] = useState(false)
  const locked = useRef(false)
  const inputRef = useRef(null)
  const id = input.trim()
  const invoice = record && String(record.invoice_id) === id ? record : null
  const busy = Boolean(query) || issuing
  const draft = invoice?.invoice_status === 'DRAFT'

  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [busy])

  useEffect(() => {
    if (!online) {
      setReady(false)
      setChecked(false)
      setQuery(null)
    }
  }, [online])

  useEffect(() => {
    if (!query || !online) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const body = await getPharmacyInvoice(query.id, signal)
        if (signal.aborted) return
        setRecord(validateInvoice(body.data, query.id))
        setReady(true)
      } catch (cause) {
        if (signal.aborted) return
        setReady(false)
        setRecord(null)
        if (cause.status === 404) {
          setFieldError('No invoice has that ID. Check the draft and try again.')
          inputRef.current?.focus()
        } else {
          const messages = {
            401: 'Please sign in again.',
            419: 'Please sign in again.',
            403: 'You do not have permission to view this invoice.',
          }
          setNotice({ error: messages[cause.status] || 'Could not verify the invoice. Reload it and check the totals.' })
        }
      } finally {
        if (!signal.aborted) setQuery(null)
      }
    }
    load()
    return () => controller.abort()
  }, [query, online])

  function search(event) {
    event.preventDefault()
    if (busy || !online) return
    if (!/^[1-9]\d*$/.test(id)) {
      setFieldError('Enter the numeric invoice ID, for example 5.')
      inputRef.current?.focus()
      return
    }
    setNotice(null)
    setFieldError('')
    setChecked(false)
    setReady(false)
    setSlow(false)
    setQuery({ id })
  }

  async function issue() {
    if (busy || locked.current || !ready || !draft || !checked || !navigator.onLine) return
    locked.current = true
    setIssuing(true)
    setSlow(false)
    setReady(false)
    setChecked(false)
    setNotice(null)
    try {
      const { data } = await issueInvoice(id)
      if (String(data?.invoice_id) !== id || !data.issued_at) throw new Error('Unconfirmed')
      setRecord({ ...invoice, invoice_status: 'ISSUED', issued_at: data.issued_at })
      setReady(true)
      setNotice({ success: 'Invoice #' + id + ' issued. The accountant can now record payment.' })
    } catch (cause) {
      const message = cause?.message || ''
      let error = 'Issuance could not be confirmed. Reload this invoice to check its status before trying again.'
      if ([401, 403, 419].includes(cause.status) || /permission|forbidden|session|sign in|token expired/i.test(message)) {
        setRecord(null)
        error = cause.status === 403 || /permission|forbidden/i.test(message)
          ? 'You need permission to issue invoices. Go back and contact your administrator.'
          : 'Session expired. Note the invoice ID, sign in again and check the status.'
      } else if (/already been issued/i.test(message)) {
        error = 'This invoice was already issued. Reload it to see the issue time.'
      } else if (/insufficient stock/i.test(message)) {
        error = 'There is insufficient stock. Verify inventory with pharmacy before reloading the draft.'
      } else if (/no longer matches/i.test(message)) {
        error = 'The draft differs from the saved prescriptions. Ask billing to review the discrepancy before issuing.'
      }
      setNotice({ error })
    } finally {
      locked.current = false
      setIssuing(false)
    }
  }

  return (
    <section aria-labelledby="invoice-title" className="rounded-2xl bg-white p-5 text-[#17263B] shadow-sm sm:p-6">
      <button type="button" disabled={issuing} onClick={onBack}
        className="mb-4 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50">
        ← Back to prescriptions
      </button>
      <h2 id="invoice-title" className="flex items-center gap-2 text-xl font-bold">
        <ClipboardList className="size-5 text-[#075FBD]" aria-hidden="true" /> Invoice Review
      </h2>
      <form onSubmit={search} className="mt-5">
        <label htmlFor="invoice-id" className="text-sm font-medium">Invoice ID</label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input ref={inputRef} id="invoice-id" inputMode="numeric" value={input}
            readOnly={busy} aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'invoice-field-error' : undefined}
            className={'min-w-0 rounded-lg border px-3 py-2 text-sm focus:outline-[#075FBD] ' +
              (fieldError ? 'border-red-500' : 'border-slate-300')}
            onChange={(event) => {
              setInput(event.target.value)
              setFieldError('')
              setChecked(false)
              setRecord(null)
              setNotice(null)
              setReady(false)
            }} />
          <button type="submit" className={action} disabled={busy || !online}>
            <Search size={16} aria-hidden="true" />
            {query ? 'Loading…' : invoice ? 'Reload invoice' : 'Find invoice'}
          </button>
        </div>
        {fieldError && <p role="alert" id="invoice-field-error" className="mt-2 text-sm text-red-800">{fieldError}</p>}
      </form>

      {!online && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        You are offline. {invoice && 'You can review the last loaded details. '}Reconnect and reload before issuing.
      </p>}
      {busy && slow && <div role="status" className="mt-4 rounded-lg bg-blue-50 p-3 text-sm">
        {issuing ? 'Waiting for issue confirmation. Keep this screen open.' : 'Still waiting for invoice details. '}
        {query && <button type="button" className="font-semibold underline" onClick={() => setQuery(null)}>Cancel lookup</button>}
      </div>}
      {query && !invoice && <div role="status" className="mt-5 space-y-3 motion-safe:animate-pulse">
        <span className="sr-only">Loading invoice details</span>
        <div className="h-6 w-1/2 rounded bg-slate-200" />
        <div className="h-12 rounded bg-slate-100" />
        <div className="h-12 rounded bg-slate-100" />
        <div className="ml-auto h-7 w-40 rounded bg-slate-200" />
      </div>}
      {!invoice && !busy && online && !fieldError && !notice && (
        <p className="mt-4 rounded-xl bg-[#F4F7FB] p-4 text-sm">Enter the invoice ID from the draft confirmation to review its charges.</p>
      )}

      {invoice && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="break-all font-semibold">{invoice.invoice_number}</h3>
              <p className="mt-1 text-sm text-slate-600">Invoice #{id} · Consultation #{invoice.consultation_id}</p>
            </div>
            <span className={'rounded-full px-3 py-1 text-xs font-semibold ' +
              (draft ? 'bg-orange-50 text-orange-900' : 'bg-teal-50 text-teal-900')}>
              {invoice.invoice_status}
            </span>
          </div>
          {!ready && !busy && <p className="mt-3 text-sm text-amber-900">Last loaded details. Reload to confirm the current status.</p>}
          {invoice.issued_at && <p className="mt-2 text-sm">Issued {invoice.issued_at} Malawi time</p>}
          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[38rem] text-right text-sm tabular-nums">
              <thead className="bg-[#F4F7FB]">
                <tr>
                  <th scope="col" className="p-4 text-left">Description</th>
                  <th scope="col" className="p-4">Quantity</th>
                  <th scope="col" className="p-4">Unit price</th>
                  <th scope="col" className="p-4">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map(item => (
                  <tr key={item.invoice_item_id}>
                    <th scope="row" className="p-4 text-left font-medium">
                      {item.description}
                      <span className="mt-1 block text-xs text-slate-500">{item.item_type}</span>
                    </th>
                    <td className="p-4">{item.quantity}</td>
                    <td className="whitespace-nowrap p-4">{money(item.unit_price)}</td>
                    <td className="whitespace-nowrap p-4">{money(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-blue-50 font-bold text-[#075FBD]">
                <tr><th colSpan={3} scope="row" className="p-4">Grand total</th>
                  <td className="whitespace-nowrap p-4">{money(invoice.grand_total)}</td></tr>
              </tfoot>
            </table>
          </div>
          {draft && <>
            <label className="my-4 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={checked} disabled={!ready || busy || !online}
                className="mt-1 accent-[#075FBD]" onChange={e => setChecked(e.target.checked)} />
              I checked the consultation fee, medicine quantities and total against the saved records.
            </label>
            <InvoiceDialog
              title="Issue this invoice?"
              description={`Invoice #${id} for consultation #${invoice.consultation_id} totals ${money(invoice.grand_total)}. Issuing it finalises the charges and lets the accountant record payment.`}
              label="Issue invoice"
              onConfirm={issue}
            >
              <button className={action} type="button" disabled={!ready || busy || !checked || !online}>
                <CheckCircle2 size={17} aria-hidden="true" /> {issuing ? 'Issuing…' : 'Issue invoice'}
              </button>
            </InvoiceDialog>
          </>}
        </div>
      )}
      {notice && <InvoiceNotice {...notice} />}
      {notice && <p role={notice.error ? 'alert' : 'status'}
        className={'mt-4 rounded-lg border-l-4 p-3 text-sm ' + (notice.error
          ? 'border-red-600 bg-red-50 text-red-950'
          : 'border-teal-600 bg-teal-50 text-teal-950')}>
        {notice.error || notice.success}
      </p>}
    </section>
  )
}