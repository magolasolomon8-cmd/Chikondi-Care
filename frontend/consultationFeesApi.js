import { api } from './api.js'

export function getConsultationFees(signal) {
  return api.get('/consultation-fees', signal)
}

export function createConsultationType(payload, signal) {
  return api.post('/consultation-fees', payload, signal)
}

export function getConsultationFeeHistory(
  consultationTypeId,
  page = 1,
  signal
) {
  const params = new URLSearchParams({
    page: String(page)
  })

  return api.get(
    `/consultation-fees/${consultationTypeId}/history?${params}`,
    signal
  )
}

export function scheduleConsultationFee(
  consultationTypeId,
  payload,
  signal
) {
  return api.post(
    `/consultation-fees/${consultationTypeId}/schedule`,
    payload,
    signal
  )
}

export function updateConsultationTypeStatus(
  consultationTypeId,
  payload,
  signal
) {
  return api.patch(
    `/consultation-fees/${consultationTypeId}/status`,
    payload,
    signal
  )
}