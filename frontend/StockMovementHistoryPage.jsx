import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, History, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { Toast } from 'radix-ui'
import { getMedicines, getStockMovements } from '../../api/pharmacyApi.js'

const types = [
  { key: 'RECEIPT', label: 'Receipts', name: 'Receipt', Icon: ArrowDownLeft, color: 'bg-[#08BFB8] text-[#083639]', badge: 'bg-teal-50 text-teal-900' },
  { key: 'DISPENSE', label: 'Dispensations', name: 'Dispense', Icon: ArrowUpRight, color: 'bg-[#A89AFB] text-[#251B54]', badge: 'bg-violet-50 text-violet-900' },
  { key: 'ADJUSTMENT', label: 'Adjustments', name: 'Adjustment', Icon: SlidersHorizontal, color: 'bg-[#FFAA83] text-[#482719]', badge: 'bg-orange-50 text-orange-950' },
]
const cards = [{ key: '', label: 'Movements', Icon: History, color: 'bg-[#075FBD] text-white' }, ...types]
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#075FBD] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal focus:outline-[#075FBD]'

function verifyPage(result, medicine, type, before) {
  if (!Array.isArray(result?.data) || typeof result.has_more !== 'boolean') throw Error('Invalid history')
  let last = before
  const rows = result.data.map(row => {
    const kind = types.find(t => t.key === row.movement_type)
    const id = row.stock_movement_id
    if (!kind || typeof id !== 'string' || !/^[1-9]\d*$/.test(id) ||
        (last && BigInt(id) >= BigInt(last)) || !Number.isSafeInteger(row.quantity_change) ||
        (medicine && String(row.medicine_id) !== medicine) || (type && row.movement_type !== type)) {
      throw Error('Unexpected movement')
    }
    last = id
    return { ...row, kind }
  })
  if (result.has_more && (!rows.length || result.next_before_id !== last)) throw Error('Invalid cursor')
  return { rows, next: result.has_more ? last : null }
}

function errorText(error) {
  if ([401, 419].includes(error.status)) return 'Sign in again to view stock movements.'
  if (error.status === 403) return 'You need permission to view inventory.'
  if (error.status === 429) return 'Please wait a minute before refreshing.'
  return 'Could not load stock history. Check your connection and click Refresh.'
}

