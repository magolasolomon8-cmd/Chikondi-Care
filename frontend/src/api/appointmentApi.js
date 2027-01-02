import api from './api.js'

// Validate record IDs
function validId(value) {
  const id = String(value)

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error('Choose a valid record.')
  }

  return id
}

// Prepare appointment search filters
function listQuery({ date, page = 1, status, per_page, doctor_id, search }) {
  if (!date) {
    throw new Error('Choose a date.')
  }

  const query = new URLSearchParams({
    date,
    page: String(page),
  })

  if (status && status !== 'ALL') {
    query.set('status', status)
  }

  if (per_page) query.set('per_page', String(per_page))
  if (doctor_id) query.set('doctor_id', String(doctor_id))
  if (search?.trim()) query.set('search', search.trim())

  return query.toString()
}

// Load doctors for appointment booking
export function getAppointmentDoctors(signal) {
  return api.get('/appointments/doctor-options', signal)
}

// Load available appointment times
export function getAvailableSlots(doctorId, date, signal) {
  if (!date) {
    throw new Error('Choose a date.')
  }

  const query = new URLSearchParams({ date })

  return api.get(
    '/doctors/' + validId(doctorId) + '/available-slots?' + query,
    signal,
  )
}

// Load appointments
export function getAppointments(filters, signal) {
  return api.get(
    '/appointments?' + listQuery(filters),
    signal,
  )
}

// Book an appointment
export function bookAppointment(
  { patient_id, doctor_id, appointment_date, start_time },
  signal,
) {
  return api.post(
    '/appointments',
    {
      patient_id,
      doctor_id,
      appointment_date,
      start_time,
    },
    signal,
  )
}

// Load appointment confirmation
export function getAppointmentConfirmation(appointmentId, signal) {
  return api.get(
    '/appointments/' + validId(appointmentId) + '/confirmation',
    signal,
  )
}

// Cancel an appointment
export function cancelAppointment(appointmentId, reason, signal) {
  const cancellation_reason = reason?.trim()

  if (!cancellation_reason) {
    throw new Error('Enter a reason for cancelling this appointment.')
  }

  return api.patch(
    '/appointments/' + validId(appointmentId) + '/cancel',
    { cancellation_reason },
    signal,
  )
}

// Load appointments for patient check-in
export function getCheckInList(filters, signal) {
  return api.get(
    '/appointments/check-in-list?' + listQuery(filters),
    signal,
  )
}

// Check in a patient
export function checkInAppointment(appointmentId, signal) {
  return api.patch(
    '/appointments/' + validId(appointmentId) + '/check-in',
    undefined,
    signal,
  )
}