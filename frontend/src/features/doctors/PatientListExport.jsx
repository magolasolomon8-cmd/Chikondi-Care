import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'

const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function request(path, signal) {
  const response = await fetch(path, {
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { Accept: 'application/json' },
  })
  if (response.status !== 200) {
    throw Object.assign(new Error('Request failed'), { status: response.status })
  }
  return response
}

async function download(username, doctor, signal) {
  const session = await request('/staff/session', signal)
  const user = await session.json()
  const own = doctor === undefined
  if (!username || user.username !== username ||
      user.role_code !== (own ? 'DOCTOR' : 'ADMINISTRATOR')) {
    throw new Error('session')
  }
  const id = Number(own ? user.doctor_id : doctor?.doctor_id)
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('profile')

  const report = await request('/staff/reports/patients-by-doctor/' + id, signal)
  if (report.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== mime) {
    throw new Error('format')
  }
  const file = await report.blob()
  const signature = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  if (signature.join(',') !== '80,75,3,4') throw new Error('format')
  if (signal.aborted) return

  const link = document.createElement('a')
  const url = URL.createObjectURL(file)
  try {
    link.href = url
    link.download = 'registered-patients-doctor-' + id + '.xlsx'
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}

export default function PatientListExport({ username, doctor, disabled }) {
  const pending = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  async function handleExport() {
    if (pending.current || disabled) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await download(username, doctor, controller.signal)
    } catch (err) {
      if (controller.signal.aborted) return
      if (err.status === 401 || err.message === 'session') {
        setError('Your session changed. Sign in again and refresh the page.')
      } else if (err.status === 403) {
        setError('You do not have permission to export this list.')
      } else if (err.status === 404 || err.message === 'profile') {
        setError('Doctor profile unavailable. Refresh or contact the administrator.')
      } else {
        setError('Could not download the Excel file. Check your connection and try again.')
      }
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  const label = doctor ? 'Patients (Excel)' : 'My patients (Excel)'
  return (
    <div className="flex flex-col items-start justify-center gap-1">
      <button type="button" disabled={disabled || busy} onClick={handleExport}
        aria-label={doctor ? label + ' — ' + doctor.full_name + ' ' + doctor.doctor_number : label}
        aria-busy={busy}
        className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-50">
        <FileSpreadsheet size={17} aria-hidden="true" />
        {busy ? 'Preparing Excel…' : label}
      </button>
      {error && <p className="max-w-xs text-sm text-red-800" role="alert">{error}</p>}
    </div>
  )
}
