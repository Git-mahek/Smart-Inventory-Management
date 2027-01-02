import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import Reports from './pages/Reports'
import Sales from './pages/Sales'
import Navbar from './components/Navbar'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'

function AppLayout({ children }) {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="app-content">{children}</main>
    </div>
  )
}

function AuthLoading() {
  const { authError } = useAuth()

  return (
    <main className="auth-status" role={authError ? 'alert' : 'status'}>
      {authError
        ? `Unable to check your sign-in status: ${authError.message}`
        : 'Checking sign-in status...'}
    </main>
  )
}

function ProtectedRoute({ children }) {
  const { user, loading, authError, pendingVerification } = useAuth()
  const location = useLocation()

  if (loading || authError) return <AuthLoading />
  if (!user || !user.emailVerified || pendingVerification) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return children
}

function LoginRoute() {
  const { user, loading, authError, pendingVerification } = useAuth()
  const location = useLocation()

  if (loading || authError) return <AuthLoading />
  if (user && user.emailVerified && !pendingVerification) {
    return <Navigate to={location.state?.from?.pathname || '/dashboard'} replace />
  }
  return <Login />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/dashboard" element={<ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>} />
      <Route path="/inventory" element={<ProtectedRoute><AppLayout><Inventory /></AppLayout></ProtectedRoute>} />
      <Route path="/sales" element={<ProtectedRoute><AppLayout><Sales /></AppLayout></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute><AppLayout><Reports /></AppLayout></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
