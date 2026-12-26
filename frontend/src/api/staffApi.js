import api from './api.js'

// Retrieve available staff roles
export async function getStaffRoles(signal) {
  const result = await api.get('/roles', signal)

  if (!Array.isArray(result?.data)) {
    throw new Error('Could not load staff roles.')
  }

  return result.data
}

// Retrieve staff accounts
export function getStaffAccounts(signal) {
  return api.get('/users', signal)
}

// Create a staff account
export function createStaffAccount({
  full_name,
  username,
  role_id,
  password,
}) {
  return api.post('/users', {
    full_name,
    username,
    role_id,
    password,
  })
}

// Update staff name
export function updateStaffName(userId, fullName) {
  return api.patch(`/users/${userId}`, {
    full_name: fullName,
  })
}

// Change a staff member's role
export const updateStaffRole = (userId, roleId) =>
  api.patch(`/users/${userId}`, { role_id: roleId })

// Activate or deactivate a staff account
export function updateStaffStatus(userId, isActive) {
  return api.patch(`/users/${userId}/status`, {
    is_active: isActive,
  })
}

// Reset staff password
export function resetStaffPassword(userId, data) {
  return api.post(`/users/${userId}/reset-password`, data)
}

// Unlock a staff account
export function unlockStaffAccount(userId, data) {
  return api.post(`/users/${userId}/unlock`, data)
}

// Retrieve staff activity logs
export function getStaffActivityLogs(signal) {
  return api.get('/audit-logs', signal)
}