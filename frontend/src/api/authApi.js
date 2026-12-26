import api from './api.js'

// Retrieve the current staff session
export async function getSession(signal) {
  try {
    return await api.get('/session', signal)
  } catch (error) {
    if (error.status === 401) {
      return null
    }

    throw error
  }
}

// Sign in
export function login(credentials) {
  return api.post('/login', credentials)
}

// Sign out
export function logout() {
  return api.post('/logout')
}

// Change temporary password
export function changePassword(data) {
  return api.post('/password/change', data)
}

// Support existing screens during migration
function normalisePath(path) {
  return path.replace(/^\/staff\//, '/')
}

// Existing POST requests
export function postStaffRequest(path, body) {
  return api.post(normalisePath(path), body)
}

// Existing PATCH requests
export function patchStaffRequest(path, body) {
  return api.patch(normalisePath(path), body)
}