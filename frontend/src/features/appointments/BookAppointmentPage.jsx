import { useEffect, useRef, useState } from 'react'
import { Search, WifiOff } from 'lucide-react'
import { Toast } from 'radix-ui'
import { getSession } from '../../api/authApi.js'
import { searchPatients } from '../../api/patientApi.js'
import { getAppointmentDoctors, getAvailableSlots, bookAppointment as createBooking } from '../../api/appointmentApi.js'

const searchLabels = { name: 'Name', patient_number: 'Patient number', date_of_birth: 'Date of birth' }

const inputStyle =
  'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#075FBD]'

const buttonStyle =
  'rounded-lg bg-[#075FBD] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064D99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075FBD] disabled:opacity-50'

function BookingNotice({ message, error = false }) {
  return (
    <Toast.Provider duration={error ? 7000 : 4500}>
      <Toast.Root className={'flex items-center gap-3 rounded-2xl border-l-4 bg-white p-4 text-sm text-[#17263B] shadow-xl ' +
        (error ? 'border-red-600' : 'border-teal-500')}>
        <Toast.Description className="flex-1">{message}</Toast.Description>
        <Toast.Close aria-label="Dismiss notification" className="rounded-lg px-2 text-xl hover:bg-slate-100">×</Toast.Close>
      </Toast.Root>
      <Toast.Viewport className="fixed left-1/2 top-4 z-[150] w-96 max-w-[calc(100vw_-_2rem)] -translate-x-1/2" />
    </Toast.Provider>
  )
}

function accessProblem(error) {
  if (error.status === 403) return 'denied'
  if ([401, 419].includes(error.status)) return 'expired'
  return ''
}

