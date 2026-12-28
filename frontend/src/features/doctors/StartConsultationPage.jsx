import { useEffect, useRef, useState } from 'react'
import { Toast } from 'radix-ui'
import { getConsultationTypes, saveConsultation } from '../../api/consultationApi.js'
import PrescriptionForm from './PrescriptionForm.jsx'

function errorMessage(error, saving = false) {
  const messages = {
    401: 'Please sign in again.',
    419: 'Your session expired. Sign in again.',
    403: 'You do not have permission to record this consultation.',
    404: 'Appointment not found. Check the consultation queue.',
    409: 'The appointment has changed. Check the queue and completed consultations.',
    422: 'Check the details and try again.',
    429: 'Please wait a minute before trying again.',
  }
  return messages[error.status] || (saving
    ? 'We could not confirm the save. Check completed consultations before trying again.'
    : 'Could not load consultation types. Check your connection and try again.')
}

const inputStyle =
  'mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD]'

const fields = [
  { name: 'consultation_type_id', label: 'Consultation type' },
  { name: 'diagnosis', label: 'Diagnosis', maxLength: 2000, rows: 3 },
  { name: 'consultation_notes', label: 'Consultation notes', maxLength: 10000, rows: 5 },
]

export default function StartConsultationPage({ appointment, onBack }) {
  const lock = useRef(false)
  const [options, setOptions] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [fieldErrors, setFieldErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [consultationId, setConsultationId] = useState(null)

  const saved = consultationId !== null

  useEffect(() => {
    const controller = new AbortController()

    async function loadOptions() {
      try {
        const { data } = await getConsultationTypes(controller.signal)
        if (!Array.isArray(data)) {
          throw new Error('The server returned an unexpected list of consultation types.')
        }

        if (!controller.signal.aborted) setOptions(data)
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookupError(errorMessage(error))
        }
      }
    }

    loadOptions()
    return () => controller.abort()
  }, [attempt])

  function showFieldErrors(form, errors) {
    setFieldErrors(errors)
    const firstField = fields.find(({ name }) => errors[name])

    if (firstField) {
      requestAnimationFrame(() => {
        form.elements.namedItem(firstField.name)?.focus()
      })
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (lock.current || saving || saved || !options?.length) return

    const form = event.currentTarget
    const formData = new FormData(form)
    const values = {
      consultation_type_id: Number(formData.get('consultation_type_id')),
      diagnosis: String(formData.get('diagnosis') ?? '').trim(),
      consultation_notes: String(formData.get('consultation_notes') ?? '').trim(),
    }

    setSaveError('')
    setFieldErrors({})

    const errors = {}
    const hasValidType = options.some(
      (type) => Number(type.consultation_type_id) === values.consultation_type_id,
    )

    if (!hasValidType) errors.consultation_type_id = 'Choose a consultation type.'
    if (!values.diagnosis) errors.diagnosis = 'Enter a diagnosis.'
    if (!values.consultation_notes) errors.consultation_notes = 'Enter consultation notes.'

    if (Object.keys(errors).length > 0) {
      showFieldErrors(form, errors)
      return
    }

    lock.current = true
    setSaving(true)

    try {
      const { data } = await saveConsultation(appointment.appointment_id, values)
      const id = Number(data?.consultation_id)
      if (!Number.isSafeInteger(id) || id < 1 ||
          String(data.appointment_id) !== String(appointment.appointment_id) ||
          data.appointment_status !== 'COMPLETED') {
        throw new Error('Unconfirmed consultation')
      }

      setConsultationId(id)
    } catch (error) {
      const errors = {}

      for (const { name } of fields) {
        const message = error.fields?.[name]?.[0]
        if (message) errors[name] = message
      }

      if (Object.keys(errors).length > 0) {
        showFieldErrors(form, errors)
      } else {
        setSaveError(errorMessage(error, true))
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="start-consultation-title">
      {(saved || lookupError || saveError) && (
        <Toast.Provider duration={saved ? 4500 : 7000}>
          <Toast.Root key={saved ? 'saved' : lookupError || saveError} className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl ' +
            (saved ? 'border-teal-500 text-teal-950' : 'border-red-600 text-red-950')}>
            <Toast.Description className="flex-1">
              {saved ? 'Consultation saved.' : lookupError || saveError}
            </Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
      )}
      <button
        type="button"
        onClick={onBack}
        disabled={saving}
        className="mb-4 text-sm font-semibold text-[#075FBD] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 disabled:opacity-60"
      >
        Back to Consultation Queue
      </button>

      <h1 id="start-consultation-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        {saved ? 'Consultation Recorded' : 'Start Consultation'}
      </h1>

      <p className="mt-2 text-sm text-slate-600">
        {appointment.full_name} · {appointment.patient_number} · Appointment #{appointment.appointment_id}
      </p>

      <div className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        {saved ? (
          <p
            role="status"
            className="rounded-lg border-l-4 border-teal-600 bg-teal-50 p-4 text-sm text-teal-950"
          >
            Consultation #{consultationId} saved. You can add a prescription below or
            return to the queue.
          </p>
        ) : lookupError || options?.length === 0 ? (
          <>
            <p role={lookupError ? 'alert' : 'status'} className="text-sm">
              {lookupError || 'No consultation types are available. Ask the administrator to check the fees.'}
            </p>

            <button
              type="button"
              onClick={() => {
                setLookupError('')
                setOptions(null)
                setAttempt((previous) => previous + 1)
              }}
              className="mt-3 text-sm font-semibold text-[#075FBD] underline"
            >
              Reload consultation types
            </button>
          </>
        ) : options === null ? (
          <>
            <p role="status" className="sr-only">Loading the consultation form…</p>
            <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
              <div className="h-11 rounded-lg bg-slate-100" />
              <div className="h-20 rounded-lg bg-slate-100" />
              <div className="h-28 rounded-lg bg-slate-100" />
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <fieldset disabled={saving} className="space-y-5 disabled:opacity-70">
              {fields.map(({ name, label, rows, maxLength }) => {
                const error = fieldErrors[name]
                const inputProps = {
                  id: name,
                  name,
                  required: true,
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

                    {name === 'consultation_type_id' ? (
                      <select {...inputProps} defaultValue="">
                        <option value="" disabled>Choose a consultation type</option>
                        {options.map((type) => (
                          <option key={type.consultation_type_id} value={type.consultation_type_id}>
                            {type.type_name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <textarea {...inputProps} rows={rows} maxLength={maxLength} />
                    )}

                    {error && (
                      <p id={`${name}-error`} className="mt-1.5 text-sm text-red-800">
                        {error}
                      </p>
                    )}
                  </div>
                )
              })}

              <p className="text-sm text-slate-600">Saving completes this appointment. You can add a prescription afterwards.</p>
              <button
                type="submit"
                className="rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]"
              >
                {saving ? 'Saving…' : 'Save consultation'}
              </button>
            </fieldset>

            {saveError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950"
              >
                {saveError}
              </p>
            )}
          </form>
        )}
      </div>

      {saved && <PrescriptionForm consultationId={consultationId} />}
    </section>
  )
}
