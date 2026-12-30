import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Package, PackagePlus, Pencil, Plus, RefreshCw, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { Dialog, Toast } from 'radix-ui'
import { adjustStock, getMedicines, receiveStock, registerMedicine, updateMedicinePrice, updateMedicineStatus } from '../../api/pharmacyApi.js'

const filters = [
  { id: 'ALL', label: 'All medicines', Icon: Package, color: 'bg-[#075FBD] text-white' },
  { id: 'IN_STOCK', label: 'In stock', Icon: CircleCheck, color: 'bg-[#08BFB8] text-[#083639]', badge: 'bg-teal-50 text-teal-900' },
  { id: 'LOW_STOCK', label: 'Low stock', Icon: TriangleAlert, color: 'bg-[#A89AFB] text-[#251B54]', badge: 'bg-amber-50 text-amber-950' },
  { id: 'OUT_OF_STOCK', label: 'Out of stock', Icon: CircleAlert, color: 'bg-[#FFAA83] text-[#482719]', badge: 'bg-red-50 text-red-800' },
  { id: 'INACTIVE', label: 'Inactive', badge: 'bg-slate-100 text-slate-700' },
]
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'
const amount = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

function readRows(result) {
  const rows = result?.data
  if (!Array.isArray(rows) || Number(result.total) !== rows.length) throw Error('Incomplete inventory')
  const ids = new Set()
  return rows.map(row => {
    const status = filters.find(f => f.id !== 'ALL' && f.id === row.stock_status)
    if (!status || !Number.isSafeInteger(row.medicine_id) || row.medicine_id < 1 ||
        ids.has(row.medicine_id) || !row.medicine_name || !row.medicine_code ||
        !/^-?\d+$/.test(String(row.quantity_in_stock)) || !Number.isSafeInteger(Number(row.quantity_in_stock)) ||
        !/^\d{1,10}(\.\d{1,2})?$/.test(String(row.unit_price))) throw Error('Invalid medicine')
    ids.add(row.medicine_id)
    return { ...row, status, stock: Number(row.quantity_in_stock) }
  })
}

function loadError(error) {
  if ([401, 419].includes(error.status)) return 'Sign in again to view the inventory.'
  if (error.status === 403) return 'You need inventory viewing permission to access this screen.'
  if (error.status === 429) return 'Please wait a minute before refreshing the inventory.'
  return 'Could not verify the inventory. Check the connection and click Refresh.'
}

const medicineFields = [
  ['medicine_code', 'Medicine code', 40, 'MED-TEST-004'],
  ['medicine_name', 'Medicine name', 150, 'Example Medicine'],
  ['strength', 'Strength', 60, 'Test strength'],
  ['dosage_form', 'Dosage form', 60, 'Tablet'],
  ['dispensing_unit', 'Dispensing unit', 30, 'tablet'],
  ['unit_price', 'Price per unit (MWK)', 13, '250.00'],
]

