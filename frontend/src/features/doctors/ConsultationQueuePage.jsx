import { useEffect, useState } from 'react'
import { Toast } from 'radix-ui'
import { getConsultationQueue } from '../../api/consultationApi.js'
import StartConsultationPage from './StartConsultationPage.jsx'

const columns = ['Appointment time', 'Patient', 'Checked in at', 'Status', 'Action']

function queueError(error) {
  if ([401, 419].includes(error.status)) return 'Please sign in again to view the queue.'
  if (error.status === 403) return 'You do not have permission to view this queue.'
  if (error.status === 429) return 'Please wait a minute before refreshing the queue.'
  return 'Could not load the queue. Check your connection and click Refresh queue.'
}

export default function ConsultationQueuePage() {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [selectedAppointment, setSelectedAppointment] = useState(null)

  const requestKey = revision
  const current = result?.key === requestKey ? result : null
  const loading = current === null
  const appointments = current?.appointments ?? []

  useEffect(() => {
    if (selectedAppointment) return

    const controller = new AbortController()


    async function loadQueue() {
      try {
        const body = await getConsultationQueue(controller.signal)
        if (controller.signal.aborted) return
        if (!Array.isArray(body?.data) || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) ||
            body.data.some(row => !row?.appointment_id || typeof row.start_time !== 'string')) {
          throw new Error('Invalid queue')
        }
        setResult({ key: requestKey, date: body.date, appointments: body.data })
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: queueError(error),
          })
        }
      }
    }

    loadQueue()
    return () => controller.abort()
  }, [requestKey, selectedAppointment])

  function returnToQueue() {
    setSelectedAppointment(null)
    setRevision((previous) => previous + 1)
  }

  if (selectedAppointment) {
    return (
      <StartConsultationPage
        appointment={selectedAppointment}
        onBack={returnToQueue}
      />
    )
  }

  return (
    <section aria-labelledby="consultation-queue-title">
      <h1 id="consultation-queue-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        Consultation Queue
      </h1>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <p className="mr-auto text-sm text-slate-600" role="status">
          {current?.date && (
            <>
              <time dateTime={current.date}>{current.date.split('-').reverse().join('/')}</time>
              {' · Malawi time · '}
              <strong className="text-[#17263B]">{appointments.length} waiting</strong>
            </>
          )}
        </p>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRevision((previous) => previous + 1)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#075FBD] hover:bg-[#F4F7FB] focus-visible:outline-2 focus-visible:outline-[#075FBD] disabled:opacity-50"
        >
          Refresh queue
        </button>
      </div>

      {current?.error ? (
        <>
          <Toast.Provider duration={6000}>
            <Toast.Root key={revision} className="flex items-center gap-3 rounded-2xl border-l-4 border-red-600 bg-white p-4 text-sm text-red-950 shadow-xl">
              <Toast.Description className="flex-1">{current.error}</Toast.Description>
              <Toast.Close aria-label="Dismiss notification" className="px-2 text-xl">×</Toast.Close>
            </Toast.Root>
            <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
          </Toast.Provider>
          <p className="mt-5 text-sm text-red-900">{current.error}</p>
        </>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {loading && <p role="status" className="sr-only">Loading the consultation queue…</p>}

          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F4F7FB]">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3].map((row) => (
                  <tr key={row} aria-hidden="true" className="motion-safe:animate-pulse">
                    {columns.map((column) => (
                      <td key={column} className="px-4 py-4">
                        <div className="h-4 w-20 rounded bg-slate-200" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-600">
                    No patients are waiting today.
                    Refresh the queue after an attendant checks a patient in.
                  </td>
                </tr>
              ) : (
                appointments.map((appointment) => (
                  <tr key={appointment.appointment_id}>
                    <td className="px-4 py-4 tabular-nums">
                      {appointment.start_time.slice(0, 5)}
                    </td>
                    <th scope="row" className="px-4 py-4 font-medium">
                      {appointment.full_name}
                      <span className="block text-xs text-slate-600">
                        {appointment.patient_number}
                      </span>
                    </th>
                    <td className="px-4 py-4 tabular-nums">
                      {appointment.checked_in_at?.slice(11, 16) || '—'}
                    </td>
                    <td className="px-4 py-4">
                      <span className="whitespace-nowrap rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
                        {appointment.status === 'CHECKED_IN' ? 'Checked in' : appointment.status}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {appointment.status === 'CHECKED_IN' && (
                        <button
                          type="button"
                          onClick={() => setSelectedAppointment(appointment)}
                          aria-label={`Start consultation for appointment ${appointment.appointment_id}`}
                          className="whitespace-nowrap rounded px-1 py-1 font-semibold text-[#075FBD] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]"
                        >
                          Start consultation
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
