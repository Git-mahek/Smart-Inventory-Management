import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../services/firebase'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)
  const [pendingVerification, setPendingVerification] = useState(false)

  useEffect(() => onAuthStateChanged(
    auth,
    (currentUser) => {
      setUser(currentUser)
      if (!currentUser) {
        setPendingVerification(false)
      }
      setAuthError(null)
      setLoading(false)
    },
    (error) => {
      setAuthError(error)
      setLoading(false)
    },
  ), [])

  async function refreshUser() {
    const currentUser = auth.currentUser
    if (!currentUser) return false

    await currentUser.reload()
    await currentUser.getIdToken(true)
    setUser(currentUser)
    if (currentUser.emailVerified) {
      setPendingVerification(false)
    }
    return currentUser.emailVerified
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        pendingVerification,
        setPendingVerification,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
