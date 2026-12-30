import { getInvoiceMedicines, dispenseMedicine } from '../../api/pharmacyApi.js'
import { AlertDialog, Toast } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, CircleAlert, HandHeart, Pill, Search, WifiOff } from 'lucide-react'

const panel = 'rounded-2xl border border-slate-100 bg-white p-5 shadow-sm'
const action = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const field = 'rounded-lg border bg-white px-3 py-2.5 text-sm focus:outline-[#075FBD] disabled:bg-slate-50'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50'
import { DispensingQueue } from './DispensingQueue.jsx'

function limit(invoice, item) {
  if (!invoice?.is_paid || invoice.payment_status !== 'PAID' ||
      item?.can_give !== true || !['READY', 'PARTLY_GIVEN', 'LOW_STOCK'].includes(item.status)) return 0
  const { quantity_prescribed: prescribed, quantity_bought: bought,
    quantity_given: given, quantity_remaining: remaining,
    quantity_in_stock: stock, maximum_to_give: maximum } = item
  if (![prescribed, bought, given, remaining, stock, maximum].every(Number.isSafeInteger) ||
      given < 0 || prescribed !== bought || given + remaining !== bought) return 0
  return Math.max(0, Math.min(maximum, remaining, stock, 2147483647))
}

function statusText(invoice, item) {
  if (!invoice.is_paid) return 'Waiting for payment'
  if (item.quantity_remaining === 0 && item.quantity_given > 0 && item.quantity_given === item.quantity_bought) return 'Already given'
  if (item.status === 'OUT_OF_STOCK') return 'Out of stock'
  if (!limit(invoice, item)) return 'Check the prescription and invoice with pharmacy staff.'
  if (item.status === 'LOW_STOCK') return 'Only part of the amount is in stock'
  return item.quantity_given > 0 ? 'Part already given' : 'Ready'
}

async function readInvoice(id, signal) {
  const { data } = await getInvoiceMedicines(id, signal)
  const ids = new Set()
  if (String(data?.invoice_id) !== id || !data.invoice_number ||
      !Number.isSafeInteger(data.consultation_id) || typeof data.is_paid !== 'boolean' ||
      (data.is_paid ? data.payment_status !== 'PAID' : !['NOT_PAID', 'UNPAID'].includes(data.payment_status)) ||
      !Array.isArray(data.medicines) || data.medicine_count !== data.medicines.length) throw Error('invalid')
  for (const item of data.medicines) {
    if (!Number.isSafeInteger(item.invoice_item_id) || item.invoice_item_id < 1 ||
        !Number.isSafeInteger(item.medicine_id) || item.medicine_id < 1 ||
        ids.has(item.invoice_item_id) || typeof item.medicine_name !== 'string') throw Error('invalid')
    ids.add(item.invoice_item_id)
  }
  return data
}

