import { useEffect, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { getPatientRecord, getPatientRecords } from '../../api/doctorApi.js'

const card = 'rounded-2xl border border-slate-100 bg-white p-5 shadow-sm'
const link = 'inline-flex items-center gap-2 text-sm font-semibold text-[#075FBD] hover:underline'

export const PatientRecordsPage = () => {
  const [patients, setPatients] = useState(null)
  const [record, setRecord] = useState(null)
  const [term, setTerm] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    getPatientRecords(controller.signal)
      .then(({ data }) => setPatients(data))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message)
      })

    return () => controller.abort()
  }, [])

  const openRecord = async (patientId) => {
    setError('')
    try {
      const { data } = await getPatientRecord(patientId)
      setRecord(data)
    } catch (failure) {
      setError(failure.message)
    }
  }

  const matches = patients?.filter((patient) =>
    `${patient.full_name} ${patient.patient_number}`.toLowerCase().includes(term.trim().toLowerCase()),
  )

  const alert = error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-950">{error}</p>

  if (record) {
    const { patient, visits } = record

    return (
      <section className="space-y-4">
        <button type="button" className={link} onClick={() => setRecord(null)}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to patients
        </button>

        <div className={card}>
          <h1 className="text-xl font-bold">{patient.full_name}</h1>
          <p className="text-sm text-slate-600">
            {patient.patient_number} · {patient.gender} · born {patient.date_of_birth}
          </p>
        </div>

        {visits.length === 0 && <p className={card}>No consultations have been recorded yet.</p>}

        {visits.map((visit) => (
          <article key={visit.consultation_id} className={card}>
            <h2 className="font-semibold">{visit.consulted_at} · {visit.doctor_name}</h2>
            <p className="mt-2 text-sm"><strong>Diagnosis:</strong> {visit.diagnosis}</p>
            <p className="mt-1 whitespace-pre-line text-sm"><strong>Notes:</strong> {visit.consultation_notes}</p>

            <h3 className="mt-3 text-sm font-semibold">Prescriptions</h3>
            {visit.prescriptions.length === 0 ? (
              <p className="text-sm text-slate-600">No medicine was prescribed.</p>
            ) : (
              <ul className="mt-1 divide-y divide-slate-100 text-sm">
                {visit.prescriptions.map((item) => (
                  <li key={`${item.medicine_name}-${item.strength}`} className="py-2">
                    <span className="font-medium">{item.medicine_name} {item.strength}</span>
                    {' · '}{item.dosage}, {item.frequency}, {item.duration} · quantity {item.quantity_prescribed}
                    {item.instructions && <p className="text-slate-600">{item.instructions}</p>}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div className={card}>
        <h1 className="text-xl font-bold">Patient records</h1>
        <label className="mt-3 flex items-center gap-2 rounded-lg border border-slate-300 px-3">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search patients by name or number"
            placeholder="Name or patient number"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            className="w-full py-2.5 text-sm outline-none"
          />
        </label>
      </div>

      {alert}
      {!patients && !error && <p role="status" className={card}>Loading your patients…</p>}
      {matches?.length === 0 && <p className={card}>No matching patients. Patients appear here after they check in with you.</p>}

      {matches?.length > 0 && (
        <ul className="space-y-2">
          {matches.map((patient) => (
            <li key={patient.patient_id} className={`flex flex-wrap items-center justify-between gap-3 ${card}`}>
              <div>
                <p className="font-semibold">{patient.full_name}</p>
                <p className="text-xs text-slate-600">{patient.patient_number}</p>
              </div>
              <button type="button" className={link} onClick={() => openRecord(patient.patient_id)}>
                View history
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}