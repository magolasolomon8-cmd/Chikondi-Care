import { useEffect, useRef, useState } from 'react'
import { AlertDialog, Toast } from 'radix-ui'
import { getCheckInList, checkInAppointment } from '../../api/appointmentApi.js'

function errorMessage(error, saving = false) {
  const messages = {
    401: 'Please sign in again.',
    419: 'Refresh the page and sign in again.',
    403: 'You do not have permission to check patients in.',
    404: 'The appointment could not be found.',
    409: 'Only appointments booked for today can be checked in. Check the latest status.',
    429: 'Please wait a minute before trying again.',
  }
  return messages[error.status] || (saving
    ? 'We could not confirm check-in. Check the updated list before trying again.'
    : 'Could not load appointments. Check your connection and refresh the list.')
}

const buttonStyle =
  'rounded-lg bg-[#075FBD] px-3 py-2 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

const statusLabels = {
  BOOKED: 'Booked',
  CHECKED_IN: 'Checked in',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

function clinicDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const { year, month, day } = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  )

  return `${year}-${month}-${day}`
}

export default function CheckInPage() {
  const lock = useRef(false)
  const [selected, setSelected] = useState(null)
  const [date, setDate] = useState(clinicDate)
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [checkingInId, setCheckingInId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const requestKey = `${date}:${page}:${revision}`
  const current = result?.key === requestKey ? result : null
  const appointments = current?.data ?? []
  const loading = Boolean(date) && current === null
  const busy = checkingInId !== null

  useEffect(() => {
    if (!date) return

    const controller = new AbortController()


    async function loadAppointments() {
      try {
        const body = await getCheckInList({ date, page }, controller.signal)
        if (!Array.isArray(body?.data) || body.page !== page || typeof body.has_more !== 'boolean' ||
            body.data.some(row => !row?.appointment_id || typeof row.start_time !== 'string')) {
          throw new Error('The server returned an unexpected appointment list.')
        }

        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data: body.data, hasMore: body.has_more })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: errorMessage(error),
          })
        }
      }
    }

    loadAppointments()
    return () => controller.abort()
  }, [date, page, requestKey])

  async function checkIn() {
    if (lock.current || busy || !selected) return
    const id = selected.appointment_id
    if (date !== clinicDate() || selected.status !== 'BOOKED' || !appointments.includes(selected)) {
      setSelected(null)
      setFeedback({ error: true, message: 'Choose an appointment booked for today.' })
      return
    }

    lock.current = true
    setFeedback(null)
    setCheckingInId(id)
    try {
      const { data } = await checkInAppointment(id)
      if (String(data?.appointment_id) !== String(id) || data.status !== 'CHECKED_IN') {
        throw new Error('Unconfirmed check-in')
      }
      setFeedback({ message: 'Patient checked in.' })
    } catch (error) {
      setFeedback({ error: true, message: errorMessage(error, true) })
    } finally {
      setSelected(null)
      setRevision(previous => previous + 1)
      setCheckingInId(null)
      lock.current = false
    }
  }

  const notice = feedback || (current?.error ? { error: true, message: current.error } : null)

  return (
    <section aria-labelledby="check-in-title">
      <h1 id="check-in-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        Patient Check-in
      </h1>

      <label className="mt-5 block max-w-xs text-sm font-medium">
        Appointment date
        <input
          type="date"
          value={date}
          disabled={busy}
          onChange={(event) => {
            setDate(event.target.value)
            setPage(1)
            setFeedback(null)
          }}
          className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"
        />
      </label>

      {notice && (
        <Toast.Provider duration={notice.error ? 7000 : 4500}>
          <Toast.Root key={notice.message} className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm shadow-xl ' +
            (notice.error ? 'border-red-600 text-red-950' : 'border-teal-500 text-teal-950')}>
            <Toast.Description className="flex-1">{notice.message}</Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
      )}

      <AlertDialog.Root open={Boolean(selected)} onOpenChange={open => {
        if (!open && !lock.current) setSelected(null)
      }}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[130] bg-slate-950/40" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[131] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 text-[#17263B] shadow-xl">
            <AlertDialog.Title className="text-lg font-semibold">Check in this patient?</AlertDialog.Title>
            <AlertDialog.Description className="mt-3 text-sm leading-6 text-slate-700">
              Confirm that {selected?.patient_name} ({selected?.patient_number}) has arrived for
              the {selected?.start_time.slice(0, 5)} appointment with doctor {selected?.doctor_number}.
            </AlertDialog.Description>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <AlertDialog.Cancel disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</AlertDialog.Cancel>
              <button type="button" disabled={busy} onClick={checkIn} className={buttonStyle}>
                {busy ? 'Checking in…' : 'Confirm check-in'}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      {date && date !== clinicDate() && (
        <p className="mt-3 text-sm text-slate-600">You can only check in patients booked for today, Malawi time.</p>
      )}

      {!date ? (
        <p className="mt-5 text-sm text-slate-600">Choose a date to view appointments.</p>
      ) : current?.error ? (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
          <p role="alert" className="text-sm text-red-950">{current.error}</p>
          <button
            type="button"
            onClick={() => { setFeedback(null); setRevision(previous => previous + 1) }}
            className={`mt-3 ${buttonStyle}`}
          >
            Refresh list
          </button>
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {loading && <p role="status" className="sr-only">Loading appointments…</p>}

          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F4F7FB]">
              <tr>
                {['Time', 'Patient', 'Doctor', 'Status', 'Action'].map((label) => (
                  <th key={label} scope="col" className="px-4 py-3 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3].map((row) => (
                  <tr key={row} aria-hidden="true" className="motion-safe:animate-pulse">
                    {[1, 2, 3, 4, 5].map((column) => (
                      <td key={column} className="px-4 py-4">
                        <div className="h-4 w-16 rounded bg-slate-200" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-600">
                    {page > 1
                      ? 'No appointments on this page. Go back to the previous page.'
                      : 'No appointments are scheduled for this date. Choose another date.'}
                  </td>
                </tr>
              ) : (
                appointments.map((appointment) => (
                  <tr key={appointment.appointment_id}>
                    <td className="px-4 py-4">{appointment.start_time.slice(0, 5)}</td>
                    <th scope="row" className="px-4 py-4 font-medium">
                      {appointment.patient_name}
                      <span className="block text-xs text-slate-600">
                        {appointment.patient_number}
                      </span>
                    </th>
                    <td className="px-4 py-4">{appointment.doctor_number}</td>
                    <td className="px-4 py-4">
                      {statusLabels[appointment.status] ?? appointment.status}
                    </td>
                    <td className="px-4 py-4">
                      {date === clinicDate() && appointment.status === 'BOOKED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => { setFeedback(null); setSelected(appointment) }}
                          className={buttonStyle}
                        >
                          {checkingInId === appointment.appointment_id
                            ? 'Checking in…'
                            : 'Check in'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {(page > 1 || current?.hasMore) && (
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 p-3 text-sm">
              <button
                type="button"
                disabled={busy || loading || page === 1}
                onClick={() => setPage((previous) => previous - 1)}
                className={buttonStyle}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                type="button"
                disabled={busy || loading || !current?.hasMore || page >= 10000}
                onClick={() => setPage((previous) => previous + 1)}
                className={buttonStyle}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
