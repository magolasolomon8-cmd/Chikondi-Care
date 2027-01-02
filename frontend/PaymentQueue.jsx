import { useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { getPaymentQueue } from '../../api/accountantApi.js'

const amount = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2 })

export const PaymentQueue = ({ onCollect, disabled }) => {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  // Load the list, then check again every 30 seconds for new patients.
  useEffect(() => {
    const controller = new AbortController()

    const load = async () => {
      try {
        const body = await getPaymentQueue(controller.signal)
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
          Waiting to pay{rows ? ` (${rows.length})` : ''}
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
              <p className="text-xs text-slate-600">{row.patient_number} · {row.invoice_number}</p>
            </div>
            <div className="flex items-center gap-4">
              <p className="font-bold tabular-nums">MWK {amount.format(Number(row.total))}</p>
              <button type="button" disabled={disabled} onClick={() => onCollect(String(row.invoice_id))} className="rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                Collect payment
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}