import { useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { getBillingQueue } from '../../api/pharmacyApi.js'

const button = 'rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60'

export const BillingQueue = ({ onPrepare, onReview, disabled }) => {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  // Load the list, then check again every 30 seconds for new patients.
  useEffect(() => {
    const controller = new AbortController()

    const load = async () => {
      try {
        const body = await getBillingQueue(controller.signal)
        setRows(body.data)
        setError('')
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message)
      }
    }

    load()
    const timer = window.setInterval(load, 30000)

    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [attempt])

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-[#F4F7FB] p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <Users aria-hidden="true" className="size-5 text-[#075FBD]" />
          Waiting for invoice{rows ? ` (${rows.length})` : ''}
        </h3>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD]">
          <RefreshCw aria-hidden="true" className="size-4" /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      {!rows && !error && <p role="status" className="mt-3 text-sm text-slate-600">Loading…</p>}
      {rows?.length === 0 && <p className="mt-3 text-sm text-slate-600">No patients are waiting.</p>}

      <ul className="mt-3 space-y-2">
        {rows?.map((row) => (
          <li key={row.consultation_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-3">
            <div>
              <p className="font-semibold">{row.patient_name}</p>
              <p className="text-xs text-slate-600">
                {row.patient_number} · {row.doctor_name} · {row.appointment_date}
              </p>
              <p className="text-xs text-slate-600">
                {Number(row.medicine_count) === 0 ? 'Consultation fee only' : `${row.medicine_count} medicine(s)`}
              </p>
            </div>
            {row.invoice_id ? (
              <button type="button" disabled={disabled} onClick={() => onReview(String(row.invoice_id))} className={`${button} bg-amber-100 text-amber-950`}>
                Review and issue
              </button>
            ) : (
              <button type="button" disabled={disabled} onClick={() => onPrepare(String(row.consultation_id))} className={`${button} bg-[#075FBD] text-white`}>
                Prepare invoice
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}