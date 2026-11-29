const configuredApiUrl = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
const API_URL = configuredApiUrl.endsWith('/api') ? configuredApiUrl : `${configuredApiUrl}/api`

function expireSession() {
  localStorage.removeItem('nexora-token')
  sessionStorage.removeItem('nexora-token')
  window.dispatchEvent(new CustomEvent('nexora:auth-expired'))
}

export async function api(path, options = {}) {
  const token = localStorage.getItem('nexora-token') || sessionStorage.getItem('nexora-token')
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  })
  const data = await response.json().catch(() => ({}))
  if (response.status === 401) expireSession()
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed')
    error.status = response.status
    throw error
  }
  return data
}

export async function downloadFile(path, filename) {
  const token = localStorage.getItem('nexora-token') || sessionStorage.getItem('nexora-token')
  const response = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
  if (response.status === 401) expireSession()
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'Download failed')
  }
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export const register = body => api('/auth/register', { method: 'POST', body: JSON.stringify(body) })
export const login = body => api('/auth/login', { method: 'POST', body: JSON.stringify(body) })
