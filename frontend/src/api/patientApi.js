import api from './api.js'

function patientPath(patientId) {
  const id = String(patientId)

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error('Choose a valid patient.')
  }

  return '/patients/' + id
}

// Get doctor options for patient registration
export function getPatientDoctorOptions(signal) {
  return api.get('/patients/doctor-options', signal)
}

// Register a new patient
export function registerPatient(data, signal) {
  return api.post('/patients', data, signal)
}

// Search for patients
export function searchPatients(filters, signal) {
  const params = new URLSearchParams()

  for (const field of ['name', 'patient_number', 'date_of_birth']) {
    const value = filters?.[field]?.trim()

    if (value) {
      params.set(field, value)
    }
  }

  if (!params.toString()) {
    throw new Error(
      'Enter a patient name, patient number or date of birth.',
    )
  }

  const page = Number(filters?.page ?? 1)

  if (!Number.isInteger(page) || page < 1 || page > 10000) {
    throw new Error('Choose a page between 1 and 10,000.')
  }

  params.set('page', String(page))
  if (filters?.per_page) params.set('per_page', String(filters.per_page))

  return api.get('/patients?' + params.toString(), signal)
}

// Get patient details
export function getPatient(patientId, signal) {
  return api.get(patientPath(patientId), signal)
}

// Update patient details
export function updatePatient(patientId, changes, signal) {
  return api.patch(patientPath(patientId), changes, signal)
}