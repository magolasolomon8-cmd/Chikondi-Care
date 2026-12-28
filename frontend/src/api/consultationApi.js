import api from './api.js'

// Validate record IDs
function recordId(value) {
  const id = String(value)

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error('Choose a valid record.')
  }

  return id
}

// Load patients waiting for consultation
export function getConsultationQueue(signal) {
  return api.get('/consultations/queue', signal)
}

// Load consultation types
export function getConsultationTypes(signal) {
  return api.get('/consultations/type-options', signal)
}

// Save consultation details
export function saveConsultation(appointmentId, details, signal) {
  const {
    consultation_type_id,
    diagnosis,
    consultation_notes,
  } = details

  return api.post(
    '/appointments/' + recordId(appointmentId) + '/consultation',
    {
      consultation_type_id,
      diagnosis,
      consultation_notes,
    },
    signal,
  )
}

// Load completed consultations
export function getCompletedConsultations(date, signal) {
  if (!date) {
    throw new Error('Choose a date.')
  }

  const query = new URLSearchParams({ date })

  return api.get('/consultations/completed?' + query, signal)
}

// Load available medicines
export function getMedicineOptions(signal) {
  return api.get('/consultations/medicine-options', signal)
}

// Prepare the prescription endpoint
function prescriptionsPath(consultationId) {
  return '/consultations/' +
    recordId(consultationId) +
    '/prescriptions'
}

// Load saved prescriptions
export function getPrescriptions(consultationId, signal) {
  return api.get(prescriptionsPath(consultationId), signal)
}

// Save a prescription
export function savePrescription(consultationId, details, signal) {
  const {
    medicine_id,
    dosage,
    frequency,
    duration,
    quantity_prescribed,
    instructions,
  } = details

  return api.post(
    prescriptionsPath(consultationId),
    {
      medicine_id,
      dosage,
      frequency,
      duration,
      quantity_prescribed,
      instructions: instructions ?? null,
    },
    signal,
  )
}