import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { getPatientDoctorOptions, updatePatient } from '../../api/patientApi.js'

const phoneHint = 'For example 0991234567'

const fields = [
  { name: 'full_name', label: 'Full name', maxLength: 150 },
  { name: 'date_of_birth', label: 'Date of birth', type: 'date' },
  { name: 'gender', label: 'Gender', options: ['Male', 'Female', 'Other'] },
  { name: 'primary_doctor_id', label: 'Patient’s doctor' },
  { name: 'telephone', label: 'Phone number', maxLength: 13, hint: phoneHint },
  { name: 'residential_address', label: 'Home address', maxLength: 255 },
  { name: 'next_of_kin.full_name', label: 'Next of kin name', maxLength: 150 },
  { name: 'next_of_kin.relationship', label: 'Relationship', maxLength: 60 },
  { name: 'next_of_kin.telephone', label: 'Next of kin phone', maxLength: 13, hint: phoneHint },
]

const read = (patient, name) => {
  const [group, key] = name.split('.')
  return String((key ? patient[group]?.[key] : patient[group]) ?? '')
}

export const PatientEditForm = ({ patient, online, onDirty, onSaving, onSaved, onCancel }) => {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map(({ name }) => [name, read(patient, name)])),
  )
  const [doctors, setDoctors] = useState([])
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    getPatientDoctorOptions(controller.signal)
      .then(({ data }) => setDoctors(data))
      .catch((error) => {
        if (!controller.signal.aborted) setMessage(error.message)
      })

    return () => controller.abort()
  }, [])

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
    onDirty()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (busy) return

    const missing = Object.fromEntries(
      fields
        .filter(({ name }) => !values[name].trim())
        .map(({ name, label }) => [name, `${label} is required.`]),
    )
    setErrors(missing)
    setMessage('')
    if (Object.keys(missing).length) return

    // Turn "next_of_kin.full_name" back into { next_of_kin: { full_name } }
    const body = { next_of_kin: {} }
    for (const [name, value] of Object.entries(values)) {
      const [group, key] = name.split('.')
      if (key) body[group][key] = value.trim()
      else body[group] = value.trim()
    }

    setBusy(true)
    onSaving(true)

    try {
      await updatePatient(patient.patient_id, body)
      onSaving(false)
      onSaved()
    } catch (error) {
      setErrors(Object.fromEntries(
        Object.entries(error.fields ?? {}).map(([name, list]) => [name, list[0]]),
      ))
      setMessage(error.message)
      setBusy(false)
      onSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-semibold">Edit patient details</h2>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, label, type = 'text', maxLength, options, hint }) => {
          const isDoctor = name === 'primary_doctor_id'
          const control = {
            id: name,
            name,
            value: values[name],
            onChange: handleChange,
            disabled: busy,
            'aria-invalid': Boolean(errors[name]),
            className: `mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm ${errors[name] ? 'border-red-500' : 'border-slate-300'}`,
          }

          return (
            <div key={name}>
              <label htmlFor={name} className="text-sm font-medium">{label}</label>
              {isDoctor || options ? (
                <select {...control}>
                  <option value="">Choose…</option>
                  {isDoctor
                    ? doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} ({d.doctor_number})</option>)
                    : options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : (
                <input {...control} type={type} maxLength={maxLength} placeholder={hint} autoComplete="off" />
              )}
              {errors[name] && <p role="alert" className="mt-1.5 text-sm text-red-800">{errors[name]}</p>}
            </div>
          )
        })}
      </div>

      {message && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-950">{message}</p>}

      <div className="mt-5 flex gap-4">
        <button type="submit" disabled={busy || !online} className="inline-flex items-center gap-2 rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          <Save size={16} aria-hidden="true" />{busy ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="text-sm font-semibold text-[#075FBD]">Cancel</button>
      </div>
    </form>
  )
}