function DispensingNotice({ error, success }) {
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

function Message({ notice }) {
  const Icon = notice.error ? CircleAlert : CheckCircle2
  return (
    <div role={notice.error ? 'alert' : 'status'} className={'mt-4 flex gap-2 rounded-xl border-l-4 p-3 text-sm ' +
      (notice.error ? 'border-red-600 bg-red-50 text-red-950' : 'border-teal-600 bg-teal-50 text-teal-950')}>
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      <div>{notice.message}
        {notice.expired && <button type="button" className={link + ' ml-2'} onClick={() => window.location.reload()}>Return to sign in</button>}
      </div>
    </div>
  )
}

function Medicine({ invoice, item, enabled, save, saving, notice }) {
  const [review, setReview] = useState(null)
  const [quantity, setQuantity] = useState('')
  const [error, setError] = useState('')
  const input = useRef(null)
  const maximum = limit(invoice, item)
  const name = 'quantity-' + item.invoice_item_id
  const given = item.quantity_remaining === 0 && item.quantity_given > 0 && item.quantity_given === item.quantity_bought
  const unit = item.dispensing_unit || 'unit'

  function submit(event) {
    event.preventDefault()
    if (!enabled || !maximum) return
    if (!/^[1-9]\d*$/.test(quantity) || Number(quantity) > maximum) {
      setError(maximum === 1 ? 'Enter 1. Only one unit can be given.' : 'Enter a whole number from 1 to ' + maximum + '.')
      input.current?.focus()
      return
    }
    setError('')
    setReview(Number(quantity))
  }

  return (
    <article className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-lg font-semibold">
          <Pill className="size-5 shrink-0 text-[#075FBD]" aria-hidden="true" />{item.medicine_name}
        </h3>
        <span className={'rounded-full px-3 py-1 text-xs font-semibold ' +
          (given ? 'bg-teal-50 text-teal-900' : maximum ? 'bg-blue-50 text-[#075FBD]' : 'bg-orange-50 text-orange-900')}>
          {statusText(invoice, item)}
        </span>
      </div>
      <p className="mt-2 text-sm text-slate-600">Unit of measure · {unit}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Prescribed', item.quantity_prescribed, 'bg-[#075FBD] text-white'],
          ['Already given', item.quantity_given, 'bg-[#08BFB8] text-[#12383B]'],
          ['Left to give', item.quantity_remaining, 'bg-[#8B73EF] text-[#171232]'],
          ['In stock', item.quantity_in_stock, 'bg-[#FFAA83] text-[#482719]'],
        ].map(([label, value, color]) => (
          <div key={label} className={'rounded-xl p-4 ' + color}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{value ?? 'Unknown'}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-5 grid gap-3 break-words text-sm sm:grid-cols-3">
        {[['Dose', item.dosage], ['How often', item.frequency], ['How long', item.duration]].map(([label, text]) =>
          <div key={label}><dt className="font-semibold">{label}</dt><dd>{text || 'Not recorded'}</dd></div>)}
        {item.instructions && <div className="sm:col-span-full"><dt className="font-semibold">Instructions</dt>
          <dd className="whitespace-pre-wrap">{item.instructions}</dd></div>}
      </dl>
      {maximum > 0 && (
        <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={submit} noValidate>
          <label className="text-sm font-medium" htmlFor={name}>Quantity to give (up to {maximum})</label>
          <div className="mt-2 flex flex-wrap gap-3">
            <input id={name} ref={input} inputMode="numeric" autoComplete="off" disabled={!enabled}
              required value={quantity} aria-invalid={Boolean(error)} aria-describedby={error ? name + '-error' : undefined}
              onChange={event => { setQuantity(event.target.value); setError('') }}
              className={field + ' w-32 ' + (error ? 'border-red-500' : 'border-slate-300')} />
            <button type="submit" disabled={!enabled} className={action}>
              <HandHeart size={18} aria-hidden="true" />{saving ? 'Saving…' : 'Give Medicine'}
            </button>
          </div>
          {error && <p role="alert" id={name + '-error'} className="mt-2 text-sm text-red-800">{error}</p>}
        </form>
      )}
      {enabled && maximum > 0 && (
        <AlertDialog.Root open={review !== null} onOpenChange={open => { if (!open) setReview(null) }}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
            <AlertDialog.Content
              onCloseAutoFocus={event => { event.preventDefault(); input.current?.focus() }}
              className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-[#17263B] shadow-xl">
              <AlertDialog.Title className="text-lg font-semibold">Confirm dispensing for invoice #{invoice.invoice_id}</AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm leading-6 text-slate-700">
                Check the patient and prescription for consultation #{invoice.consultation_id} before confirming.
                This will record the quantity given and reduce stock.
              </AlertDialog.Description>
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
                <p className="break-words font-semibold">{item.medicine_name}</p>
                <p className="mt-2">Quantity to give <strong>{review}</strong> · Unit of measure {unit}</p>
                <p>Left to give after confirmation <strong>{item.quantity_remaining - review}</strong></p>
              </div>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <AlertDialog.Cancel className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</AlertDialog.Cancel>
                <AlertDialog.Action className={action} onClick={() => save(item, review)}>Confirm dispensing</AlertDialog.Action>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
      {notice?.error && <Message notice={notice} />}
    </article>
  )
}

export default function GiveMedicinePage({ onBack, onSaving }) {
  const [input, setInput] = useState('')
  const [revision, setRevision] = useState(0)
  const [invoice, setInvoice] = useState(null)
  const [fresh, setFresh] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [stage, setStage] = useState('')
  const [slow, setSlow] = useState(false)
  const [savingId, setSavingId] = useState(null)
  const active = useRef(null)
  const locked = useRef(false)
  const inputRef = useRef(null)
  const id = input.trim()
  const busy = Boolean(stage)
  const searching = stage === 'lookup'

  useEffect(() => {
    function update() {
      setOnline(navigator.onLine)
      if (!navigator.onLine) setFresh(false)
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      active.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!stage) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [stage])

  function accessError(cause) {
    const expired = [401, 419].includes(cause.status) || /session|sign in|token expired/i.test(cause.message)
    if (!expired && cause.status !== 403 && !/permission denied|forbidden/i.test(cause.message)) return false
    setInvoice(null)
    setNotice({ error: true, expired, message: expired
      ? 'Your session ended. Note invoice #' + id + ', sign in and check how much was given before continuing.'
      : 'You need permission to give medicine. Go back to Overview and ask your administrator for access.' })
    return true
  }

  async function lookup(event, chosenId) {
    event?.preventDefault()
    const target = chosenId ?? id
    if (busy || locked.current || active.current || !online) return
    if (chosenId) {
      setInput(chosenId)
      setInvoice(null)
    }
    if (!/^[1-9]\d*$/.test(target)) {
      setError('Enter the invoice ID using numbers only, for example 5.')
      inputRef.current?.focus()
      return
    }
    const controller = new AbortController()
    active.current = controller
    setStage('lookup')
    setFresh(false)
    setSlow(false)
    setError('')
    setNotice(null)
    try {
      const data = await readInvoice(target, controller.signal)
      if (controller.signal.aborted) return
      setRevision(value => value + 1)
      setInvoice(data)
      setFresh(navigator.onLine)
    } catch (cause) {
      if (controller.signal.aborted || accessError(cause)) return
      if (cause.status === 404) {
        setInvoice(null)
        setError('No issued invoice matches this ID. Check the number on the invoice or ask pharmacy to issue it.')
        inputRef.current?.focus()
      } else {
        setNotice({ error: true, message: cause instanceof TypeError
          ? 'Could not reach ChikondiCare. Check your connection and try again.'
          : 'Could not verify the medicine list. Reload the invoice or ask pharmacy staff to check it.' })
      }
    } finally {
      if (active.current === controller) {
        active.current = null
        setStage('')
      }
    }
  }

  async function save(item, quantity) {
    if (!fresh || busy || locked.current || !navigator.onLine || !Number.isSafeInteger(quantity) ||
        quantity < 1 || quantity > limit(invoice, item)) return
    const key = item.invoice_item_id
    locked.current = true
    onSaving?.(true)
    setSavingId(key)
    setFresh(false)
    setSlow(false)
    setNotice(null)
    setStage('check')
    let sent = false
    let saved = false
    try {
      const before = await readInvoice(id)
      const line = before.medicines.find(m => m.invoice_item_id === key)
      if (before.invoice_number !== invoice.invoice_number || before.consultation_id !== invoice.consultation_id ||
          quantity > limit(before, line) || JSON.stringify(line) !== JSON.stringify(item)) {
        setInvoice(before)
        setNotice({ error: true, message: 'The record changed. Nothing was saved. Reload and check the new details.' })
        return
      }
      if (!navigator.onLine) throw Error('offline')
      setStage('save')
      sent = true
      const response = await dispenseMedicine(key, quantity)
      const record = response?.data
      if (record?.invoice_item_id !== key || record.medicine_id !== item.medicine_id ||
          record.quantity_dispensed !== quantity || !Number.isSafeInteger(record.quantity_remaining)) throw Error('unconfirmed')
      saved = true
      setStage('refresh')
      const after = await readInvoice(id)
      const updated = after.medicines.find(m => m.invoice_item_id === key)
      if (!updated || updated.quantity_given < item.quantity_given + quantity ||
          updated.quantity_remaining !== record.quantity_remaining) throw Error('check')
      setInvoice(after)
      setFresh(navigator.onLine)
      setNotice({ key, message: 'Saved. Quantity given now: ' + quantity + '. ' +
        (updated.quantity_remaining === 0 ? 'All of this medicine has been given.' : 'Left to give: ' + updated.quantity_remaining + '.') })
    } catch (cause) {
      if (accessError(cause)) return
      let message = 'Could not check the invoice. Nothing was sent. Reconnect and reload.'
      if (saved) message = 'The record was saved, but the latest quantities could not be verified. Reload this invoice. Do not give the same amount again.'
      else if (sent) {
        message = 'We could not confirm the save. Do not give more. Reload this invoice and check the amount already given first.'
        if (/already been fully dispensed/i.test(cause.message)) message = 'All of this medicine has already been given. Reload to see the latest record.'
        if (/insufficient medicine stock/i.test(cause.message)) message = 'There is not enough medicine in stock. Reload and check the available amount.'
        if (/settle the invoice/i.test(cause.message)) message = 'Payment is still due. Ask the accountant to confirm payment, then reload.'
      }
      setNotice({ key, error: true, message })
    } finally {
      locked.current = false
      setStage('')
      setSavingId(null)
      onSaving?.(false)
    }
  }

  return (
    <section aria-labelledby="give-title" className="space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="give-title" className="text-2xl font-bold tracking-tight">Give Medicine</h1>
        <button type="button" disabled={savingId !== null} className={link} onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Overview
        </button>
      </div>
      <DispensingQueue
        key={invoice ? `${invoice.invoice_id}-${invoice.medicines.reduce((sum, m) => sum + m.quantity_given, 0)}` : 'waiting'}
        disabled={busy || !online}
        onSelect={(chosenId) => lookup(undefined, chosenId)}
      />
      <form className={panel} onSubmit={lookup} noValidate>
        <label htmlFor="medicine-invoice" className="text-sm font-semibold">Invoice ID</label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input id="medicine-invoice" ref={inputRef} required autoComplete="off" inputMode="numeric"
            readOnly={busy} value={input} placeholder="Enter invoice ID"
            className={field + ' min-w-0 flex-1 sm:max-w-sm ' + (error ? 'border-red-500' : 'border-slate-300')}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'lookup-error' : undefined}
            onChange={event => {
              setInput(event.target.value)
              setInvoice(null)
              setError('')
              setNotice(null)
              setFresh(false)
            }} />
          <button type="submit" className={action} disabled={!online || busy}>
            <Search size={17} aria-hidden="true" />{searching ? 'Checking…' : invoice ? 'Reload invoice' : 'Find invoice'}
          </button>
        </div>
        {error && <p role="alert" id="lookup-error" className="mt-2 text-sm text-red-800">{error}</p>}
        {!invoice && !notice && !error && !busy && <p className="mt-3 text-sm text-slate-600">
          Enter the number from the invoice to check payment and see what is left to give.
        </p>}
      </form>
      {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <WifiOff size={18} aria-hidden="true" /> You are offline. {invoice && 'You can still read the last details. '}Reconnect and reload before saving.
      </p>}
      {busy && <div role="status" className="text-sm text-slate-600">
        {{ lookup: 'Loading medicines…', check: 'Checking payment and stock…', save: 'Saving the amount given…', refresh: 'Saved. Checking the new stock level…' }[stage]}
        {slow && (searching ? <button type="button" className={link + ' ml-2'} onClick={() => {
          active.current?.abort()
          active.current = null
          setStage('')
        }}>Cancel search</button> : ' This is taking longer than usual. Please keep this page open.')}
      </div>}
      {searching && !invoice && <div aria-hidden="true" className={panel + ' space-y-4 motion-safe:animate-pulse'}>
        <div className="h-6 w-1/3 rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[1,2,3,4].map(n => <div key={n} className="h-24 rounded-xl bg-slate-100" />)}</div>
        <div className="h-10 w-2/3 rounded bg-slate-100" />
      </div>}
      {notice && <DispensingNotice error={notice.error ? notice.message : ''} success={notice.error ? '' : notice.message} />}
      {notice && !notice.key && <Message notice={notice} />}
      {invoice && <>
        <div className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Invoice #{invoice.invoice_id} · Consultation #{invoice.consultation_id}</h2>
            <span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (invoice.is_paid ? 'bg-teal-50 text-teal-900' : 'bg-orange-50 text-orange-950')}>
              {invoice.is_paid ? 'Paid' : 'Not paid'}
            </span>
          </div>
          <p className="mt-1 break-all text-sm text-slate-600">{invoice.invoice_number}</p>
          {!fresh && !busy && <p className="mt-2 text-sm text-amber-900">These are the last loaded details. Reload to check the current quantities.</p>}
          {!invoice.is_paid && <p className="mt-2 text-sm">Ask the accountant to confirm payment, then reload this invoice.</p>}
          {!invoice.medicines.length && <p className="mt-2 text-sm">This invoice has no medicines. Check the invoice ID with pharmacy staff.</p>}
        </div>
        {invoice.medicines.map(item => (
          <Medicine key={revision + ':' + item.invoice_item_id + ':' + item.quantity_given} invoice={invoice} item={item}
            enabled={online && fresh && !busy} save={save} saving={savingId === item.invoice_item_id}
            notice={notice?.key === item.invoice_item_id ? notice : null} />
        ))}
      </>}
    </section>
  )
}