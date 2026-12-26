import { useState } from 'react'
import { PasswordInput } from '../../components/PasswordInput.jsx'
import { changePassword } from '../../api/authApi.js'

const emptyForm = { current_password: '', password: '', password_confirmation: '' }

const fields = [
  { name: 'current_password', label: 'Temporary password', autoComplete: 'current-password' },
  { name: 'password', label: 'New password (at least 12 characters)', autoComplete: 'new-password' },
  { name: 'password_confirmation', label: 'Confirm new password', autoComplete: 'new-password' },
]

// Quick checks in the browser. Laravel checks everything again on the server.
const validate = (values, currentLabel) => {
  const errors = {}

  if (!values.current_password) errors.current_password = `Enter your ${currentLabel.toLowerCase()}.`

  if (values.password.length < 12) {
    errors.password = 'Use at least 12 characters.'
  } else if (values.password === values.current_password) {
    errors.password = 'Choose a password different from your current one.'
  }

  if (values.password_confirmation !== values.password) {
    errors.password_confirmation = 'The passwords do not match.'
  }

  return errors
}

export const ChangePasswordPage = ({ onChanged, onCancel, voluntary = false }) => {
  const currentLabel = voluntary ? 'Current password' : 'Temporary password'
  const [values, setValues] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (busy) return

    const found = validate(values, currentLabel)
    setErrors(found)
    setMessage('')
    if (Object.keys(found).length > 0) return

    setBusy(true)

    try {
      await changePassword(values)
      setValues(emptyForm)
      onChanged()
    } catch (error) {
      // Laravel sends field errors as { field: ['message'] }
      const serverErrors = Object.fromEntries(
        Object.entries(error.fields ?? {}).map(([name, list]) => [name, list[0]]),
      )
      setErrors(serverErrors)
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <h2 className="text-xl font-semibold">
        {voluntary ? 'Change your password' : 'Change your temporary password'}
      </h2>

      {fields.map(({ name, label, autoComplete }) => (
        <div key={name}>
          <label htmlFor={name} className="block text-sm font-medium">{name === 'current_password' ? currentLabel : label}</label>
          <PasswordInput
            id={name}
            name={name}
            autoComplete={autoComplete}
            maxLength={72}
            value={values[name]}
            onChange={handleChange}
            aria-invalid={Boolean(errors[name])}
            aria-describedby={errors[name] ? `${name}-error` : undefined}
            className={`mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 outline-none focus:ring-2 ${
              errors[name] ? 'border-red-500 focus:ring-red-200' : 'border-slate-400 focus:ring-[#0878F5]/25'
            }`}
          />
          {errors[name] && (
            <p id={`${name}-error`} className="mt-1.5 text-sm text-red-800">{errors[name]}</p>
          )}
        </div>
      ))}

      {message && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-950">{message}</p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-[#075FBD] px-4 py-3 font-semibold text-white hover:bg-[#064D99] disabled:opacity-60"
      >
        {busy ? 'Saving…' : 'Change password'}
      </button>

      <button type="button" onClick={onCancel} disabled={busy} className="w-full text-sm underline">
        {voluntary ? 'Cancel' : 'Back to sign in'}
      </button>
    </form>
  )
}