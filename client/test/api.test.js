import { afterEach, describe, expect, it, vi } from 'vitest'

const payload = {
  name: 'Test Student',
  email: 'student@example.com',
  username: 'student',
  password: 'TestPassword123!',
  college: 'Test University',
  degree: 'B.Tech',
  graduationYear: '2027'
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
  localStorage.clear()
  sessionStorage.clear()
})

async function submitRegistration(configuredUrl) {
  vi.stubEnv('VITE_API_URL', configuredUrl)
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 201,
    json: async () => ({ token: 'test-token', user: { email: payload.email } })
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.resetModules()

  const { register } = await import('../src/services/api.js')
  const result = await register(payload)
  return { fetchMock, result }
}

describe('registration API URL', () => {
  it('adds /api to a deployed backend origin and sends the expected JSON request', async () => {
    const { fetchMock, result } = await submitRegistration('https://nexora-s4ax.onrender.com')

    expect(fetchMock).toHaveBeenCalledWith(
      'https://nexora-s4ax.onrender.com/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }
    )
    expect(result.token).toBe('test-token')
  })

  it('does not duplicate /api when the configured URL already includes it', async () => {
    const { fetchMock } = await submitRegistration('https://nexora-s4ax.onrender.com/api/')

    expect(fetchMock.mock.calls[0][0]).toBe('https://nexora-s4ax.onrender.com/api/auth/register')
  })

  it('keeps the local relative /api base when no URL is configured', async () => {
    const { fetchMock } = await submitRegistration('')

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/register')
  })
})
