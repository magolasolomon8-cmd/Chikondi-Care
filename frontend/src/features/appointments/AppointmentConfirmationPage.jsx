import { useEffect, useRef, useState } from 'react'
import { Dialog, Toast } from 'radix-ui'
import { getAppointmentConfirmation, cancelAppointment as sendCancellation } from '../../api/appointmentApi.js'

function errorText(error, saving = false) {
  const messages = {
    401: 'Your session ended. Please sign in again.',
    419: 'Refresh the page and sign in again.',
    403: 'You do not have permission to do this.',
    404: 'This appointment could not be found.',
    409: 'The appointment has changed. Reload it to see its current status.',
    429: 'Please wait a minute before trying again.',
  }
  return messages[error.status] || (saving
    ? 'We could not confirm the cancellation. Reload the appointment to check its status.'
    : 'Could not load the appointment. Check your connection and try again.')
}

const statusLabels = {
  BOOKED: 'Booked',
  CHECKED_IN: 'Checked in',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

const secondaryButton =
  'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-[#F4F7FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

export default function AppointmentConfirmationPage({ appointmentId, onBack }) {
  const lock = useRef(false)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [showCancelForm, setShowCancelForm] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [cancelError, setCancelError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelledId, setCancelledId] = useState(null)

  const requestKey = `${appointmentId}:${attempt}`
  const current = result?.key === requestKey ? result : null
  const appointment = current?.appointment
  const cancellationConfirmed = cancelledId === appointmentId

  useEffect(() => {
    const controller = new AbortController()

    async function loadConfirmation() {
      try {
        const { data } = await getAppointmentConfirmation(appointmentId, controller.signal)
        if (!data?.appointment_id || String(data.appointment_id) !== String(appointmentId) ||
            typeof data.start_time !== 'string' || !data.status) {
          throw new Error('Incomplete appointment')
        }

        if (!controller.signal.aborted) {
          setResult({ key: requestKey, appointment: data })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: errorText(error),
          })
        }
      }
    }

    loadConfirmation()
    return () => controller.abort()
  }, [appointmentId, requestKey])

  async function cancelAppointment(event) {
    event.preventDefault()
    if (lock.current || cancelError || cancelling || appointment?.status !== 'BOOKED') return

    const cancellationReason = reason.trim()
    setReasonError('')
    setCancelError('')

    if (!cancellationReason) {
      setReasonError('Enter the reason for cancelling this appointment.')
      return
    }

    lock.current = true
    setCancelling(true)

    try {
      const response = await sendCancellation(appointmentId, cancellationReason)

      if (
        String(response?.data?.appointment_id) !== String(appointmentId) ||
        response?.data?.status !== 'CANCELLED'
      ) {
        throw new Error('Cancellation could not be confirmed. Reload the appointment before trying again.')
      }

      setResult({
        key: requestKey,
        appointment: { ...appointment, status: response.data.status },
      })
      setCancelledId(appointmentId)
      setShowCancelForm(false)
      setReason('')
    } catch (error) {
      const fieldMessage = error.fields?.cancellation_reason?.[0]

      if (fieldMessage) {
        setReasonError(fieldMessage)
      } else {
        setCancelError(errorText(error, true))
      }
    } finally {
      lock.current = false
      setCancelling(false)
    }
  }

  const details = appointment
    ? [
        ['Appointment number', `#${appointment.appointment_id}`],
        ['Patient', appointment.patient_name],
        ['Patient number', appointment.patient_number],
        ['Doctor number', appointment.doctor_number],
        ['Date', appointment.appointment_date],
        ['Time', appointment.start_time.slice(0, 5)],
        ['Status', statusLabels[appointment.status] ?? appointment.status],
      ]
    : []

  return (
    <section aria-labelledby="confirmation-title">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBack}
          disabled={cancelling}
          className={secondaryButton}
        >
          Back to Appointments
        </button>

        {appointment && (
          <button
            type="button"
            onClick={() => window.print()}
            disabled={cancelling}
            className="rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50"
          >
            Print confirmation
          </button>
        )}
      </div>

      <article className="max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-8 print:max-w-none print:border-0 print:p-0">
        <p className="text-sm font-semibold text-[#075FBD]">ChikondiCare</p>
        <h1 id="confirmation-title" className="mt-2 text-2xl font-bold tracking-tight">
          Appointment Confirmation
        </h1>

        {!current ? (
          <div className="mt-6">
            <p role="status" className="sr-only">Loading appointment confirmation…</p>
            <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
              <div className="h-5 w-40 rounded bg-slate-200" />
              <div className="h-5 w-56 rounded bg-slate-100" />
              <div className="h-5 w-32 rounded bg-slate-100" />
            </div>
          </div>
        ) : current.error ? (
          <div className="mt-5 rounded-lg border-l-4 border-red-600 bg-red-50 p-4">
            <p role="alert" className="text-sm text-red-950">{current.error}</p>
            <button
              type="button"
              onClick={() => setAttempt((previous) => previous + 1)}
              className={`mt-3 ${secondaryButton}`}
            >
              Try again
            </button>
          </div>
        ) : (
          <dl className="mt-5 divide-y divide-slate-200 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="grid gap-1 py-3 sm:grid-cols-2">
                <dt className="font-medium text-slate-600">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {(cancellationConfirmed || current?.error) && (
          <Toast.Provider duration={5000}>
            <Toast.Root key={requestKey} className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl print:hidden ' +
              (current?.error ? 'border-red-600 text-red-950' : 'border-teal-500 text-teal-950')}>
              <Toast.Description className="flex-1">
                {current?.error || 'Appointment cancelled.'}
              </Toast.Description>
              <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
            </Toast.Root>
            <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2 print:hidden" />
          </Toast.Provider>
        )}

        {appointment?.status === 'BOOKED' && (
          <Dialog.Root open={showCancelForm} onOpenChange={open => {
            if (lock.current) return
            setShowCancelForm(open)
            if (!open) {
              setReason('')
              setReasonError('')
            }
          }}>
            <Dialog.Trigger className="mt-5 rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 print:hidden">
              Cancel appointment
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40 print:hidden" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-[#17263B] shadow-xl print:hidden">
                <Dialog.Title className="text-lg font-semibold">Cancel appointment #{appointmentId}?</Dialog.Title>
                <Dialog.Description className="mb-5 mt-2 text-sm text-slate-600">
                  This will cancel the booking for {appointment.appointment_date} at {appointment.start_time.slice(0, 5)}. This cannot be undone.
                </Dialog.Description>
                <form onSubmit={cancelAppointment} noValidate className="space-y-4">
                  <label htmlFor="cancellation-reason" className="block text-sm font-semibold">
                    Reason for cancellation
                  </label>
                  <textarea
                    id="cancellation-reason"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value)
                      setReasonError('')
                    }}
                    maxLength={255}
                    rows={3}
                    required
                    disabled={cancelling}
                    aria-invalid={Boolean(reasonError)}
                    aria-describedby={reasonError ? 'cancellation-reason-error' : undefined}
                    className={`block w-full rounded-lg border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD] ${
                      reasonError ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />

                  {reasonError && (
                    <p id="cancellation-reason-error" role="alert" className="text-sm text-red-800">
                      {reasonError}
                    </p>
                  )}

                  {cancelError && (
                    <div className="rounded-lg bg-red-50 p-3 text-sm text-red-950">
                      <p role="alert">{cancelError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCancelForm(false)
                          setCancelError('')
                          setAttempt((previous) => previous + 1)
                        }}
                        className="mt-2 font-semibold underline"
                      >
                        Reload appointment
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={cancelling || Boolean(cancelError)}
                      className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50"
                    >
                      {cancelling ? 'Cancelling…' : 'Confirm cancellation'}
                    </button>

                    <Dialog.Close type="button" disabled={cancelling} className={secondaryButton}>
                      {cancelError ? 'Close' : 'Keep appointment'}
                    </Dialog.Close>
                  </div>
                </form>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </article>
    </section>
  )
}
