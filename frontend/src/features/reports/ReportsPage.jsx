import { useEffect, useState } from 'react'
import { CalendarDays, FileSpreadsheet, FileText, Pill, Stethoscope, TrendingUp } from 'lucide-react'
import api from '../../api/api.js'

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Blantyre' }).format(new Date())

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

const Download = ({ href, label, Icon = FileText, disabled }) =>
  disabled ? (
    <span aria-disabled="true" className="inline-flex items-center gap-2 rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500">
      <Icon aria-hidden="true" className="size-4" /> {label}
    </span>
  ) : (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064D99]">
      <Icon aria-hidden="true" className="size-4" /> {label}
    </a>
  )

const Card = ({ title, Icon, children }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="flex items-center gap-2 font-semibold">
      <Icon aria-hidden="true" className="size-5 text-[#075FBD]" /> {title}
    </h2>
    <div className="mt-3 space-y-3">{children}</div>
  </section>
)

const DateField = ({ label, value, onChange }) => (
  <label className="block text-sm font-medium">
    {label}
    <input type="date" className={field} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>
)

const DailyList = () => {
  const [date, setDate] = useState(today)
  const href = (format) => `/staff/reports/daily-appointments?date=${date}&format=${format}`

  return (
    <Card title="Daily appointment list" Icon={CalendarDays}>
      <DateField label="Date" value={date} onChange={setDate} />
      <div className="flex flex-wrap gap-2">
        <Download href={href('pdf')} label="PDF" disabled={!date} />
        <Download href={href('xlsx')} label="Excel" Icon={FileSpreadsheet} disabled={!date} />
      </div>
    </Card>
  )
}

const PrescriptionRecord = () => {
  const [patients, setPatients] = useState(null)
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    api.get('/reports/prescription-patients', controller.signal)
      .then((body) => setPatients(body.data))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message)
      })

    return () => controller.abort()
  }, [])

  return (
    <Card title="Patient prescription record" Icon={Pill}>
      <label className="block text-sm font-medium">
        Patient
        <select className={field} value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">{patients ? 'Choose a patient' : 'Loading…'}</option>
          {patients?.map((patient) => (
            <option key={patient.patient_id} value={patient.patient_id}>
              {patient.full_name} ({patient.patient_number})
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {patients?.length === 0 && <p className="text-sm text-slate-600">No prescriptions recorded yet.</p>}
      <Download href={`/staff/reports/patients/${selected}/prescriptions`} label="PDF" disabled={!selected} />
    </Card>
  )
}

const Range = ({ title, Icon, path, excel }) => {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const valid = from && to && from <= to
  const query = `from=${from}&to=${to}`

  return (
    <Card title={title} Icon={Icon}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField label="From" value={from} onChange={setFrom} />
        <DateField label="To" value={to} onChange={setTo} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Download href={`${path}?${query}${excel ? '&format=pdf' : ''}`} label="PDF" disabled={!valid} />
        {excel && <Download href={`${path}?${query}&format=xlsx`} label="Excel" Icon={FileSpreadsheet} disabled={!valid} />}
      </div>
    </Card>
  )
}

export const ReportsPage = ({ account }) => {
  const role = account.role_code

  return (
    <div>
      <h1 className="sr-only">Reports</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <DailyList />
        {['ADMINISTRATOR', 'DOCTOR'].includes(role) && <PrescriptionRecord />}
        {['ADMINISTRATOR', 'RECEPTIONIST'].includes(role) && (
          <Range title="Visiting doctor schedule" Icon={Stethoscope} path="/staff/reports/visiting-schedule" />
        )}
        {role === 'ADMINISTRATOR' && (
          <Range title="Revenue and attendance" Icon={TrendingUp} path="/staff/reports/revenue-attendance/export" excel />
        )}
      </div>
    </div>
  )
}