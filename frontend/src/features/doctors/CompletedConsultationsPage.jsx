import { useEffect, useState } from 'react'
import PrescriptionForm from './PrescriptionForm.jsx'

const buttonStyle =
  'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

export default function CompletedConsultationsPage() {
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Africa/Blantyre',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date()),
  )
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [selected, setSelected] = useState(null)

  const requestKey = `${date}:${revision}`
  const current = result?.key === requestKey ? result : null
  const loading = Boolean(date) && current === null

  useEffect(() => {
    if (!date) return

    const controller = new AbortController()
    const query = new URLSearchParams({ date })

    async function loadConsultations() {
      try {
        const response = await fetch(`/staff/consultations/completed?${query}`, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal,
        })

        if (response.status === 401) {
          throw new Error('Your session expired. Sign in again to continue.')
        }

        if (response.status === 403) {
          throw new Error('You need consultation permission to view completed visits.')
        }

        if (!response.ok) {
          throw new Error('Could not load completed consultations. Try refreshing the list.')
        }

        const { data } = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('The server returned an unexpected consultation list.')
        }

        if (!controller.signal.aborted) {
          setResult({ key: requestKey, rows: data })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: error instanceof TypeError
              ? 'Could not reach ChikondiCare. Check your connection and try again.'
              : error.message,
          })
        }
      }
    }

    loadConsultations()
    return () => controller.abort()
  }, [date, requestKey])

  if (selected) {
    return (
      <section aria-labelledby="reopen-consultation-title">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className={buttonStyle}
        >
          Back to Completed Consultations
        </button>

        <h1 id="reopen-consultation-title" className="mt-5 text-2xl font-bold">
          Consultation #{selected.consultation_id}
        </h1>

        <p className="mt-2 text-sm text-slate-600">
          {selected.full_name} · {selected.patient_number} · Appointment #{selected.appointment_id}
        </p>

        <PrescriptionForm
          key={selected.consultation_id}
          consultationId={selected.consultation_id}
        />
      </section>
    )
  }

  return (
    <section aria-labelledby="completed-consultations-title">
      <h1 id="completed-consultations-title" className="text-2xl font-bold sm:text-3xl">
        Completed Consultations
      </h1>

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">
          Appointment date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="mt-2 block rounded-lg border border-slate-300 bg-white px-3 py-2"
          />
        </label>

        <button
          type="button"
          onClick={() => setRevision((previous) => previous + 1)}
          disabled={!date || loading}
          className={buttonStyle}
        >
          Refresh list
        </button>
      </div>

      {!date ? (
        <p className="mt-5 text-sm text-slate-600">Choose an appointment date.</p>
      ) : loading ? (
        <div className="mt-5 space-y-3">
          <p role="status" className="sr-only">Loading completed consultations…</p>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              aria-hidden="true"
              className="h-16 rounded-lg bg-slate-200 motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : current.error ? (
        <p role="alert" className="mt-5 rounded-lg border-l-4 border-red-600 bg-red-50 p-4 text-sm text-red-950">
          {current.error}
        </p>
      ) : current.rows.length === 0 ? (
        <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          You have no completed consultations for this appointment date. Choose another date.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {current.rows.map((row) => (
            <li
              key={row.consultation_id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"
            >
              <div>
                <p className="text-sm font-semibold">{row.full_name}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {row.start_time.slice(0, 5)} · Appointment #{row.appointment_id}
                  {' · '}Consultation #{row.consultation_id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelected(row)}
                aria-label={`Open consultation ${row.consultation_id}`}
                className={buttonStyle}
              >
                Open consultation
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}