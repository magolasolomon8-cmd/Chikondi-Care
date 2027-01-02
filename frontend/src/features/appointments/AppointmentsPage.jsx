import { useEffect, useState } from 'react'
import { Toast } from 'radix-ui'
import { getAppointments } from '../../api/appointmentApi.js'
import { PageSizeSelect } from '../../components/PageSizeSelect.jsx'

function loadError(error) {
  if ([401, 419].includes(error.status)) return 'Your session has ended. Sign in again.'
  if (error.status === 403) return 'You do not have permission to view appointments.'
  if (error.status === 429) return 'Please wait a minute before trying again.'
  if (error instanceof TypeError) return 'Check your connection and try again.'
  return 'Could not load appointments. Try again.'
}

const statuses = [
  ['BOOKED', 'Booked'],
  ['CHECKED_IN', 'Checked in'],
  ['COMPLETED', 'Completed'],
  ['CANCELLED', 'Cancelled'],
]

const appointmentColumns = ['Time', 'Patient', 'Patient number', 'Doctor', 'Status']

const controlStyle =
  'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD]'

const buttonStyle =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-[#F4F7FB] focus-visible:outline-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

function clinicDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${date.year}-${date.month}-${date.day}`
}

export default function AppointmentsPage({ onViewConfirmation, refreshKey = 0 }) {
  const [date, setDate] = useState(clinicDate)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [perPage, setPerPage] = useState(20)
  const [doctorId, setDoctorId] = useState('')
  const [term, setTerm] = useState('')
  const [search, setSearch] = useState('')
  const [doctors, setDoctors] = useState([])

  // Search shortly after typing stops, not on every key press.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(term.trim())
      setPage(1)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [term])

  const columns = onViewConfirmation
    ? [...appointmentColumns, 'Action']
    : appointmentColumns

  const requestKey = JSON.stringify([date, status, page, perPage, doctorId, search, attempt, refreshKey])
  const current = result?.key === requestKey ? result : null
  const loading = Boolean(date) && current === null

  useEffect(() => {
    if (!date) return

    const controller = new AbortController()

    async function loadAppointments() {
      try {
        const data = await getAppointments(
          { date, status, page, per_page: perPage, doctor_id: doctorId, search },
          controller.signal,
        )
        if (!Array.isArray(data?.data) || data.page !== page ||
            typeof data.has_more !== 'boolean' ||
            data.data.some(row => !row?.appointment_id || typeof row.start_time !== 'string')) {
          throw new Error('Invalid appointment list')
        }

        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data })
          setDoctors(data.doctors ?? [])
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: loadError(error),
          })
        }
      }
    }

    loadAppointments()
    return () => controller.abort()
  }, [date, status, page, perPage, doctorId, search, requestKey])

  const appointments = current?.data?.data ?? []

  return (
    <section aria-labelledby="appointments-title">
      {current?.error && (
        <Toast.Provider duration={6000}>
          <Toast.Root key={requestKey} className="flex items-center gap-3 rounded-2xl border-l-4 border-red-600 bg-white p-4 text-sm text-red-950 shadow-xl">
            <Toast.Description className="flex-1">{current.error}</Toast.Description>
            <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
          </Toast.Root>
          <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
        </Toast.Provider>
      )}
      <h1 id="appointments-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        Appointments
      </h1>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm font-medium">
          Appointment date
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value)
              setPage(1)
            }}
            className={controlStyle}
          />
        </label>

        <label className="text-sm font-medium">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
            className={controlStyle}
          >
            <option value="">All statuses</option>
            {statuses.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        <label className="text-sm font-medium">
          Doctor
          <select
            value={doctorId}
            onChange={(event) => {
              setDoctorId(event.target.value)
              setPage(1)
            }}
            className={controlStyle}
          >
            <option value="">All doctors</option>
            {doctors.map((doctor) => (
              <option key={doctor.doctor_id} value={doctor.doctor_id}>{doctor.full_name}</option>
            ))}
          </select>
        </label>

        <label className="text-sm font-medium">
          Patient name or number
          <input
            type="search"
            maxLength={80}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            className={controlStyle}
          />
        </label>
      </div>

      {!date ? (
        <p role="status" className="mt-6 text-sm text-slate-600">
          Select an appointment date to load bookings.
        </p>
      ) : current?.error ? (
        <div className="mt-6 rounded-xl border-l-4 border-red-600 bg-red-50 p-4">
          <p className="text-sm text-red-950">{current.error}</p>
          <button
            type="button"
            onClick={() => setAttempt((previous) => previous + 1)}
            className={`mt-3 ${buttonStyle}`}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {loading && <p role="status" className="sr-only">Loading appointments…</p>}

          <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F4F7FB]">
                <tr>
                  {columns.map((column) => (
                    <th key={column} scope="col" className="px-5 py-3 font-semibold">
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
                        <td key={column} className="px-5 py-4">
                          <div className="h-4 w-20 rounded bg-slate-200" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : appointments.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="px-5 py-8 text-center text-slate-600">
                      {page > 1
                        ? 'There are no appointments on this page. Go to the previous page.'
                        : status || doctorId || search
                          ? 'No appointments match these filters on the selected date.'
                          : 'No appointments are scheduled for this date. Choose a different date.'}
                    </td>
                  </tr>
                ) : (
                  appointments.map((appointment) => (
                    <tr key={appointment.appointment_id}>
                      <td className="px-5 py-4 tabular-nums">
                        {appointment.start_time.slice(0, 5)}
                      </td>
                      <th scope="row" className="px-5 py-4 font-medium">
                        {appointment.patient_name}
                      </th>
                      <td className="px-5 py-4 text-slate-600">
                        {appointment.patient_number}
                      </td>
                      <td className="px-5 py-4">{appointment.doctor_name}</td>
                      <td className="px-5 py-4">
                        {statuses.find(([value]) => value === appointment.status)?.[1]
                          ?? appointment.status}
                      </td>

                      {onViewConfirmation && (
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => onViewConfirmation(appointment.appointment_id)}
                            aria-label={`View confirmation for appointment ${appointment.appointment_id}`}
                            className="whitespace-nowrap rounded px-1 py-1 text-sm font-semibold text-[#075FBD] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]"
                          >
                            View confirmation
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex justify-end">
            <PageSizeSelect value={perPage} disabled={loading} onChange={(size) => {
              setPerPage(size)
              setPage(1)
            }} />
          </div>

          {(page > 1 || current?.data?.has_more) && (
            <div className="mt-4 flex items-center justify-end gap-3 text-sm">
              <button
                type="button"
                disabled={loading || page === 1}
                onClick={() => setPage((previous) => previous - 1)}
                className={buttonStyle}
              >
                Previous
              </button>

              <span>Page {page}</span>

              <button
                type="button"
                disabled={loading || !current?.data?.has_more || page >= 10000}
                onClick={() => setPage((previous) => previous + 1)}
                className={buttonStyle}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}