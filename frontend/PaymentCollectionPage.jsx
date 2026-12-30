import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Banknote, CheckCircle2, CircleAlert, CreditCard,
  FileText, Landmark, Search, Smartphone, WifiOff,
} from 'lucide-react'
import { AlertDialog, Toast } from 'radix-ui'
import {
  getAccountantInvoice,
  getPaymentReceiptUrl,
  recordInvoicePayment,
} from '../../api/accountantApi.js'
import { PaymentQueue } from './PaymentQueue.jsx'

function PaymentDialog({ title, description, label, onConfirm, children }) {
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

function PaymentNotice({ error, success }) {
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


const methods = [
  ['CASH', 'Cash', Banknote],
  ['MOBILE_MONEY', 'Mobile money', Smartphone],
  ['BANK_TRANSFER', 'Bank transfer', Landmark],
]
const button = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const panel = 'rounded-2xl border border-slate-100 bg-white p-5 shadow-sm'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50'

function cents(value) {
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value)) throw Error('invalid')
  return BigInt(value.replace('.', ''))
}

function money(value) {
  const [amount, fraction] = value.split('.')
  return 'MWK ' + BigInt(amount).toLocaleString('en-GB') + '.' + fraction
}

function validPayment(payment, total) {
  return Number.isSafeInteger(payment?.payment_id) && payment.payment_id > 0 &&
    typeof payment.receipt_number === 'string' && payment.receipt_number.length > 0 &&
    methods.some(([code]) => code === payment.payment_method) &&
    cents(payment.amount_paid) === cents(total)
}

function validate(data, id) {
  if (String(data?.invoice_id) !== id || !data.issued_at || !data.invoice_number ||
      !Number.isSafeInteger(data.consultation_id) || data.currency !== 'MWK' ||
      !Array.isArray(data.items) || !data.items.length || data.items.length !== data.item_count ||
      typeof data.is_paid !== 'boolean' || data.payment_status !== (data.is_paid ? 'PAID' : 'UNPAID') ||
      (data.is_paid ? !validPayment(data.payment, data.grand_total) : data.payment !== null)) {
    throw Error('invalid')
  }
  let sum = 0n
  for (const line of data.items) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
        cents(line.unit_price) * BigInt(line.quantity) !== cents(line.subtotal)) throw Error('invalid')
    sum += cents(line.subtotal)
  }
  if (sum !== cents(data.grand_total)) throw Error('invalid')
  return data
}

async function readInvoice(id, signal) {
  const result = await getAccountantInvoice(id, signal)
  return validate(result?.data, id)
}

function Loading() {
  return (
    <div className={panel} role="status">
      <span className="sr-only">Loading invoice and payment status…</span>
      <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
        <div className="h-6 w-1/3 rounded bg-slate-200" />
        {[1, 2, 3].map(n => <div key={n} className="h-10 rounded bg-slate-100" />)}
        <div className="ml-auto h-7 w-40 rounded bg-slate-200" />
      </div>
    </div>
  )
}

