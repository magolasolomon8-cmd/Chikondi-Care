import { recordReconciliation } from '../../api/accountantApi.js'
import { useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Save } from 'lucide-react'

const focusStyle =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]'

export default function PaymentReconciliationForm({
  businessDate,
  paymentMethod,
  expectedAmount,
  onClose,
}) {
  const lock = useRef(false)
  const expected = String(expectedAmount).replace(/^MWK\s*/, '').replaceAll(',', '')
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving || saved || lock.current) return

    setError('')
    setFieldErrors({})

    const text = amount.trim()
    const errors = {}

    if (!/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(text)) {
      errors.actual_amount =
        'Enter an amount such as 6200 or 6200.50, using digits and up to two decimal places.'
    }

    if (notes.trim().length > 255) {
      errors.notes = 'Keep the note within 255 characters.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      const firstField = errors.actual_amount ? 'actual_amount' : 'notes'
      event.currentTarget.elements.namedItem(firstField)?.focus()
      return
    }

    // Laravel expects a decimal string with exactly two digits after the point.
    const [whole, fraction = ''] = text.split('.')
    const actualAmount = `${whole}.${fraction.padEnd(2, '0')}`

    if (!/^(0|[1-9]\d{0,11})\.\d{2}$/.test(expected)) {
      setError('Cannot verify the displayed total. Close and reload the daily summary.')
      return
    }
    if (actualAmount !== expected && !notes.trim()) {
      setFieldErrors({ notes: 'Explain the shortage or surplus before saving.' })
      event.currentTarget.elements.namedItem('notes')?.focus()
      return
    }
    lock.current = true
    setSaving(true)

    try {
      const response = await recordReconciliation({
        expected_amount: expected,
        business_date: businessDate,
        payment_method: paymentMethod,
        actual_amount: actualAmount,
        notes: notes.trim() || null,
      })

      if (!response?.data?.reconciliation_id) {
        throw new Error(
          'The server did not confirm the reconciliation. Verify the record before submitting again.',
        )
      }

      setSaved(response.data)
    } catch (cause) {
      const serverErrors = {}
      if (cause.fields?.actual_amount?.[0]) {
        serverErrors.actual_amount = cause.fields.actual_amount[0]
      }
      if (cause.fields?.notes?.[0]) {
        serverErrors.notes = cause.fields.notes[0]
      }

      if (Object.keys(serverErrors).length > 0) {
        setFieldErrors(serverErrors)
      } else {
        setError(
          cause instanceof TypeError
            ? 'The connection was interrupted. Your entries are still here. Verify whether the reconciliation was recorded before retrying.'
            : cause.message,
        )
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="reconciliation-title"
      className="mt-5 rounded-2xl border border-slate-200 bg-white p-5"
    >
      <h2 id="reconciliation-title" className="text-lg font-semibold">
        Reconcile {paymentMethod} payments
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Business date {businessDate} · Expected {expectedAmount}
      </p>

      {saved ? (
        <>
          <div
            role="status"
            className="mt-4 rounded-lg border-l-4 border-teal-600 bg-teal-50 p-3 text-sm text-teal-950"
          >
            <p className="flex items-center gap-2 font-semibold">
              <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
              Reconciliation #{saved.reconciliation_id} recorded.
            </p>
            <p className="mt-1">
              Expected MWK {saved.expected_amount} · Counted MWK {saved.actual_amount}
            </p>
            <p className="mt-1">
              {saved.matches
                ? 'The counted amount matches the recorded payments.'
                : 'The counted amount differs from the recorded payments. The difference has been recorded.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`mt-4 rounded-lg px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 ${focusStyle}`}
          >
            Back to payments
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-4">
          <fieldset disabled={saving} className="space-y-4 disabled:opacity-70">
            <div>
              <label htmlFor="actual-amount" className="block text-sm font-medium">
                Amount actually counted (MWK)
              </label>
              <input
                id="actual-amount"
                name="actual_amount"
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setFieldErrors((previous) => ({ ...previous, actual_amount: '' }))
                }}
                aria-invalid={Boolean(fieldErrors.actual_amount)}
                aria-describedby={fieldErrors.actual_amount ? 'actual-amount-error' : undefined}
                className={`mt-1 w-full max-w-xs rounded-lg border bg-white px-3 py-2 ${
                  fieldErrors.actual_amount ? 'border-red-500' : 'border-slate-300'
                } ${focusStyle}`}
              />
              {fieldErrors.actual_amount && (
                <p id="actual-amount-error" className="mt-1 text-sm text-red-800">
                  {fieldErrors.actual_amount}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reconciliation-notes" className="block text-sm font-medium">
                Notes (required for a shortage or surplus)
              </label>
              <textarea
                id="reconciliation-notes"
                name="notes"
                rows={3}
                maxLength={255}
                value={notes}
                onChange={(event) => {
                  setNotes(event.target.value)
                  setFieldErrors((previous) => ({ ...previous, notes: '' }))
                }}
                aria-invalid={Boolean(fieldErrors.notes)}
                aria-describedby={fieldErrors.notes ? 'notes-error' : undefined}
                className={`mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 ${focusStyle}`}
              />
              {fieldErrors.notes && (
                <p id="notes-error" className="mt-1 text-sm text-red-800">
                  {fieldErrors.notes}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className={`inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] ${focusStyle}`}
              >
                <Save aria-hidden="true" className="size-4" />
                {saving ? 'Recording…' : 'Record reconciliation'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusStyle}`}
              >
                Cancel
              </button>
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="mt-4 flex gap-2 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  )
}