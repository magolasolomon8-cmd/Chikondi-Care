import { useState } from 'react'
import { Pencil, UserCheck, UserX } from 'lucide-react'
import { updateDoctor } from '../../api/doctorApi.js'
import { updateStaffStatus } from '../../api/staffApi.js'

const fields = [
  { name: 'doctor_number', label: 'Doctor number' },
  { name: 'telephone', label: 'Telephone' },
  { name: 'consulting_room', label: 'Consulting room' },
]

const link = 'inline-flex items-center gap-2 text-sm font-semibold hover:underline disabled:opacity-50'

export const DoctorActions = ({ doctor, disabled, onChanged }) => {
  const [mode, setMode] = useState(null)
  const [values, setValues] = useState({})
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const active = Number(doctor.is_active) === 1

  const open = (next) => {
    setValues(Object.fromEntries(fields.map(({ name }) => [name, doctor[name] ?? ''])))
    setErrors({})
    setMessage('')
    setMode(next)
  }

  const run = async (action) => {
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      await action()
      setMode(null)
      onChanged()
    } catch (error) {
      setErrors(error.fields ?? {})
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const saveDetails = (event) => {
    event.preventDefault()
    run(() => updateDoctor(doctor.doctor_id, values))
  }

  const changeStatus = () => run(() => updateStaffStatus(doctor.user_id, active ? 0 : 1))

  if (!mode) {
    return (
      <>
        <button type="button" className={`${link} text-[#075FBD]`} disabled={disabled} onClick={() => open('edit')}>
          <Pencil size={16} aria-hidden="true" /> Edit details
        </button>
        <button type="button" className={`${link} ${active ? 'text-red-700' : 'text-teal-800'}`} disabled={disabled} onClick={() => open('status')}>
          {active ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
          {active ? 'Deactivate' : 'Activate'}
        </button>
      </>
    )
  }

  return (
    <div className="w-full rounded-xl bg-slate-50 p-4 text-sm">
      {mode === 'edit' ? (
        <form onSubmit={saveDetails} noValidate className="grid gap-3 sm:grid-cols-3">
          {fields.map(({ name, label }) => (
            <label key={name} className="block font-medium">
              {label}
              <input
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                value={values[name]}
                maxLength={30}
                required
                disabled={busy}
                onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
              />
              {errors[name] && <span className="mt-1 block text-red-800">{errors[name][0]}</span>}
            </label>
          ))}
          <div className="flex gap-3 sm:col-span-3">
            <button type="submit" disabled={busy} className="rounded-lg bg-[#075FBD] px-4 py-2 font-semibold text-white disabled:opacity-60">
              {busy ? 'Saving…' : 'Save details'}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode(null)} className={link}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p>
            {active
              ? `Deactivate ${doctor.full_name}? They cannot sign in or take new bookings. Check their upcoming appointments first.`
              : `Make ${doctor.full_name} active again?`}
          </p>
          <div className="flex gap-3">
            <button type="button" disabled={busy} onClick={changeStatus} className={`rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-60 ${active ? 'bg-red-700' : 'bg-teal-700'}`}>
              {busy ? 'Saving…' : active ? 'Confirm deactivate' : 'Confirm activate'}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode(null)} className={link}>Cancel</button>
          </div>
        </div>
      )}
      {message && <p role="alert" className="mt-2 text-red-800">{message}</p>}
    </div>
  )
}