function MedicineRegistration({ online, available, onRegistered }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const lock = useRef(false)

  function changeOpen(next) {
    if (lock.current) return
    setOpen(next)
    setErrors({})
    setMessage('')
    setUncertain(false)
  }

  async function submit(event) {
    event.preventDefault()
    if (lock.current || uncertain || !online || !navigator.onLine) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const details = {}
    const invalid = {}
    for (const [name, label, max] of medicineFields) {
      const value = String(fields.get(name) ?? '').trim()
      details[name] = value
      if (!value) invalid[name] = label + ' is required.'
      else if (value.length > max) invalid[name] = 'Use at most ' + max + ' characters.'
    }
    if (details.unit_price && !/^\d{1,10}(?:\.\d{1,2})?$/.test(details.unit_price)) {
      invalid.unit_price = 'Enter a non-negative price with up to 10 whole digits and 2 decimal places.'
    }
    setMessage('')
    setErrors(invalid)
    if (Object.keys(invalid).length) {
      form.elements.namedItem(Object.keys(invalid)[0])?.focus()
      return
    }
    lock.current = true
    setSaving(true)
    try {
      const response = await registerMedicine(details)
      if (!(Number(response?.data?.medicine_id) > 0) || !response.data.medicine_code) {
        throw new Error('Registration unconfirmed')
      }
      setOpen(false)
      onRegistered(response.data.medicine_code)
    } catch (error) {
      if (error.status === 422) {
        const fieldErrors = {}
        for (const [name] of medicineFields) {
          const issue = error.fields?.[name]
          if (issue) fieldErrors[name] = Array.isArray(issue) ? issue[0] : issue
        }
        setErrors(fieldErrors)
        setMessage(Object.keys(fieldErrors).length ? 'Check the highlighted fields.' : 'Check the medicine details and try again.')
      } else if (error.status === 403) {
        setMessage('You need permission to manage medicines.')
      } else if ([401, 419].includes(error.status)) {
        setMessage('Your session expired. Sign in again before registering a medicine.')
      } else if (error.status === 429) {
        setMessage('Please wait before trying again.')
      } else {
        setUncertain(true)
        setMessage('Could not confirm registration. Close this form, refresh inventory and search for the code before trying again.')
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button type="button" disabled={!available}
          className={'flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-white hover:bg-[#064D99] disabled:opacity-60 ' + focus}>
          <Plus size={17} aria-hidden="true" /> Register medicine
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
        <Dialog.Content onInteractOutside={event => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-[#17263B] shadow-xl">
          <Dialog.Title className="text-xl font-bold">Register medicine</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-slate-600">
            All fields are required. New medicines start with zero stock. Record stock receipts separately.
          </Dialog.Description>
          <form onSubmit={submit} noValidate className="mt-5 space-y-5 text-sm">
            <fieldset disabled={saving || uncertain} className="grid min-w-0 gap-4 sm:grid-cols-2">
              {medicineFields.map(([name, label, max, placeholder]) => (
                <div key={name} className="min-w-0">
                  <label htmlFor={'med-' + name} className="block font-medium">{label}</label>
                  <input id={'med-' + name} name={name} required maxLength={max} autoComplete="off"
                    inputMode={name === 'unit_price' ? 'decimal' : 'text'} placeholder={placeholder}
                    aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? 'issue-' + name : undefined}
                    className={'mt-1.5 w-full rounded-lg border px-3 py-2.5 ' + focus +
                      (errors[name] ? ' border-red-600' : ' border-slate-300')} />
                  {errors[name] && <p id={'issue-' + name} className="mt-1 text-xs text-red-800">{errors[name]}</p>}
                </div>
              ))}
            </fieldset>
            {message && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{message}</p>}
            {!online && <p role="status" className="text-amber-900">Reconnect before saving.</p>}
            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
              <Dialog.Close asChild>
                <button type="button" disabled={saving} className={'rounded-lg border border-slate-300 px-4 py-2 font-semibold ' + focus}>
                  {uncertain ? 'Close' : 'Cancel'}
                </button>
              </Dialog.Close>
              <button type="submit" disabled={saving || !online || uncertain}
                className={'rounded-lg bg-[#075FBD] px-4 py-2.5 font-semibold text-white hover:bg-[#064D99] disabled:opacity-60 ' + focus}>
                {saving ? 'Saving…' : 'Save medicine'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function normalizedPrice(value) {
  const text = String(value).trim()
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  return String(Number(whole)) + '.' + fraction.padEnd(2, '0')
}

// Medicines are deactivated, never deleted, so old prescriptions stay correct.
const StatusButton = ({ row, onSaved }) => {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const removed = row.stock_status === 'INACTIVE'

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await updateMedicineStatus(row.medicine_id, removed)
      setConfirming(false)
      onSaved(row.medicine_code + (removed ? ' is active again.' : ' was removed from the catalogue.'))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm font-semibold">
      {confirming ? (
        <>
          <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-red-700 px-3 py-2 text-white disabled:opacity-60">
            {busy ? 'Saving…' : removed ? 'Confirm restore' : 'Confirm remove'}
          </button>
          <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="px-2 py-2">Cancel</button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={removed ? 'px-2 py-2 text-teal-800' : 'px-2 py-2 text-red-700'}>
          {removed ? 'Restore' : 'Remove'}
        </button>
      )}
      {error && <span role="alert" className="text-red-800">{error}</span>}
    </span>
  )
}

function PriceEditor({ row, onSaved }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const proposed = normalizedPrice(value)
  const original = normalizedPrice(row.unit_price)
  const inputId = 'price-' + row.medicine_id

  function changeOpen(next) {
    if (lock.current) return
    setOpen(next)
    setValue(original)
    setReview(false)
    setBlocked(false)
    setError('')
  }

  function preview(event) {
    event.preventDefault()
    if (!proposed) return setError('Enter a non-negative price with up to 10 whole digits and 2 decimal places.')
    if (proposed === original) return setError('Enter a different price to make a change.')
    setError('')
    setReview(true)
  }

  async function confirm() {
    if (lock.current || !open || !review || blocked || !proposed || proposed === original) return
    lock.current = true
    setBusy(true)
    setError('')
    let sent = false
    try {
      const latest = readRows(await getMedicines()).find(m => m.medicine_id === row.medicine_id)
      if (!latest || latest.medicine_code !== row.medicine_code ||
          latest.medicine_name !== row.medicine_name || latest.strength !== row.strength ||
          latest.dispensing_unit !== row.dispensing_unit || latest.dosage_form !== row.dosage_form ||
          latest.stock_status === 'INACTIVE' || normalizedPrice(latest.unit_price) !== original) {
        setBlocked(true)
        setError('The catalogue changed. Close this window and refresh before editing again.')
        return
      }
      if (!navigator.onLine) throw Error('Offline')
      sent = true
      const response = await updateMedicinePrice(row.medicine_id, proposed)
      if (!response?.data) throw Error('Price update unconfirmed')
      setOpen(false)
      onSaved(row.medicine_code, proposed)
    } catch (cause) {
      if (cause.status === 422) {
        setReview(false)
        setError(cause.fields?.unit_price?.[0] || 'Check the price and try again.')
      } else if (cause.status === 403) {
        setError('You need permission to manage medicines.')
      } else if ([401, 419].includes(cause.status)) {
        setError('Sign in again and check the current price.')
      } else if (sent) {
        setBlocked(true)
        setError('Could not confirm the change. Close and refresh inventory to check the price before trying again.')
      } else {
        setError('Could not check the current price. No update was sent. Check your connection.')
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={'Edit price for ' + row.medicine_name + ' ' + row.medicine_code}
          className={'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-blue-100 ' + focus}>
          <Pencil size={15} aria-hidden="true" /> Edit price
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
        <Dialog.Content onInteractOutside={event => event.preventDefault()}
          onEscapeKeyDown={event => { if (busy) event.preventDefault() }}
          className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-sm text-[#17263B] shadow-xl">
          <Dialog.Title className="text-xl font-bold">{review ? 'Confirm price change' : 'Edit unit price'}</Dialog.Title>
          <Dialog.Description className="mt-2 break-words text-slate-600">
            {row.medicine_name} · {row.strength} · {row.dosage_form} · {row.medicine_code}
          </Dialog.Description>
          <div className="my-4 space-y-2 rounded-xl bg-slate-50 p-4 tabular-nums">
            <p className="flex flex-wrap justify-between gap-2">Current price per {row.dispensing_unit}<strong>MWK {amount.format(original)}</strong></p>
            {review && <p className="flex flex-wrap justify-between gap-2 font-semibold text-[#075FBD]">New price<strong>MWK {amount.format(proposed)}</strong></p>}
          </div>
          {!review && <form id={inputId + '-form'} onSubmit={preview} noValidate>
            <label htmlFor={inputId} className="font-semibold">New unit price (MWK)</label>
            <input id={inputId} inputMode="decimal" autoComplete="off" required value={value}
              aria-invalid={Boolean(error)} aria-describedby={error ? inputId + '-error' : undefined}
              onChange={e => { setValue(e.target.value); setError('') }}
              className={'mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 ' + focus} />
          </form>}
          {review && proposed === '0.00' && <p className="font-semibold text-amber-900">This sets the unit price to zero.</p>}
          <p className="mt-4 leading-6 text-slate-600">This updates the catalogue only. Stock and existing invoice prices stay unchanged.</p>
          {error && <p role="alert" id={inputId + '-error'} className="mt-3 rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-3 font-semibold">
            <Dialog.Close asChild>
              <button type="button" disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2">{blocked ? 'Close' : 'Cancel'}</button>
            </Dialog.Close>
            {!blocked && (review ? (
              <button key="confirm" type="button" onClick={confirm} disabled={busy}
                className="rounded-lg bg-[#075FBD] px-4 py-2 text-white disabled:opacity-60">{busy ? 'Checking and saving…' : 'Confirm price'}</button>
            ) : (
              <button key="review" type="submit" form={inputId + '-form'} className="rounded-lg bg-[#075FBD] px-4 py-2 text-white">Review price</button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function StockReceipt({ row, online, onClose, onSaved }) {
  const [quantity, setQuantity] = useState('')
  const [notes, setNotes] = useState('')
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const lock = useRef(false)
  const count = Number(quantity)
  const valid = /^[1-9]\d*$/.test(quantity) && count <= 2147483647 &&
    Number.isSafeInteger(row.stock + count)

  function preview(event) {
    event.preventDefault()
    if (!valid) {
      setError('Enter a whole number between 1 and 2,147,483,647.')
      return
    }
    setError('')
    setReview(true)
  }

  async function confirm() {
    if (!review || !valid || !online || blocked || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    let sent = false
    try {
      const latest = readRows(await getMedicines()).find(m => m.medicine_id === row.medicine_id)
      if (!latest || latest.stock !== row.stock || latest.stock_status === 'INACTIVE' ||
          latest.medicine_code !== row.medicine_code || latest.medicine_name !== row.medicine_name ||
          latest.dispensing_unit !== row.dispensing_unit || latest.strength !== row.strength ||
          latest.dosage_form !== row.dosage_form) {
        setBlocked(true)
        setError('The medicine or stock balance changed. Nothing was submitted. Close and refresh inventory.')
        return
      }
      if (!navigator.onLine) throw Error('Offline')
      sent = true
      const result = await receiveStock({
        medicine_id: row.medicine_id,
        quantity: count,
        notes: notes.trim() || null,
      })
      const movement = result?.data
      if (movement?.medicine_id !== row.medicine_id || movement.movement_type !== 'RECEIPT' ||
          movement.quantity_change !== count || !(Number(movement.stock_movement_id) > 0)) {
        throw Error('Unconfirmed stock receipt')
      }
      onSaved(movement.stock_movement_id)
    } catch (cause) {
      if (cause.status === 422) {
        setReview(false)
        setError(cause.fields?.quantity?.[0] || cause.fields?.notes?.[0] ||
          cause.fields?.medicine_id?.[0] || 'Check the receipt details and try again.')
      } else if (cause.status === 403) {
        setError('You need permission to receive stock.')
      } else if ([401, 419].includes(cause.status)) {
        setError('Sign in again and check the inventory before continuing.')
      } else if (sent) {
        setBlocked(true)
        setError('Receipt status is uncertain. Do not submit again. Refresh inventory and verify the stock movements first.')
      } else {
        setError('Could not check the current balance. No receipt was sent. Check your connection.')
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !lock.current) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
        <Dialog.Content onInteractOutside={event => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-sm text-[#17263B] shadow-xl">
          <Dialog.Title className="text-xl font-bold">{review ? 'Confirm stock receipt' : 'Receive stock'}</Dialog.Title>
          <Dialog.Description className="mt-2 break-words text-slate-600">
            {row.medicine_name} · {row.strength} · {row.dosage_form} · {row.medicine_code}
          </Dialog.Description>
          <div className="my-4 space-y-2 rounded-xl bg-slate-50 p-4 tabular-nums">
            <p className="flex justify-between gap-2">Dispensing unit <strong>{row.dispensing_unit}</strong></p>
            <p className="flex justify-between gap-2">Current stock <strong>{row.stock.toLocaleString('en-GB')}</strong></p>
            {review && <>
              <p className="flex justify-between gap-2">Received <strong>+{count.toLocaleString('en-GB')}</strong></p>
              <p className="flex justify-between gap-2 border-t border-slate-200 pt-2 font-semibold text-[#075FBD]">Expected stock <strong>{(row.stock + count).toLocaleString('en-GB')}</strong></p>
            </>}
          </div>
          {review ? (
            <>
              {notes.trim() && <p className="mb-3 whitespace-pre-wrap break-words">{notes.trim()}</p>}
              <p>Confirm only the new units received. This adds to the existing balance.</p>
            </>
          ) : (
            <form id="receive-stock" onSubmit={preview} noValidate>
              <label htmlFor="incoming-qty" className="font-semibold">Quantity received</label>
              <input id="incoming-qty" inputMode="numeric" autoComplete="off" required value={quantity}
                onChange={e => { setQuantity(e.target.value); setError('') }}
                className={'mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 ' + focus} />
              <p className="mt-1 text-xs text-slate-600">Enter the incoming quantity only.</p>
              <label className="mt-4 block font-semibold" htmlFor="receipt-notes">Notes (optional)</label>
              <textarea id="receipt-notes" maxLength={255} rows={2} value={notes} placeholder="Delivery reference or supplier"
                onChange={e => setNotes(e.target.value)}
                className={'mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 ' + focus} />
            </form>
          )}
          {!online && <p role="status" className="mt-3 text-amber-900">You are offline. Reconnect before continuing.</p>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-3 font-semibold">
            <Dialog.Close asChild>
              <button type="button" disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2">{blocked ? 'Close' : 'Cancel'}</button>
            </Dialog.Close>
            {!blocked && (review ? <>
              <button type="button" disabled={busy} className="text-[#075FBD]" onClick={() => { setReview(false); setError('') }}>Edit</button>
              <button key="confirm" type="button" disabled={busy || !online} onClick={confirm}
                className="rounded-lg bg-[#075FBD] px-4 py-2 text-white disabled:opacity-60">{busy ? 'Checking and saving…' : 'Confirm receipt'}</button>
            </> : (
              <button key="review" type="submit" form="receive-stock" disabled={!online}
                className="rounded-lg bg-[#075FBD] px-4 py-2 text-white disabled:opacity-60">Review receipt</button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const reasons = [
  ['DAMAGED', 'Damaged'],
  ['EXPIRED', 'Expired'],
  ['MISSING', 'Missing'],
  ['CORRECTION', 'Recording correction'],
]

function StockAdjustment({ row, online, onClose, onSaved }) {
  const [reason, setReason] = useState('')
  const [direction, setDirection] = useState('')
  const [quantity, setQuantity] = useState('')
  const [notes, setNotes] = useState('')
  const [review, setReview] = useState(false)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const choice = reasons.find(([code]) => code === reason)
  const increase = reason === 'CORRECTION' && direction === 'increase'
  const change = Number(quantity) * (increase ? 1 : -1)
  const balance = row.stock + change
  const field = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal ' + focus
  const primary = 'rounded-lg bg-[#075FBD] px-4 py-2 text-white hover:bg-[#064D99] disabled:opacity-60 ' + focus

  function validationError() {
    if (!choice) return 'Choose a reason for this adjustment.'
    if (reason === 'CORRECTION' && !direction) return 'Choose whether to increase or decrease stock.'
    if (!/^[1-9]\d*$/.test(quantity) || Math.abs(change) > 2147483647) {
      return 'Enter a positive whole number up to 2,147,483,647 without a sign.'
    }
    if (balance < 0) return 'You can remove at most ' + row.stock + ' units from this balance.'
    if (!Number.isSafeInteger(balance)) return 'The resulting balance is too large.'
    if (!notes.trim() || notes.trim().length > 240) return 'Explain the adjustment in 1 to 240 characters.'
    return ''
  }

  function preview(event) {
    event.preventDefault()
    const message = validationError()
    setError(message)
    if (!message && online) setReview(true)
  }

  async function confirm() {
    if (!review || blocked || lock.current || !online || validationError()) return
    lock.current = true
    setBusy(true)
    setError('')
    let sent = false
    try {
      const latest = readRows(await getMedicines()).find(item => item.medicine_id === row.medicine_id)
      if (!latest || latest.stock_status === 'INACTIVE' ||
          ['stock', 'medicine_code', 'medicine_name', 'strength', 'dosage_form', 'dispensing_unit']
            .some(key => latest[key] !== row[key])) {
        setBlocked(true)
        setError('The medicine or stock changed. Nothing was submitted. Close and refresh inventory.')
        return
      }
      if (!navigator.onLine) throw new Error('Offline')
      sent = true
      const response = await adjustStock({
        medicine_id: row.medicine_id,
        expected_stock: row.stock,
        quantity_change: change,
        reason,
        notes: notes.trim(),
      })
      const saved = response?.data
      if (saved?.movement_type !== 'ADJUSTMENT' || saved.medicine_id !== row.medicine_id ||
          saved.quantity_before !== row.stock || saved.quantity_change !== change ||
          saved.quantity_in_stock !== balance || saved.reason !== reason ||
          !/^[1-9]\d*$/.test(String(saved.stock_movement_id))) throw new Error('Unconfirmed adjustment')
      onSaved(saved)
    } catch (cause) {
      if (cause.status === 422) {
        setReview(false)
        setError(Object.values(cause.fields ?? {}).flat()[0] || 'Check the adjustment details.')
      } else if (cause.status === 409) {
        setBlocked(true)
        setError('Adjustment rejected. Close and refresh inventory to check the latest balance.')
      } else if (cause.status === 403) {
        setBlocked(true)
        setError('You need permission to adjust stock.')
      } else if ([401, 419].includes(cause.status)) {
        setBlocked(true)
        setError('Sign in again and check stock movement history before continuing.')
      } else if (sent) {
        setBlocked(true)
        setError('Save status unknown. Do not submit again. Check Stock Movement History first.')
      } else {
        setError('Unable to verify the balance. No adjustment was sent. Check your connection.')
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !lock.current) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
        <Dialog.Content onInteractOutside={event => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-sm text-[#17263B] shadow-xl">
          <Dialog.Title className="text-xl font-bold">{review ? 'Confirm stock adjustment' : 'Adjust stock'}</Dialog.Title>
          <Dialog.Description className="mt-2 break-words leading-6 text-slate-600">
            {row.medicine_name} · {row.strength} · {row.dosage_form} · {row.medicine_code}
          </Dialog.Description>
          <div aria-live="polite" className="my-4 space-y-2 rounded-xl bg-slate-50 p-4 tabular-nums">
            <p className="flex justify-between gap-3">Current stock <strong>{row.stock.toLocaleString('en-GB')}</strong></p>
            <p className="flex justify-between gap-3">Dispensing unit <strong>{row.dispensing_unit}</strong></p>
            {review && <>
              <p className="flex justify-between gap-3">{choice[1]} <strong className={increase ? 'text-teal-800' : 'text-red-800'}>
                {increase && '+'}{change.toLocaleString('en-GB')}</strong></p>
              <p className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-semibold text-[#075FBD]">New balance <span>{balance.toLocaleString('en-GB')}</span></p>
            </>}
          </div>
          {review ? (
            <div className="space-y-3">
              <p className="font-semibold">Explanation</p>
              <p className="whitespace-pre-wrap break-words">{notes.trim()}</p>
              <p className="text-slate-600">This change will be recorded in stock history under your account.</p>
            </div>
          ) : (
            <form id="adjust-stock" onSubmit={preview} onChange={() => setError('')} noValidate className="space-y-4">
              <label className="block font-semibold">Reason
                <select required className={field} value={reason} onChange={e => { setReason(e.target.value); setDirection('') }}>
                  <option value="">Select a reason</option>
                  {reasons.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
              {reason === 'CORRECTION' && (
                <label className="block font-semibold">Correction direction
                  <select required className={field} value={direction} onChange={e => setDirection(e.target.value)}>
                    <option value="">Select a direction</option>
                    <option value="decrease">Decrease stock</option>
                    <option value="increase">Increase stock</option>
                  </select>
                </label>
              )}
              <label className="block font-semibold">Quantity to {increase ? 'add' : reason === 'CORRECTION' && !direction ? 'adjust' : 'remove'}
                <input required autoComplete="off" inputMode="numeric" className={field} value={quantity} onChange={e => setQuantity(e.target.value)} />
                <span className="mt-1 block text-xs font-normal text-slate-600">Enter the number of units affected, without a plus or minus sign.</span>
              </label>
              <label className="block font-semibold">Explanation (required)
                <textarea required rows={3} maxLength={240} className={field} value={notes} onChange={e => setNotes(e.target.value)} />
                <span className="block text-right text-xs font-normal text-slate-500">{notes.length}/240</span>
              </label>
            </form>
          )}
          {!online && <p role="status" className="mt-3 text-amber-900">Reconnect before continuing.</p>}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-red-950">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-3 font-semibold">
            <Dialog.Close asChild>
              <button type="button" disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2">{blocked ? 'Close' : 'Cancel'}</button>
            </Dialog.Close>
            {!blocked && (review ? <>
              <button type="button" disabled={busy} className="text-[#075FBD]" onClick={() => { setReview(false); setError('') }}>Edit</button>
              <button key="confirm" type="button" className={primary} disabled={busy || !online} onClick={confirm}>
                {busy ? 'Checking and saving…' : 'Confirm adjustment'}
              </button>
            </> : (
              <button key="review" type="submit" form="adjust-stock" className={primary} disabled={!online}>Review adjustment</button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export const MedicineInventoryPage = ({ canManageStock = true }) => {
  const [adjusting, setAdjusting] = useState(null)
  const [receiving, setReceiving] = useState(null)
  const [success, setSuccess] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('ALL')
  const [attempt, setAttempt] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [result, setResult] = useState(null)
  const current = result?.attempt === attempt ? result : null
  const rows = current?.rows
  const loading = online && !current

  useEffect(() => {
    function reconnect() {
      setOnline(true)
      setAttempt(n => n + 1)
    }
    function disconnect() {
      setOnline(false)
      setResult(null)
    }
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', disconnect)
    return () => {
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', disconnect)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    async function load() {
      try {
        const medicines = readRows(await getMedicines(controller.signal))
        if (!controller.signal.aborted) setResult({ attempt, rows: medicines, updated: time.format(new Date()) })
      } catch (error) {
        if (!controller.signal.aborted) setResult({ attempt, error: loadError(error) })
      }
    }
    load()
    return () => controller.abort()
  }, [attempt, online])

  const term = query.trim().toLowerCase()
  const visible = (rows ?? []).filter(row =>
    (status === 'ALL' || row.stock_status === status) &&
    [row.medicine_name, row.medicine_code, row.strength, row.dosage_form].join(' ').toLowerCase().includes(term),
  )

  function clearFilters() {
    setQuery('')
    setStatus('ALL')
  }

  return (
    <section aria-labelledby="inventory-heading" className="space-y-5 text-[#17263B]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="inventory-heading" className="sr-only">Medicine Inventory</h1>
          {rows && <p className="text-sm text-slate-600">Updated {current.updated} Malawi time</p>}
        </div>
        <div className="flex flex-wrap gap-3 text-sm font-semibold">
          <button type="button" disabled={loading || !online} onClick={() => setAttempt(n => n + 1)}
            className={'flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-[#075FBD] hover:bg-blue-50 disabled:opacity-60 ' + focus}>
            <RefreshCw size={16} aria-hidden="true" className={loading ? 'motion-safe:animate-spin' : ''} /> Refresh
          </button>
          <MedicineRegistration online={online} available={online && Boolean(rows)} onRegistered={code => {
            clearFilters()
            setSuccess('Medicine ' + code + ' registered.')
            setAttempt(n => n + 1)
          }} />
        </div>
      </header>
      {adjusting && <StockAdjustment row={adjusting} online={online} onClose={() => setAdjusting(null)}
        onSaved={saved => {
          setSuccess(adjusting.medicine_code + ' adjusted to ' + saved.quantity_in_stock + ' · Movement #' + saved.stock_movement_id)
          setAdjusting(null)
          clearFilters()
          setAttempt(n => n + 1)
        }} />}
      {receiving && <StockReceipt row={receiving} online={online} onClose={() => setReceiving(null)}
        onSaved={movementId => {
          setSuccess('Stock received for ' + receiving.medicine_code + ' · Movement #' + movementId)
          setReceiving(null)
          clearFilters()
          setAttempt(n => n + 1)
        }} />}
      {success && !current?.error && (
        <Toast.Provider duration={5000}>
          <Toast.Root key={success} onOpenChange={open => { if (!open) setSuccess('') }}
            className="flex items-center gap-3 rounded-2xl border-l-4 border-teal-500 bg-white p-4 text-sm text-teal-950 shadow-xl">
            <CircleCheck size={18} aria-hidden="true" />
            <Toast.Description className="min-w-0 flex-1 break-words">{success}</Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="px-2 text-xl">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
      )}
      {!online && <p role="status" className="rounded-lg bg-amber-50 p-4 text-amber-950">You’re offline. Inventory will reload when you reconnect.</p>}
      {online && current?.error && <>
        <Toast.Provider duration={6500}>
          <Toast.Root key={attempt} className="flex items-center gap-3 rounded-2xl border-l-4 border-red-600 bg-white p-4 text-sm text-red-950 shadow-xl">
            <Toast.Description className="flex-1">{current.error}</Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="px-2 text-xl">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
        <p className="rounded-lg bg-red-50 p-4 text-sm text-red-950">{success && success + ' '}{current.error}</p>
      </>}
      {loading && <p role="status" className="rounded-xl bg-white p-5 text-slate-600">Loading medicine inventory…</p>}
      {online && rows && <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {filters.slice(0, 4).map(({ id, label, Icon, color }) => (
            <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}
              className={'flex flex-wrap items-center gap-3 rounded-2xl p-4 text-left shadow-sm hover:shadow-md aria-pressed:ring-2 aria-pressed:ring-[#075FBD] aria-pressed:ring-offset-2 ' + color + ' ' + focus}>
              <span className="grid size-10 place-items-center rounded-full bg-white text-[#075FBD]"><Icon size={21} aria-hidden="true" /></span>
              <span className="text-sm font-semibold">{label}
                <span className="mt-1 block text-2xl font-bold tabular-nums">{id === 'ALL' ? rows.length : rows.filter(row => row.stock_status === id).length}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="relative min-w-0 flex-auto">
              <Search size={17} aria-hidden="true" className="absolute left-3 top-3 text-slate-500" />
              <input type="search" aria-label="Search medicines" placeholder="Search name, code, strength or form"
                value={query} onChange={e => setQuery(e.target.value)}
                className={'w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 ' + focus} />
            </label>
            <select aria-label="Stock status" className={'rounded-lg border border-slate-300 bg-white px-3 py-2.5 ' + focus}
              value={status} onChange={e => setStatus(e.target.value)}>
              {filters.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            {(query || status !== 'ALL') && <button type="button" onClick={clearFilters} className={'font-semibold text-[#075FBD] ' + focus}>Clear filters</button>}
          </div>
          <p role="status" className="my-4 text-sm text-slate-600">Showing {visible.length} of {rows.length} medicines</p>
          {visible.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-6 text-center text-sm">{rows.length ? 'No matches. Try another search or clear the filters.' : 'No medicines have been registered.'}</p>
          ) : (
            <div className={'overflow-x-auto rounded-xl border border-slate-100 ' + focus} tabIndex={0} role="region" aria-label="Inventory results">
              <table className="w-full min-w-[54rem] text-left text-sm">
                <thead className="bg-[#F4F7FB]"><tr>
                  {['Medicine', 'Form', 'Unit price (MWK)', 'Quantity', 'Status', 'Actions'].map((name, i) =>
                    <th key={name} scope="col" className={'whitespace-nowrap p-3 ' + (i === 2 || i === 3 ? 'text-right' : '')}>{name}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map(row => (
                    <tr key={row.medicine_id} className="hover:bg-slate-50">
                      <th scope="row" className="max-w-xs break-words p-3 font-semibold">{row.medicine_name}
                        <span className="mt-1 block text-xs font-normal text-slate-600">{row.strength}</span>
                        <span className="mt-1 block break-all text-xs font-normal text-slate-500">{row.medicine_code}</span>
                      </th>
                      <td className="p-3">{row.dosage_form}</td>
                      <td className="p-3 text-right tabular-nums">{amount.format(row.unit_price)}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{row.stock.toLocaleString('en-GB')}
                        <span className="block text-xs font-normal text-slate-600">{row.dispensing_unit}</span>
                      </td>
                      <td className="p-3"><span className={'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ' + row.status.badge}>{row.status.label}</span></td>
                      <td className="p-3">
                        {row.stock_status === 'INACTIVE' ? '—' : <div className="flex flex-wrap items-center gap-2">
                          {canManageStock && <>
                            <button type="button" onClick={() => setReceiving(row)}
                              aria-label={'Receive stock for ' + row.medicine_name + ' ' + row.medicine_code}
                              className={'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-50 px-3 py-2 font-semibold text-teal-900 hover:bg-teal-100 ' + focus}>
                              <PackagePlus size={15} aria-hidden="true" /> Receive stock
                            </button>
                            <button type="button" onClick={() => setAdjusting(row)}
                              aria-label={'Adjust stock for ' + row.medicine_name + ' ' + row.medicine_code}
                              className={'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-50 px-3 py-2 font-semibold text-amber-900 hover:bg-amber-100 ' + focus}>
                              <SlidersHorizontal size={15} aria-hidden="true" /> Adjust stock
                            </button>
                          </>}
                          {!canManageStock && (
                            <StatusButton row={row} onSaved={(message) => {
                              setSuccess(message)
                              setAttempt(n => n + 1)
                            }} />
                          )}
                          <PriceEditor row={row} onSaved={(code, price) => {
                          setSuccess(code + ' updated to MWK ' + amount.format(price) + ' per unit.')
                          setAttempt(n => n + 1)
                          }} />
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>}
    </section>
  )
}