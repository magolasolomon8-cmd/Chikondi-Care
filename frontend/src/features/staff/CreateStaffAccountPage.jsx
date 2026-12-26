import { useEffect, useState } from 'react'
import { PasswordInput } from '../../components/PasswordInput.jsx'
import { createStaffAccount, getStaffRoles } from '../../api/staffApi.js'

const fields = [
  { name: 'full_name', label: 'Full name', maxLength: 150 },
  { name: 'username', label: 'Email address', type: 'email', maxLength: 80 },
  { name: 'role_id', label: 'Role' },
  { name: 'password', label: 'Temporary password', type: 'password' },
]

function validateAccount(values) {
  const errors = {}

  if (!values.full_name) {
    errors.full_name = 'Enter the staff member’s full name.'
  }

  if (!values.username) {
    errors.username = 'Enter the staff member’s email address.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.username)) {
    errors.username = 'Enter a valid email address, such as name@example.com.'
  }

  if (!values.role_id) {
    errors.role_id = 'Select a staff role.'
  }

  if (values.password.length < 12) {
    errors.password = 'Enter at least 12 characters.'
  } else if (new TextEncoder().encode(values.password).length > 72) {
    errors.password = 'Use a shorter password. The maximum is 72 bytes.'
  }

  return errors
}

export const CreateStaffAccountPage = ({ onBack }) => {
  const [roles, setRoles] = useState([])
  const [loadingRoles, setLoadingRoles] = useState(true)
  const [roleError, setRoleError] = useState('')
  const [roleAttempt, setRoleAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [createdUsername, setCreatedUsername] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function loadRoles() {
      try {
        const availableRoles = await getStaffRoles(controller.signal)
        if (!controller.signal.aborted) setRoles(availableRoles)
      } catch (error) {
        if (!controller.signal.aborted) {
          setRoleError(
            error instanceof TypeError
              ? 'Could not reach ChikondiCare. Check your connection and try again.'
              : error.message,
          )
        }
      } finally {
        if (!controller.signal.aborted) setLoadingRoles(false)
      }
    }

    loadRoles()
    return () => controller.abort()
  }, [roleAttempt])

  function retryRoles() {
    setRoleError('')
    setLoadingRoles(true)
    setRoleAttempt((previous) => previous + 1)
  }

  function showFieldErrors(form, errors) {
    setFieldErrors(errors)
    const firstField = fields.find(({ name }) => errors[name])

    if (firstField) {
      requestAnimationFrame(() => {
        form.elements.namedItem(firstField.name)?.focus()
      })
    }
  }

  function clearFieldError(event) {
    const { name } = event.currentTarget
    setFieldErrors((previous) => ({ ...previous, [name]: '' }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving || roles.length === 0 || createdUsername) return

    const form = event.currentTarget
    const formData = new FormData(form)
    const values = {
      full_name: String(formData.get('full_name') ?? '').trim(),
      username: String(formData.get('username') ?? '').trim(),
      role_id: Number(formData.get('role_id')),
      password: String(formData.get('password') ?? ''),
    }

    setSubmitError('')
    setFieldErrors({})

    const validationErrors = validateAccount(values)

    if (Object.keys(validationErrors).length > 0) {
      showFieldErrors(form, validationErrors)
      return
    }

    setSaving(true)

    try {
      const result = await createStaffAccount(values)
      form.reset()
      setCreatedUsername(result?.username || values.username)
    } catch (error) {
      const errors = {}

      for (const { name } of fields) {
        const message = error.fields?.[name]?.[0]
        if (message) errors[name] = message
      }

      if (Object.keys(errors).length > 0) {
        showFieldErrors(form, errors)
      } else {
        setSubmitError(
          error instanceof TypeError
            ? 'The connection was interrupted. Check Staff Accounts before trying again.'
            : error.message,
        )
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="create-staff-heading">
      <button
        type="button"
        onClick={onBack}
        disabled={saving}
        className="mb-4 text-sm font-semibold text-[#075FBD] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 disabled:opacity-60"
      >
        Back to Staff Accounts
      </button>

      <h1 id="create-staff-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
        Create Staff Account
      </h1>

      <div className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        {loadingRoles ? (
          <>
            <p role="status" className="sr-only">Loading the staff account form…</p>
            <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
              {fields.map(({ name }) => (
                <div key={name}>
                  <div className="mb-2 h-4 w-28 rounded bg-slate-200" />
                  <div className="h-11 rounded-lg bg-[#F4F7FB]" />
                </div>
              ))}
            </div>
          </>
        ) : roleError || roles.length === 0 ? (
          <div>
            <p role={roleError ? 'alert' : 'status'} className="text-sm text-slate-700">
              {roleError || 'No staff roles are available. Reload the list to check again.'}
            </p>
            <button
              type="button"
              onClick={retryRoles}
              className="mt-3 text-sm font-semibold text-[#075FBD] hover:underline"
            >
              Reload roles
            </button>
          </div>
        ) : createdUsername ? (
          <div className="rounded-lg border-l-4 border-teal-600 bg-teal-50 p-4 text-sm text-teal-950">
            <p role="status">
              <strong>{createdUsername}</strong> was created successfully. The staff member
              can sign in with their temporary password and will be asked to change it.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-3 font-semibold text-[#075FBD] underline"
            >
              View Staff Accounts
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <fieldset disabled={saving} className="space-y-5 disabled:opacity-70">
              {fields.map(({ name, label, type, maxLength }) => {
                const error = fieldErrors[name]
                const describedBy = [
                  name === 'password' ? 'temporary-password-hint' : '',
                  error ? `${name}-error` : '',
                ].filter(Boolean).join(' ')

                const inputProps = {
                  id: name,
                  name,
                  required: true,
                  onChange: clearFieldError,
                  'aria-invalid': Boolean(error),
                  'aria-describedby': describedBy || undefined,
                  className: `mt-2 block w-full rounded-lg border bg-white px-3 py-2.5 outline-none focus:ring-2 ${
                    error
                      ? 'border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#075FBD] focus:ring-[#0878F5]/25'
                  }`,
                }

                return (
                  <div key={name}>
                    <label htmlFor={name} className="block text-sm font-medium">
                      {label}
                    </label>

                    {name === 'role_id' ? (
                      <select {...inputProps} defaultValue="">
                        <option value="" disabled>Select a role</option>
                        {roles.map((role) => (
                          <option key={role.role_id} value={role.role_id}>
                            {role.role_name}
                          </option>
                        ))}
                      </select>
                    ) : name === 'password' ? (
                      <PasswordInput {...inputProps} maxLength={72} autoComplete="new-password" />
                    ) : (
                      <input
                        {...inputProps}
                        type={type || 'text'}
                        maxLength={maxLength}
                        autoComplete="off"
                        autoCapitalize={name === 'full_name' ? 'words' : 'none'}
                        spellCheck={false}
                      />
                    )}

                    {name === 'password' && (
                      <p id="temporary-password-hint" className="mt-1.5 text-sm text-slate-600">
                        Use at least 12 characters. The staff member will change it on first sign-in.
                      </p>
                    )}

                    {error && (
                      <p id={`${name}-error`} className="mt-1.5 text-sm text-red-800">
                        {error}
                      </p>
                    )}
                  </div>
                )
              })}

              <button
                type="submit"
                className="rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD]"
              >
                {saving ? 'Creating account…' : 'Create account'}
              </button>
            </fieldset>

            {submitError && (
              <p role="alert" className="mt-4 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
                {submitError}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  )
}