export default function StockMovementHistoryPage({ onBack }) {
  const [medicine, setMedicine] = useState('')
  const [type, setType] = useState('')
  const [pages, setPages] = useState([])
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  const before = pages.at(-1) ?? ''
  const key = [medicine, type, before, attempt].join(':')
  const current = online && result?.key === key ? result : null
  const loading = online && !current
  const rows = current?.rows

  function refresh() {
    setPages([])
    setAttempt(n => n + 1)
  }

  useEffect(() => {
    function connect() {
      setOnline(true)
      setPages([])
      setAttempt(n => n + 1)
    }
    function disconnect() {
      setOnline(false)
      setResult(null)
    }
    window.addEventListener('online', connect)
    window.addEventListener('offline', disconnect)
    return () => {
      window.removeEventListener('online', connect)
      window.removeEventListener('offline', disconnect)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const [inventory, history] = await Promise.all([
          getMedicines(signal),
          getStockMovements({ medicine_id: medicine, movement_type: type, before_id: before }, signal),
        ])
        if (signal.aborted) return
        if (!Array.isArray(inventory?.data)) throw Error('Invalid catalogue')
        setResult({ key, medicines: inventory.data, ...verifyPage(history, medicine, type, before) })
      } catch (error) {
        if (!signal.aborted) setResult({ key, error: errorText(error) })
      }
    }
    load()
    return () => controller.abort()
  }, [online, key, medicine, type, before])

  const options = result?.medicines ?? []
  return (
    <section aria-labelledby="history-title" className="min-w-0 space-y-5 text-[#17263B]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="history-title" className="text-2xl font-bold tracking-tight">Stock Movement History</h1>
          <p className="mt-1 text-sm text-slate-600">Newest records first · Counts reflect the current page</p>
        </div>
        <div className="flex gap-3">
          <button type="button" className="flex items-center gap-2 text-sm font-semibold text-[#075FBD]" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" /> Overview
          </button>
          <button type="button" className={button} onClick={refresh} disabled={loading || !online}>
            <RefreshCw size={16} aria-hidden="true" className={loading ? 'motion-safe:animate-spin' : ''} /> Refresh
          </button>
        </div>
      </header>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(({ key: code, label, Icon, color }) => (
          <div key={label} className={'rounded-2xl p-4 shadow-sm ' + color}>
            <dt className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span className="grid size-9 place-items-center rounded-full bg-white text-[#075FBD]"><Icon size={19} aria-hidden="true" /></span>
              {label}
            </dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{rows ? rows.filter(row => !code || row.movement_type === code).length : '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0 space-y-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid items-end gap-3 text-sm font-semibold md:grid-cols-[minmax(0,2fr)_minmax(12rem,1fr)_auto]">
          <label className="min-w-0">Medicine
            <select className={field} value={medicine} disabled={!options.length || !online}
              onChange={event => { setMedicine(event.target.value); setPages([]) }}>
              <option value="">All medicines</option>
              {medicine && !options.some(m => String(m.medicine_id) === medicine) && <option value={medicine}>Medicine #{medicine}</option>}
              {options.map(m => <option key={m.medicine_id} value={m.medicine_id}>{m.medicine_name} · {m.strength} · {m.medicine_code}</option>)}
            </select>
          </label>
          <label>Movement type
            <select className={field} value={type} disabled={!online}
              onChange={event => { setType(event.target.value); setPages([]) }}>
              <option value="">All movements</option>
              {types.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </label>
          <button type="button" className={button} disabled={!medicine && !type}
            onClick={() => { setMedicine(''); setType(''); setPages([]) }}>Clear filters</button>
        </div>
        {!online && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">Offline. History will reload when you reconnect.</p>}
        {loading && <p role="status" className="py-6 text-center text-sm">Loading movements…</p>}
        {current?.error && <>
          <Toast.Provider duration={6000}>
            <Toast.Root key={key} className="flex items-center gap-3 rounded-2xl border-l-4 border-red-600 bg-white p-4 text-sm text-red-950 shadow-xl">
              <Toast.Description className="flex-1">{current.error}</Toast.Description>
              <Toast.Close aria-label="Dismiss notification" className="px-2 text-xl">×</Toast.Close>
            </Toast.Root>
            <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
          </Toast.Provider>
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-950">{current.error}</p>
        </>}
        {rows && <>
          {rows.length === 0 ? <p role="status" className="rounded-xl bg-slate-50 p-6 text-center text-sm">
            {medicine || type ? 'No movements match these filters.' : 'No stock movements recorded.'}
          </p> : (
            <div role="region" aria-label="Stock movements" tabIndex={0} className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[58rem] text-left text-sm">
                <thead className="bg-[#F4F7FB]"><tr>
                  {['Date and time', 'Medicine', 'Movement', 'Change', 'Recorded by', 'Notes'].map(label =>
                    <th key={label} scope="col" className="p-3">{label}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(row => (
                    <tr key={row.stock_movement_id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap p-3 tabular-nums">{row.created_at}
                        <span className="block text-xs text-slate-500">#{row.stock_movement_id}</span></td>
                      <th scope="row" className="max-w-xs break-words p-3 font-semibold">{row.medicine_name}
                        <span className="block text-xs font-normal text-slate-600">{row.strength} · {row.dosage_form}</span>
                        <span className="block break-all text-xs font-normal text-slate-500">{row.medicine_code}</span>
                      </th>
                      <td className="p-3"><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + row.kind.badge}>{row.kind.name}</span></td>
                      <td className="p-3"><strong className={row.quantity_change > 0 ? 'text-teal-800' : 'text-red-800'}>
                        {row.quantity_change > 0 && '+'}{row.quantity_change.toLocaleString('en-GB')}</strong>
                        <span className="block text-xs text-slate-600">{row.dispensing_unit}</span></td>
                      <td className="p-3">{row.recorded_by_name || 'Staff #' + row.recorded_by}</td>
                      <td className="max-w-xs whitespace-pre-wrap break-words p-3 text-slate-600">{row.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-slate-600">Page {pages.length + 1} · {rows.length} {rows.length === 1 ? 'record' : 'records'}</p>
            <div className="flex gap-2">
              <button type="button" className={button} disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Newer</button>
              <button type="button" className={button} disabled={!current.next} onClick={() => setPages([...pages, current.next])}>Older</button>
            </div>
          </footer>
        </>}
      </div>
    </section>
  )
}