export default function BookAppointmentPage({ onBack }) {
  const [accessMessage, setAccessMessage] = useState('')
  const [access, setAccess] = useState('')
  const owner = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    getSession(controller.signal).then(session => {
      if (!controller.signal.aborted) owner.current = session?.username ?? null
    }).catch(() => {})
    return () => controller.abort()
  }, [])

  const [doctors, setDoctors] = useState([])
  const [doctorError, setDoctorError] = useState('')
  const [loadingDoctors, setLoadingDoctors] = useState(true)
  const [doctorAttempt, setDoctorAttempt] = useState(0)

  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState('')
  const [patientMessage, setPatientMessage] = useState('')
  const [patientError, setPatientError] = useState('')
  const [searching, setSearching] = useState(false)

  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [slotResult, setSlotResult] = useState(null)
  const [slotAttempt, setSlotAttempt] = useState(0)

  const [saving, setSaving] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [booking, setBooking] = useState(null)

  const slotKey = `${doctorId}:${date}:${slotAttempt}`
  const currentSlots = slotResult?.key === slotKey ? slotResult : null
  const loadingSlots = Boolean(doctorId && date) && currentSlots === null

  useEffect(() => {
    const controller = new AbortController()

    getAppointmentDoctors(controller.signal)
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('Could not load doctors. Try again.')
        if (!controller.signal.aborted) setDoctors(data)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (accessProblem(error)) setAccess(accessProblem(error))
        else setDoctorError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctors(false)
      })

    return () => controller.abort()
  }, [doctorAttempt])

  useEffect(() => {
    if (!doctorId || !date) return

    const controller = new AbortController()

    getAvailableSlots(doctorId, date, controller.signal)
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('Could not load available times. Try again.')
        if (!controller.signal.aborted) setSlotResult({ key: slotKey, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          if (accessProblem(error)) setAccess(accessProblem(error))
          else setSlotResult({ key: slotKey, error: error.message })
        }
      })

    return () => controller.abort()
  }, [doctorId, date, slotKey])

  const [by, setBy] = useState('name')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [slow, setSlow] = useState(false)
  const active = useRef(null)
  const input = useRef(null)
  const locked = useRef(false)
  const selected = patients.find(row => String(row.patient_id) === patientId)

  useEffect(() => {
    function update() {
      setOnline(navigator.onLine)
      if (navigator.onLine) {
        setStartTime('')
        setSlotAttempt(old => old + 1)
      }
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      active.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!searching && !saving) return
    const timer = window.setTimeout(() => setSlow(true), 5000)
    return () => window.clearTimeout(timer)
  }, [searching, saving])

  function resetSearch(mode, value) {
    setBy(mode)
    setTerm(value)
    setPage(0)
    setHasMore(false)
    setPatients([])
    setPatientId('')
    setPatientError('')
    setPatientMessage('')
    setBookingError('')
    clearError('patient_id')
  }

  function cancelSearch() {
    active.current?.abort()
    active.current = null
    setSearching(false)
  }

  async function searchPatient(nextPage = 1) {
    if (active.current || saving || booking || !navigator.onLine || access) return
    const value = term.trim()
    setPatientError('')
    setPatientMessage('')
    setPatientId('')
    clearError('patient_id')
    setBookingError('')
    if (!value || (by === 'name' && value.length < 2)) {
      setPatientError(by === 'name' ? 'Enter at least two letters of the name.'
        : by === 'date_of_birth' ? 'Choose the patient’s date of birth.' : 'Enter the full patient number.')
      input.current?.focus()
      return
    }
    const controller = new AbortController()
    active.current = controller
    setSlow(false)
    setSearching(true)
    try {
      const body = await searchPatients({ [by]: value, page: nextPage }, controller.signal)
      if (controller.signal.aborted) return
      if (!Array.isArray(body.data) || body.page !== nextPage || typeof body.has_more !== 'boolean' ||
          body.data.some(row => !/^[1-9]\d*$/.test(String(row.patient_id)) ||
            !row.full_name || !row.patient_number || !row.date_of_birth)) throw Error('invalid')
      setPatients(body.data)
      setPage(nextPage)
      setHasMore(body.has_more)
      if (!body.data.length) {
        setPatientMessage(nextPage > 1 ? 'No more patients on this page. Go back one page.'
          : by === 'name' ? 'No matching patients. Check the spelling or try just the surname.'
          : 'No matching patients. Check the number or date, or try searching by name.')
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (accessProblem(error)) {
        setAccess(accessProblem(error))
        setPatients([])
        setPage(0)
        return
      }
      setPatientError((error instanceof TypeError
        ? 'Could not reach ChikondiCare. Check your connection and try again.'
        : 'Could not load the patient list. Check your search and try again.') +
        (patients.length ? ' The last results are still shown.' : ''))
    } finally {
      if (active.current === controller) {
        active.current = null
        setSearching(false)
      }
    }
  }

  async function bookAppointment(event) {
    event.preventDefault()
    if (locked.current || saving || searching || booking || access || !navigator.onLine) return

    const errors = {}

    if (!selected) errors.patient_id = 'Find and select a patient first.'
    if (!doctorId) errors.doctor_id = 'Choose a doctor.'
    if (!date) errors.appointment_date = 'Choose an appointment date.'
    if (!startTime) errors.start_time = 'Choose an available time.'

    setBookingError('')
    setFieldErrors(errors)

    if (Object.keys(errors).length > 0) return

    locked.current = true
    setSlow(false)
    setSaving(true)

    try {
      const response = await createBooking({
        patient_id: Number(patientId),
        doctor_id: Number(doctorId),
        appointment_date: date,
        start_time: startTime,
      })

      if (!response?.data?.appointment_id || !response.data.appointment_date || typeof response.data.start_time !== 'string') {
        throw new Error('The booking could not be confirmed. Check Appointments before trying again.')
      }

      setBooking(response.data)
    } catch (error) {
      if (accessProblem(error)) {
        setAccess(accessProblem(error))
        return
      }
      const errors = Object.fromEntries(
        ['patient_id', 'doctor_id', 'appointment_date', 'start_time']
          .filter((name) => error.fields?.[name]?.[0])
          .map((name) => [name, error.fields[name][0]]),
      )

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors)
      } else {
        setBookingError(
          error instanceof TypeError
            ? 'The connection was interrupted. Check Appointments before trying again.'
            : error.message,
        )
      }
    } finally {
      locked.current = false
      setSaving(false)
    }
  }

  function clearError(name) {
    setFieldErrors((previous) => ({ ...previous, [name]: '' }))
  }

  function retrySlots() {
    setStartTime('')
    setSlotAttempt((previous) => previous + 1)
  }

  const expired = access === 'expired'
  if (access || expired) {
    return <div className="rounded-xl bg-white p-5">
      <h1 className="font-semibold">{expired ? 'Please sign in again' : 'Access denied'}</h1>
      <p role="alert" className="my-3 text-sm">
        {expired ? 'Keep this tab open to keep your booking details. Sign in as the same receptionist in a new tab and return here.'
          : 'You need permission to search for patients. Ask your administrator for help.'}
      </p>
      {accessMessage && <BookingNotice error message={accessMessage} />}
      {expired && <>
        <a className="mr-4 text-sm font-semibold text-[#075FBD]" href="/" target="_blank" rel="noopener noreferrer">Sign in</a>
        <button type="button" className={buttonStyle} disabled={!online} onClick={async () => {
          setAccessMessage('')
          try {
            const session = await getSession()
            if (session?.role_code !== 'RECEPTIONIST' || !owner.current || session.username !== owner.current) {
              setAccessMessage('We could not verify the original account. Sign in as the same receptionist or go back to Appointments and start again.')
              return
            }
            setAccessMessage('')
            setAccess('')
            setLoadingDoctors(true)
            setDoctorError('')
            setDoctorAttempt(n => n + 1)
            retrySlots()
          } catch { setAccessMessage('Could not check your sign-in. Check the connection and try again.') }
        }}>Check sign-in</button>
      </>}
      <button type="button" onClick={onBack} className="ml-3 text-sm font-semibold text-[#075FBD]">Back to Appointments</button>
    </div>
  }

  return (
    <section aria-labelledby="booking-title">
      {booking && <BookingNotice message="Appointment booked." />}
      {bookingError && <BookingNotice error message={bookingError} />}
      <button
        type="button"
        onClick={onBack}
        disabled={saving}
        className="mb-4 text-sm font-semibold text-[#075FBD] hover:underline disabled:opacity-50"
      >
        Back to Appointments
      </button>

      <h1 id="booking-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        Book Appointment
      </h1>

      <div className="mt-6 max-w-2xl space-y-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        {booking ? (
          <div className="rounded-lg border-l-4 border-teal-600 bg-teal-50 p-4 text-sm text-teal-950">
            <p role="status">
              Appointment <strong>#{booking.appointment_id}</strong> booked for{' '}
              {booking.appointment_date} at {booking.start_time.slice(0, 5)}.
            </p>
            <button type="button" onClick={onBack} className="mt-3 font-semibold underline">
              View Appointments
            </button>
          </div>
        ) : (
          <>
            {!online && <p role="status" className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              <WifiOff size={18} aria-hidden="true" /> You are offline. You can review the details here. Reconnect to search or book, then choose an available time again.
            </p>}
            <form noValidate onSubmit={event => { event.preventDefault(); searchPatient() }} className="space-y-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Search size={18} className="text-[#075FBD]" aria-hidden="true" /> Find a patient
              </h2>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-medium">Search by
                  <select id="search-by" className={inputStyle} value={by} disabled={saving || searching}
                    onChange={event => resetSearch(event.target.value, '')}>
                    {Object.entries(searchLabels).map(([key, label]) =>
                      <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="min-w-0 flex-auto text-sm font-medium">{searchLabels[by]}
                  <input id="patient-search" ref={input} name={by} type={by === 'date_of_birth' ? 'date' : 'text'}
                    className={inputStyle} value={term} required autoComplete="off"
                    maxLength={by === 'patient_number' ? 30 : 150} readOnly={searching || saving}
                    aria-invalid={Boolean(patientError)} aria-describedby={patientError ? 'patient-search-error' : undefined}
                    onChange={event => resetSearch(by, event.target.value)} />
                </label>
                <button type="submit" className={buttonStyle} disabled={saving || searching || !online}>Find patient</button>
              </div>
              {patientError && <p id="patient-search-error" role="alert" className="rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">{patientError}</p>}
              {!page && !searching && !patientError && !access && <p className="text-sm text-slate-600">
                Enter part of a name, a full patient number or a date of birth.
              </p>}
              {searching && <div role="status">
                <span className="sr-only">Searching for patients…</span>
                <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
                  {[1,2].map(n => <div key={n} className="h-14 rounded-xl bg-slate-100" />)}
                </div>
                {slow && <p className="mt-3 text-sm">Still searching. You can cancel and try the full patient number.{' '}
                  <button type="button" onClick={cancelSearch} className="font-semibold text-[#075FBD] underline">Cancel search</button>
                </p>}
              </div>}
              {patientMessage && <p role="status" className="rounded-lg bg-[#F4F7FB] p-3 text-sm">{patientMessage}</p>}
              {!searching && patients.length > 0 && (
                <fieldset disabled={saving} className="space-y-2">
                  <legend className="mb-2 text-sm font-medium">Choose the patient. Check their date of birth and number.</legend>
                  {patients.map(row => {
                    const chosen = String(row.patient_id) === patientId
                    return (
                      <label key={row.patient_id} className={'flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ' +
                        (chosen ? 'border-[#075FBD] bg-blue-50' : 'border-slate-200 hover:bg-slate-50')}>
                        <input type="radio" name="selected-patient" value={row.patient_id}
                          className="accent-[#075FBD]" checked={chosen} onChange={() => {
                            setPatientId(String(row.patient_id))
                            clearError('patient_id')
                            setBookingError('')
                          }} />
                        <span className="min-w-0">
                          <strong className="block break-words">{row.full_name}</strong>
                          <span className="block text-slate-600">Born {row.date_of_birth}</span>
                          <span className="block break-all text-xs text-slate-600">{row.patient_number}</span>
                        </span>
                      </label>
                    )
                  })}
                </fieldset>
              )}
              {!searching && (page > 1 || hasMore) && (
                <div className="flex items-center justify-end gap-3 text-sm">
                  <button type="button" className={buttonStyle} disabled={!online || saving || page <= 1}
                    onClick={() => searchPatient(page - 1)}>Previous</button>
                  Page {page}
                  <button type="button" className={buttonStyle} disabled={!online || saving || !hasMore || page >= 10000}
                    onClick={() => searchPatient(page + 1)}>Next</button>
                </div>
              )}
              {fieldErrors.patient_id && <p role="alert" className="text-sm text-red-800">{fieldErrors.patient_id}</p>}
            </form>

            <form onSubmit={bookAppointment} noValidate>
              <fieldset disabled={saving} className="space-y-5">
                <div>
                  <label htmlFor="doctor-id" className="block text-sm font-medium">
                    Doctor
                  </label>
                  {loadingDoctors ? (
                    <div role="status" className="mt-2">
                      <span className="sr-only">Loading doctors…</span>
                      <div aria-hidden="true" className="h-11 rounded-lg bg-slate-100 motion-safe:animate-pulse" />
                    </div>
                  ) : doctorError ? (
                    <>
                      <p role="alert" className="mt-2 text-sm text-red-800">{doctorError}</p>
                      <button
                        type="button"
                        className="mt-2 text-sm font-semibold text-[#075FBD] underline"
                        onClick={() => {
                          setDoctorError('')
                          setLoadingDoctors(true)
                          setDoctorAttempt((previous) => previous + 1)
                        }}
                      >
                        Reload doctors
                      </button>
                    </>
                  ) : (
                    <select
                      id="doctor-id"
                      value={doctorId}
                      onChange={(event) => {
                        setDoctorId(event.target.value)
                        setStartTime('')
                        clearError('doctor_id')
                        clearError('start_time')
                      }}
                      aria-invalid={Boolean(fieldErrors.doctor_id)}
                      aria-describedby={fieldErrors.doctor_id ? 'doctor-error' : undefined}
                      className={inputStyle}
                    >
                      <option value="">{doctors.length ? 'Choose a doctor' : 'No active doctors available'}</option>
                      {doctors.map((doctor) => (
                        <option key={doctor.doctor_id} value={doctor.doctor_id}>
                          {doctor.full_name} ({doctor.doctor_number})
                        </option>
                      ))}
                    </select>
                  )}
                  {fieldErrors.doctor_id && (
                    <p id="doctor-error" className="mt-1 text-sm text-red-800">{fieldErrors.doctor_id}</p>
                  )}
                </div>

                <label className="block text-sm font-medium">
                  Appointment date
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => {
                      setDate(event.target.value)
                      setStartTime('')
                      clearError('appointment_date')
                      clearError('start_time')
                    }}
                    aria-invalid={Boolean(fieldErrors.appointment_date)}
                    aria-describedby={fieldErrors.appointment_date ? 'date-error' : undefined}
                    className={inputStyle}
                  />
                  {fieldErrors.appointment_date && (
                    <span id="date-error" className="mt-1 block text-red-800">
                      {fieldErrors.appointment_date}
                    </span>
                  )}
                </label>

                <div>
                  <label htmlFor="start-time" className="block text-sm font-medium">
                    Available time
                  </label>
                  {loadingSlots ? (
                    <div role="status" className="mt-2">
                      <span className="sr-only">Loading available times…</span>
                      <div aria-hidden="true" className="h-11 rounded-lg bg-slate-100 motion-safe:animate-pulse" />
                    </div>
                  ) : (
                    <select
                      id="start-time"
                      value={startTime}
                      disabled={!currentSlots?.data?.length}
                      onChange={(event) => {
                        setStartTime(event.target.value)
                        clearError('start_time')
                      }}
                      aria-invalid={Boolean(fieldErrors.start_time)}
                      aria-describedby={fieldErrors.start_time ? 'time-error' : undefined}
                      className={`${inputStyle} disabled:bg-slate-50`}
                    >
                      <option value="">Choose an available time</option>
                      {currentSlots?.data?.map((slot) => (
                        <option key={slot.start_time} value={slot.start_time}>
                          {slot.start_time}–{slot.end_time}
                        </option>
                      ))}
                    </select>
                  )}

                  {!doctorId || !date ? (
                    <p className="mt-2 text-sm text-slate-600">Choose a doctor and date to see available times.</p>
                  ) : currentSlots?.error ? (
                    <div className="mt-2 text-sm">
                      <p role="alert" className="text-red-800">{currentSlots.error}</p>
                      <button
                        type="button"
                        onClick={retrySlots}
                        className="mt-2 font-semibold text-[#075FBD] underline"
                      >
                        Reload available times
                      </button>
                    </div>
                  ) : currentSlots?.data?.length === 0 && (
                    <p role="status" className="mt-2 text-sm text-slate-600">
                      No times are available. Choose another doctor or date.
                    </p>
                  )}

                  {fieldErrors.start_time && (
                    <p id="time-error" className="mt-1 text-sm text-red-800">{fieldErrors.start_time}</p>
                  )}
                </div>

                {selected && <p className="break-words rounded-lg bg-blue-50 p-3 text-sm text-blue-950">
                  Booking for <strong>{selected.full_name}</strong> · Born {selected.date_of_birth} · {selected.patient_number}
                </p>}
                {saving && slow && <p role="status" className="text-sm">Waiting for booking confirmation. Please keep this page open.</p>}
                <button
                  type="submit"
                  disabled={saving || searching || loadingDoctors || loadingSlots || !online || !selected}
                  className={buttonStyle}
                >
                  {saving ? 'Booking…' : 'Book appointment'}
                </button>
              </fieldset>

              {bookingError && (
                <div className="mt-4 rounded-lg border-l-4 border-red-600 bg-red-50 p-3 text-sm text-red-950">
                  <p role="alert">{bookingError}</p>
                  {doctorId && date && (
                    <button
                      type="button"
                      onClick={retrySlots}
                      className="mt-2 font-semibold text-[#075FBD] underline"
                    >
                      Refresh available times
                    </button>
                  )}
                </div>
              )}
            </form>
          </>
        )}
      </div>
    </section>
  )
}
