import { useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { getDispensingQueue } from '../../api/pharmacyApi.js'

export const DispensingQueue = ({ onSelect, disabled }) => {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  // Load the list, then check again every 30 seconds for new patients.
  useEffect(() => {
    const controller = new AbortController()

    const load = async () => {
      try {
        const body = await getDispensingQueue(controller.signal)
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
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users aria-hidden="true" className="size-5 text-[#075FBD]" />
          Paid, waiting for medicine{rows ? ` (${rows.length})` : ''}
        </h2>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD]">
          <RefreshCw aria-hidden="true" className="size-4" /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      {!rows && !error && <p role="status" className="mt-3 text-sm text-slate-600">Loading…</p>}
      {rows?.length === 0 && <p className="mt-3 text-sm text-slate-600">No patients are waiting.</p>}

      <ul className="mt-3 space-y-2">
        {rows?.map((row) => (
          <li key={row.invoice_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F4F7FB] p-3">
            <div>
              <p className="font-semibold">{row.patient_name}</p>
              <p className="text-xs text-slate-600">
                {row.patient_number} · {row.invoice_number} · {row.medicine_count} medicine(s)
              </p>
            </div>
            <button type="button" disabled={disabled} onClick={() => onSelect(String(row.invoice_id))} className="rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              Give medicine
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}