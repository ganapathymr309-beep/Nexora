import { createContext, useContext } from 'react'

export const StudentDataContext = createContext(null)

export function useStudentData() {
  const context = useContext(StudentDataContext)
  if (!context) throw new Error('useStudentData must be used within StudentDataProvider')
  return context
}