export default function PaymentCollectionPage({ onBack, onBusy }) {
  const [input, setInput] = useState('')
  const [invoice, setInvoice] = useState(null)
  const [method, setMethod] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [stage, setStage] = useState('')
  const [slow, setSlow] = useState(false)
  const [fresh, setFresh] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [notice, setNotice] = useState(null)
  const pending = useRef(null)
  const lock = useRef(false)
  const inputRef = useRef(null)
  const id = input.trim()
  const looking = stage === 'lookup'
  const saving = stage === 'check' || stage === 'post'
  const busy = Boolean(stage)
  const paid = invoice?.is_paid
  const selected = methods.find(([code]) => code === method)
  const canPay = invoice && !paid && fresh && online && !busy &&
    cents(invoice.grand_total) > 0n && /^\d{1,10}\.\d{2}$/.test(invoice.grand_total)

  useEffect(() => {
    function update() {
      setOnline(navigator.onLine)
      if (!navigator.onLine) {
        setFresh(false)
        setConfirmed(false)
      }
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      pending.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (!stage) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [stage])

  function handleAccess(error) {
    if (error.status === 403 || /permission denied|forbidden/i.test(error.message)) {
      setInvoice(null)
      setNotice({ error: 'Your account needs invoice and payment permissions. Return to Overview and ask an administrator to check your role.' })
      return true
    }
    if ([401, 419].includes(error.status) || /session|sign in|token expired/i.test(error.message)) {
      setInvoice(null)
      setNotice({ error: 'Session expired. Keep invoice ID #' + id + ' and sign in again. Check payment status before collecting money.', expired: true })
      return true
    }
    return false
  }

  async function lookup(event, chosenId) {
    event?.preventDefault()
    const target = chosenId ?? id
    if (chosenId) {
      setInput(chosenId)
      setInvoice(null)
      setMethod('')
    }
    if (busy || !online || pending.current || lock.current) return
    if (!/^[1-9]\d*$/.test(target)) {
      setFieldError('Enter a positive invoice ID, for example 5. Leave out the INV prefix.')
      inputRef.current?.focus()
      return
    }
    setNotice(null)
    setFieldError('')
    setFresh(false)
    setConfirmed(false)
    setSlow(false)
    setStage('lookup')
    const controller = new AbortController()
    pending.current = controller
    try {
      const data = await readInvoice(target, controller.signal)
      if (controller.signal.aborted) return
      setInvoice(data)
      setFresh(navigator.onLine)
      if (data.is_paid) setMethod('')
    } catch (error) {
      if (controller.signal.aborted || handleAccess(error)) return
      if (error.status === 404) {
        setInvoice(null)
        setFieldError('No issued invoice matches this ID. Check the digits or ask pharmacy to issue the draft.')
        inputRef.current?.focus()
      } else {
        setNotice({ error: error instanceof TypeError
          ? 'Could not reach ChikondiCare. Check your connection and search again.'
          : 'Could not verify the invoice and payment details. Reload the invoice or ask billing to check the record.' })
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setStage('')
      }
    }
  }

  async function recordPayment() {
    if (!canPay || !selected || !confirmed || lock.current || !navigator.onLine) return
    setNotice(null)
    lock.current = true
    onBusy?.(true)
    setConfirmed(false)
    setFresh(false)
    setSlow(false)
    setStage('check')
    let submitted = false
    try {
      const current = await readInvoice(id)
      if (!navigator.onLine) {
        setNotice({ error: 'Connection lost. No payment submitted. Reconnect and reload the invoice.' })
        return
      }
      if (current.is_paid) {
        setInvoice(current)
        setFresh(true)
        setNotice({ error: 'This invoice was already paid. No new payment was submitted. Review the receipt below.' })
        return
      }
      if (current.invoice_number !== invoice.invoice_number ||
          current.consultation_id !== invoice.consultation_id ||
          current.grand_total !== invoice.grand_total ||
          JSON.stringify(current.items) !== JSON.stringify(invoice.items)) {
        setInvoice(current)
        setFresh(true)
        setNotice({ error: 'The invoice changed. Review the new charges before confirming. No payment was submitted.' })
        return
      }
      setSlow(false)
      setStage('post')
      submitted = true
      const response = await recordInvoicePayment(current, method)
      const payment = response?.data
      if (payment?.invoice_id !== current.invoice_id || payment.payment_method !== method ||
          !validPayment(payment, current.grand_total)) throw Error('unconfirmed')
      setInvoice({ ...current, payment, payment_status: 'PAID', is_paid: true })
      setFresh(true)
      setNotice({ success: 'Full payment recorded for invoice #' + id + '. The receipt is ready.' })
    } catch (error) {
      if (handleAccess(error)) return
      if (error.status === 409 || /already been paid/i.test(error.message)) {
        setNotice({ error: 'Payment conflict. Reload the invoice and check for a receipt. Do not collect again.' })
      } else if (error.fields?.payment_method || error.fields?.amount_paid) {
        setNotice({ error: (error.fields.payment_method?.[0] || error.fields.amount_paid?.[0] || 'Check the payment details.') + ' Reload the invoice to verify the details.' })
      } else {
        setNotice({ error: submitted
          ? 'Payment status is uncertain. Do not collect again. Reload this invoice and check the receipt before any retry.'
          : 'Could not recheck the invoice. No payment was submitted. Reconnect and reload the invoice.' })
      }
    } finally {
      lock.current = false
      onBusy?.(false)
      setStage('')
    }
  }

  return (
    <section aria-labelledby="collection-title" className="space-y-4 text-[#17263B]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="collection-title" tabIndex={-1} className="text-2xl font-bold tracking-tight">Payment Collection</h1>
        <button type="button" disabled={saving} className={link} onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Overview
        </button>
      </div>

      <PaymentQueue
        key={invoice?.is_paid ? invoice.invoice_id : 'waiting'}
        disabled={busy || !online}
        onCollect={(chosenId) => lookup(undefined, chosenId)}
      />

      <form onSubmit={lookup} noValidate className={panel}>
        <label htmlFor="collection-id" className="text-sm font-semibold">Invoice ID</label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input ref={inputRef} id="collection-id" inputMode="numeric" autoComplete="off" required
            placeholder="Enter invoice ID" value={input} readOnly={busy}
            aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'id-error' : undefined}
            className={'min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-[#075FBD] sm:max-w-sm ' +
              (fieldError ? 'border-red-500' : 'border-slate-300')}
            onChange={event => {
              setInput(event.target.value)
              setInvoice(null)
              setFieldError('')
              setNotice(null)
              setFresh(false)
              setConfirmed(false)
              setMethod('')
            }} />
          <button className={button} disabled={busy || !online}>
            <Search size={16} aria-hidden="true" /> {looking ? 'Checking…' : invoice ? 'Reload invoice' : 'Find invoice'}
          </button>
        </div>
        {fieldError && <p id="id-error" role="alert" className="mt-2 text-sm text-red-800">{fieldError}</p>}
        {!invoice && !fieldError && !notice && !busy && (
          <p className="mt-3 text-sm text-slate-600">Enter the numeric ID from an issued pharmacy invoice to check the balance.</p>
        )}
      </form>

      {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <WifiOff size={18} aria-hidden="true" /> You are offline. {invoice && 'The last loaded details are visible. '}Reconnect and reload to verify payment status.
      </p>}
      {busy && slow && <div role="status" className="rounded-xl bg-blue-50 p-3 text-sm">
        {looking ? 'Waiting for the invoice. ' : 'Waiting for server confirmation. Keep this screen open.'}
        {looking && <button type="button" className={link} onClick={() => {
          pending.current?.abort()
          pending.current = null
          setStage('')
        }}>Cancel lookup</button>}
      </div>}
      {looking && !invoice && <Loading />}
      {invoice && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <article className={panel + ' min-w-0'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Invoice #{id}</h2>
              <span className={'rounded-full px-3 py-1 text-xs font-bold ' +
                (paid ? 'bg-teal-50 text-teal-900' : 'bg-orange-50 text-orange-900')}>{invoice.payment_status}</span>
            </div>
            <p className="mt-2 break-all text-sm font-medium">{invoice.invoice_number}</p>
            <p className="mt-1 text-xs text-slate-600">Consultation #{invoice.consultation_id} · Issued {invoice.issued_at}</p>
            {!fresh && !busy && <p className="mt-3 text-sm text-amber-900">Last loaded details. Reload to confirm the current balance.</p>}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[31rem] text-right text-sm tabular-nums">
                <thead className="bg-[#F4F7FB]"><tr>
                  <th scope="col" className="p-3 text-left">Item</th>
                  {['Qty', 'Unit (MWK)', 'Total (MWK)'].map(label => <th scope="col" key={label} className="whitespace-nowrap p-3">{label}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.items.map(item => <tr key={item.invoice_item_id}>
                    <th scope="row" className="p-3 text-left font-medium">{item.description}</th>
                    <td className="p-3">{item.quantity}</td>
                    <td className="p-3">{money(item.unit_price).slice(4)}</td>
                    <td className="p-3">{money(item.subtotal).slice(4)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <p className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4 font-semibold">
              Invoice total <span>{money(invoice.grand_total)}</span>
            </p>
          </article>

          <div className={panel}>
            <div className={'rounded-xl p-4 ' + (paid ? 'bg-teal-50 text-teal-950' : 'bg-[#075FBD] text-white')}>
              <p className="flex items-center gap-2 text-sm font-medium"><CreditCard size={18} aria-hidden="true" />{paid ? 'Amount paid' : 'Amount due'}</p>
              <p className="mt-2 break-words text-2xl font-bold tabular-nums">{money(invoice.grand_total)}</p>
            </div>
            {paid ? (
              <div className="mt-4 space-y-3 text-sm">
                <p className="flex items-center gap-2 font-semibold text-teal-800"><CheckCircle2 size={18} aria-hidden="true" /> Paid in full</p>
                <p>{methods.find(([code]) => code === invoice.payment.payment_method)?.[1]}</p>
                {invoice.payment.paid_at && <p>{invoice.payment.paid_at}</p>}
                <p className="break-all">{invoice.payment.receipt_number}</p>
                {online && fresh && <a className={button} target="_blank" rel="noopener noreferrer"
                  href={getPaymentReceiptUrl(invoice.payment.payment_id)}>
                  <FileText size={16} aria-hidden="true" /> Open receipt (PDF)
                </a>}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <fieldset disabled={!canPay} className="space-y-2 disabled:opacity-60">
                  <legend className="mb-2 text-sm font-semibold">Payment method</legend>
                  {methods.map(([code, label, Icon]) => (
                    <label key={code} className={'flex items-center gap-3 rounded-lg border p-3 text-sm font-medium ' +
                      (method === code ? 'border-[#075FBD] bg-blue-50' : 'border-slate-200')}>
                      <input type="radio" name="method" value={code} checked={method === code} required
                        className="accent-[#075FBD]" onChange={() => { setMethod(code); setConfirmed(false) }} />
                      <Icon size={17} aria-hidden="true" /> {label}
                    </label>
                  ))}
                </fieldset>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" required checked={confirmed} disabled={!canPay || !selected}
                    className="mt-1 accent-[#075FBD]" onChange={event => setConfirmed(event.target.checked)} />
                  I received the full amount{selected ? ' by ' + selected[1].toLowerCase() : ''}.
                </label>
                {fresh && !canPay && !busy && online && <p role="alert" className="text-sm text-red-800">This amount cannot be recorded. Ask billing to verify the total.</p>}
                <PaymentDialog
                  title={'Confirm payment for invoice #' + id}
                  description={'Record ' + money(invoice.grand_total) + ' by ' +
                    (selected?.[1] ?? '') + '? Confirm only after receiving the full amount.'}
                  label="Confirm payment"
                  onConfirm={recordPayment}
                >
                  <button type="button" className={button + ' w-full'} disabled={!canPay || !confirmed || !selected}>
                    <Banknote size={17} aria-hidden="true" />
                    {stage === 'check' ? 'Verifying invoice…' : stage === 'post' ? 'Recording payment…' : 'Record payment'}
                  </button>
                </PaymentDialog>
              </div>
            )}

          </div>
        </div>
      )}
      {notice && <PaymentNotice {...notice} />}
      {notice?.error && <Feedback notice={notice} />}
    </section>
  )
}

function Feedback({ notice }) {
  return (
    <div className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
      <CircleAlert className="shrink-0" size={18} aria-hidden="true" />
      <div>{notice.error}
        {notice.expired && <button type="button" className={link + ' mt-2 block'} onClick={() => window.location.reload()}>Return to sign in</button>}
      </div>
    </div>
  )
}