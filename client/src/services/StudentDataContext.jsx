import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import { StudentDataContext } from './useStudentData'

const resources = {
  profile: '/profile',
  twin: '/twin',
  readiness: '/readiness',
  roadmap: '/roadmap',
  projects: '/projects',
  assessments: '/assessments/history',
  interviews: '/interviews',
  portfolio: '/portfolio',
  notifications: '/notifications'
}

export function StudentDataProvider({ children }) {
  const [values, setValues] = useState({})
  const pending = useRef(new Map())

  const refresh = useCallback(async (names = Object.keys(resources)) => {
    const results = await Promise.all(names.map(async name => {
      if (!resources[name]) return
      if (pending.current.has(name)) return pending.current.get(name)
      const request = api(resources[name])
        .then(data => {
          setValues(current => ({
            ...current,
            [name]: { data, error: null, loading: false, updatedAt: Date.now() }
          }))
          return data
        })
        .catch(error => {
          setValues(current => ({
            ...current,
            [name]: { data: current[name]?.data ?? null, error, loading: false, updatedAt: current[name]?.updatedAt }
          }))
          return null
        })
        .finally(() => pending.current.delete(name))
      pending.current.set(name, request)
      setValues(current => ({
        ...current,
        [name]: { data: current[name]?.data ?? null, error: null, loading: true, updatedAt: current[name]?.updatedAt }
      }))
      return request
    }))
    return results
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const update = useCallback((name, data) => {
    setValues(current => ({
      ...current,
      [name]: { data, error: null, loading: false, updatedAt: Date.now() }
    }))
  }, [])

  const value = useMemo(() => ({ values, refresh, update }), [values, refresh, update])
  return <StudentDataContext.Provider value={value}>{children}</StudentDataContext.Provider>
}
