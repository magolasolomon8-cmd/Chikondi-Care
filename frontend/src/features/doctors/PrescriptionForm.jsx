import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Pill } from 'lucide-react'
import { Toast } from 'radix-ui'
import { getMedicineOptions, savePrescription } from '../../api/consultationApi.js'
import SavedPrescriptions from './SavedPrescriptions.jsx'

function messageFor(error, saving = false) {
  const messages = {
    401: 'Please sign in again.',
    419: 'Your session expired. Sign in again.',
    403: 'You do not have permission to prescribe medicine.',
    404: 'This consultation could not be found.',
    409: /invoice/i.test(error.message)
      ? 'The invoice has already been issued. No more medicines can be added.'
      : 'Check the saved prescriptions. This medicine may already be listed.',
    422: 'Check the prescription details and try again.',
    429: 'Please wait a minute before trying again.',
  }
  return messages[error.status] || (saving
    ? 'We could not confirm the save. Check the saved prescriptions before trying again.'
    : 'Could not load medicines. Check your connection and try again.')
}

const inputStyle =
  'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD]'

const fields = [
  { name: 'medicine_id', label: 'Medicine' },
  { name: 'dosage', label: 'Dosage', maxLength: 100 },
  { name: 'frequency', label: 'Frequency', maxLength: 100 },
  { name: 'duration', label: 'Duration', maxLength: 60 },
  { name: 'quantity_prescribed', label: 'Quantity prescribed', type: 'number' },
  { name: 'instructions', label: 'Instructions (optional)', maxLength: 2000 },
]

const maxQuantity = 4294967295

const buttonStyle =
  'rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-60'

