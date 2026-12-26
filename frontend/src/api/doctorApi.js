import api from './api.js'

// Validate record IDs
function recordId(value) {
  const id = String(value)

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error('Choose a valid record and try again.')
  }

  return id
}

// Reusable API paths
const doctorPath = doctorId =>
  '/doctors/' + recordId(doctorId)

const hoursPath = doctorId =>
  doctorPath(doctorId) + '/availability'

const visitsPath = doctorId =>
  doctorPath(doctorId) + '/visiting-dates'


// ========================================
// DOCTOR MANAGEMENT
// ========================================

// Retrieve all doctors
export function getDoctors(signal) {
  return api.get('/doctors', signal)
}

// Update a doctor's profile details
export const updateDoctor = (doctorId, details) =>
  api.patch(doctorPath(doctorId), details)

// Retrieve available doctor accounts
export function getDoctorAccountOptions(signal) {
  return api.get('/doctors/account-options', signal)
}

// Create a doctor profile
export function createDoctor(data) {
  return api.post('/doctors', data)
}


// ========================================
// WEEKLY WORKING HOURS
// ========================================

// Retrieve weekly hours
export function getWeeklyHours(doctorId, signal) {
  return api.get(hoursPath(doctorId), signal)
}

// Add weekly hours
export function addWeeklyHours(doctorId, data) {
  return api.post(hoursPath(doctorId), data)
}

// Update weekly hours
export function updateWeeklyHours(
  doctorId,
  availabilityId,
  data
) {
  return api.patch(
    hoursPath(doctorId) + '/' + recordId(availabilityId),
    data
  )
}

// Remove weekly hours
export function removeWeeklyHours(
  doctorId,
  availabilityId,
  data
) {
  return api.post(
    hoursPath(doctorId) + '/' +
    recordId(availabilityId) + '/remove',
    data
  )
}


// ========================================
// VISITING DOCTORS
// ========================================

// Retrieve visiting dates
export function getVisitingDates(doctorId, signal) {
  return api.get(visitsPath(doctorId), signal)
}

// Add visiting dates
export function addVisitingDates(doctorId, data) {
  return api.post(visitsPath(doctorId), data)
}

// Update visiting dates
export function updateVisitingDates(
  doctorId,
  scheduleId,
  data
) {
  return api.patch(
    visitsPath(doctorId) + '/' + recordId(scheduleId),
    data
  )
}

// Remove visiting dates
export function removeVisitingDates(
  doctorId,
  scheduleId,
  data
) {
  return api.post(
    visitsPath(doctorId) + '/' +
    recordId(scheduleId) + '/remove',
    data
  )
}


// ========================================
// APPOINTMENT AVAILABILITY
// ========================================

// Retrieve available appointment slots
export function getAvailableSlots(
  doctorId,
  date,
  signal
) {
  const query = new URLSearchParams({ date })

  return api.get(
    doctorPath(doctorId) + '/available-slots?' + query,
    signal
  )
}

// Records of patients the signed-in Doctor has seen
export const getPatientRecords = (signal) =>
  api.get('/doctors/patient-records', signal)

export const getPatientRecord = (patientId, signal) =>
  api.get(`/doctors/patient-records/${patientId}`, signal)