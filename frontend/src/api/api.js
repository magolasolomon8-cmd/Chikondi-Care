// Base URL for Laravel staff endpoints
const BASE_URL = '/staff'

// Retrieve the CSRF token
async function getCsrfToken(signal) {
  const response = await fetch(`${BASE_URL}/csrf-token`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
    signal,
  })

  const result = await handleResponse(response)

  if (!result?.token) {
    throw new Error(
      'Your security token is missing. Refresh the page.'
    )
  }

  return result.token
}

// Handle server responses
async function handleResponse(response) {
  const result = await response.json().catch(() => null)

  if (!response.ok) {
    let message = result?.message || 'Something went wrong.'

    switch (response.status) {
      case 401:
        message = result?.message || 'Please sign in again.'
        break

      case 403:
        message = 'You do not have permission to perform this action.'
        break

      case 404:
        message = 'The requested information could not be found.'
        break

      case 419:
        message = 'Your security token expired. Refresh the page.'
        break

      case 422:
        message = 'Please check the information you entered.'
        break

      case 429: {
        const seconds = Number(
          response.headers.get('Retry-After')
        ) || 60

        message = `Too many requests. Please wait ${seconds} seconds.`
        break
      }

      default:
        if (response.status >= 500) {
          message = 'The server could not complete your request.'
        }
    }

    const error = new Error(message)

    error.status = response.status
    error.fields = result?.errors

    throw error
  }

  if (response.status !== 204 && result === null) {
    throw new Error('The server returned an unexpected response.')
  }

  return result
}

// Shared request function
async function request(method, endpoint, data, signal) {
  const url = `${BASE_URL}${endpoint}`

  if (
    !endpoint.startsWith('/') ||
    !new URL(url, window.location.origin)
      .pathname.startsWith('/staff/')
  ) {
    throw new Error('Invalid API endpoint.')
  }

  const headers = {
    Accept: 'application/json',
  }

  if (method !== 'GET') {
    headers['X-CSRF-TOKEN'] = await getCsrfToken(signal)
  }

  if (data !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(url, {
    method,
    headers,
    credentials: 'same-origin',
    mode: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal,
    body: data === undefined
      ? undefined
      : JSON.stringify(data),
  })

  return handleResponse(response)
}

// Reusable API methods
export const api = {
  get(endpoint, signal) {
    return request('GET', endpoint, undefined, signal)
  },

  post(endpoint, data, signal) {
    return request('POST', endpoint, data, signal)
  },

  put(endpoint, data, signal) {
    return request('PUT', endpoint, data, signal)
  },

  patch(endpoint, data, signal) {
    return request('PATCH', endpoint, data, signal)
  },

  delete(endpoint, data, signal) {
    return request('DELETE', endpoint, data, signal)
  },
}

export default api