export default function PrescriptionForm({ consultationId }) {
  const lock = useRef(false)
  const [medicines, setMedicines] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [prescriptionRefreshKey, setPrescriptionRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadMedicines() {
      try {
        const { data } = await getMedicineOptions(controller.signal)
        if (!Array.isArray(data)) {
          throw new Error('The server returned an unexpected medicine list.')
        }

        if (!controller.signal.aborted) setMedicines(data)
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookupError(messageFor(error))
        }
      }
    }

    loadMedicines()
    return () => controller.abort()
  }, [attempt])

  function showFieldErrors(form, errors) {
    setFieldErrors(errors)
    const first = fields.find(({ name }) => errors[name])

    if (first) {
      requestAnimationFrame(() => form.elements.namedItem(first.name)?.focus())
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (lock.current || saving || !medicines?.length) return

    const form = event.currentTarget
    const formData = new FormData(form)

    const values = {
      medicine_id: Number(formData.get('medicine_id')),
      dosage: String(formData.get('dosage') ?? '').trim(),
      frequency: String(formData.get('frequency') ?? '').trim(),
      duration: String(formData.get('duration') ?? '').trim(),
      quantity_prescribed: Number(formData.get('quantity_prescribed')),
      instructions: String(formData.get('instructions') ?? '').trim() || null,
    }

    setFeedback(null)
    setFieldErrors({})

    const errors = {}
    const medicine = medicines.find(
      (option) => Number(option.medicine_id) === values.medicine_id,
    )

    if (!medicine) errors.medicine_id = 'Choose a medicine.'
    if (!values.dosage) errors.dosage = 'Enter the dosage.'
    if (!values.frequency) errors.frequency = 'Enter the frequency.'
    if (!values.duration) errors.duration = 'Enter the duration.'

    const quantity = values.quantity_prescribed
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity) {
      errors.quantity_prescribed = 'Enter a whole number from 1 to 4,294,967,295.'
    }

    if (Object.keys(errors).length > 0) {
      showFieldErrors(form, errors)
      return
    }

    lock.current = true
    setSaving(true)

    try {
      const { data } = await savePrescription(consultationId, values)
      if (!Number.isSafeInteger(data?.prescription_id) || data.prescription_id < 1 ||
          String(data.consultation_id) !== String(consultationId) ||
          data.medicine_id !== values.medicine_id ||
          data.quantity_prescribed !== values.quantity_prescribed) {
        throw new Error('Unconfirmed prescription')
      }

      form.reset()
      setPrescriptionRefreshKey((previous) => previous + 1)
      setFeedback({
        message: 'Prescription saved.',
      })
    } catch (error) {
      const errors = {}

      for (const { name } of fields) {
        const message = error.fields?.[name]?.[0]
        if (message) errors[name] = message
      }

      if (Object.keys(errors).length > 0) {
        showFieldErrors(form, errors)
      } else {
        if (!error.status || error.status >= 500 || error.status === 409) {
          setPrescriptionRefreshKey(previous => previous + 1)
        }
        setFeedback({ error: true, message: messageFor(error, true) })
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  const notice = lookupError ? { error: true, message: lookupError } : feedback

  return (
    <>
      {notice && (
        <Toast.Provider duration={notice.error ? 7000 : 4500}>
          <Toast.Root key={notice.message + prescriptionRefreshKey} className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl ' +
            (notice.error ? 'border-red-600 text-red-950' : 'border-teal-500 text-teal-950')}>
            {notice.error ? <CircleAlert aria-hidden="true" size={20} /> : <CircleCheck aria-hidden="true" size={20} />}
            <Toast.Description className="flex-1">{notice.message}</Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
      )}
      <SavedPrescriptions
        consultationId={consultationId}
        refreshKey={prescriptionRefreshKey}
      />

      <section
        aria-labelledby="prescription-title"
        className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <h2
          id="prescription-title"
          className="flex items-center gap-2.5 text-xl font-bold"
        >
          <Pill aria-hidden="true" className="size-5 shrink-0 text-[#075FBD]" />
          Add Prescription
        </h2>

        {lookupError || medicines?.length === 0 ? (
          <div className="mt-4">
            <p role={lookupError ? 'alert' : 'status'} className="text-sm text-slate-700">
              {lookupError || 'No medicines are available to prescribe.'}
            </p>
            <button
              type="button"
              className="mt-3 text-sm font-semibold text-[#075FBD] underline"
              onClick={() => {
                setLookupError('')
                setMedicines(null)
                setAttempt((previous) => previous + 1)
              }}
            >
              Reload medicines
            </button>
          </div>
        ) : medicines === null ? (
          <>
            <p role="status" className="sr-only">Loading the prescription form…</p>
            <div aria-hidden="true" className="mt-4 space-y-4 motion-safe:animate-pulse">
              {fields.map(({ name }) => (
                <div key={name} className="h-11 rounded-lg bg-slate-100" />
              ))}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4">
            <fieldset disabled={saving} className="space-y-5 disabled:opacity-70">
              {fields.map(({ name, label, type, maxLength }) => {
                const error = fieldErrors[name]
                const inputProps = {
                  id: name,
                  name,
                  required: name !== 'instructions',
                  'aria-invalid': Boolean(error),
                  'aria-describedby': error ? `${name}-error` : undefined,
                  onChange: () =>
                    setFieldErrors((previous) => ({ ...previous, [name]: '' })),
                  className: `${inputStyle} ${
                    error ? 'border-red-500' : 'border-slate-300'
                  }`,
                }

                return (
                  <div key={name}>
                    <label htmlFor={name} className="block text-sm font-medium">
                      {label}
                    </label>

                    {name === 'medicine_id' ? (
                      <select {...inputProps} defaultValue="">
                        <option value="" disabled>Choose a medicine</option>
                        {medicines.map((medicine) => (
                          <option key={medicine.medicine_id} value={medicine.medicine_id}>
                            {medicine.medicine_name} — {medicine.strength} ({medicine.medicine_code})
                          </option>
                        ))}
                      </select>
                    ) : name === 'instructions' ? (
                      <textarea {...inputProps} rows={3} maxLength={maxLength} />
                    ) : (
                      <input
                        {...inputProps}
                        type={type || 'text'}
                        maxLength={maxLength}
                        min={type === 'number' ? 1 : undefined}
                        max={type === 'number' ? maxQuantity : undefined}
                        step={type === 'number' ? 1 : undefined}
                      />
                    )}

                    {error && (
                      <p id={`${name}-error`} className="mt-1.5 text-sm text-red-800">
                        {error}
                      </p>
                    )}
                  </div>
                )
              })}

              <button type="submit" className={buttonStyle}>
                {saving ? 'Saving…' : 'Save prescription'}
              </button>
            </fieldset>

            {feedback?.error && (
              <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-950">{feedback.message}</p>
            )}
          </form>
        )}
      </section>
    </>
  )
}
