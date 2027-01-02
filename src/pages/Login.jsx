import { useState } from 'react'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { useLocation, useNavigate } from 'react-router-dom'
import '../App.css'
import { useAuth } from '../context/useAuth'
import { auth } from '../services/firebase'

function getAuthErrorMessage(error, isSignUp = false) {
  switch (error.code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'The email or password is incorrect.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a little and try again.'
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.'
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Authentication.'
    default:
      return isSignUp
        ? 'Could not create account. Check your Firebase configuration and try again.'
        : 'Sign-in failed. Check your Firebase configuration and try again.'
  }
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, pendingVerification, setPendingVerification, refreshUser } = useAuth()
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const needsVerification = Boolean(user && (!user.emailVerified || pendingVerification))

  function handleToggleMode() {
    setIsSignUp((current) => !current)
    setConfirmPassword('')
    setErrorMessage('')
    setStatusMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    setErrorMessage('')
    setStatusMessage('')

    if (isSignUp) {
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters.')
        return
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.')
        return
      }
    }

    setIsSubmitting(true)

    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      )
      if (isSignUp) {
        setPendingVerification(true)
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
        await sendEmailVerification(credential.user)
        setStatusMessage(`Verification email sent to ${credential.user.email}.`)
      } else {
        setPendingVerification(false)
        await signInWithEmailAndPassword(auth, email.trim(), password)
        navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
      }
    } catch (error) {
      if (isSignUp) {
        setPendingVerification(false)
      }
      setErrorMessage(getAuthErrorMessage(error, isSignUp))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCheckVerification() {
    if (isSubmitting) return
    setErrorMessage('')
    setStatusMessage('')
    setIsSubmitting(true)

    try {
      const verified = await refreshUser()
      if (verified) {
        navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
      } else {
        setErrorMessage('Your email is not verified yet. Check your inbox and click the link.')
      }
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error, false))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResendVerification() {
    if (!user || isSubmitting) return
    setErrorMessage('')
    setStatusMessage('')
    setIsSubmitting(true)

    try {
      await sendEmailVerification(user)
      setStatusMessage(`Verification email sent to ${user.email}.`)
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error, false))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSignOutUnverified() {
    setErrorMessage('')
    setStatusMessage('')
    setPendingVerification(false)
    await signOut(auth)
    setPassword('')
    setConfirmPassword('')
  }

  async function handlePasswordReset() {
    setErrorMessage('')
    setStatusMessage('')
    if (!email.trim()) {
      setErrorMessage('Enter your email address first to reset your password.')
      return
    }

    try {
      await sendPasswordResetEmail(auth, email.trim())
      setStatusMessage('If an account exists for that email, a password reset link has been sent.')
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error, false))
    }
  }

  const submitLabel = isSignUp
    ? (isSubmitting ? 'Creating account…' : 'Create account')
    : (isSubmitting ? 'Signing in…' : 'Sign in')

  if (needsVerification) {
    return (
      <main className="login-page">
        <section className="login-card" aria-labelledby="verify-title">
          <div className="login-brand">
            <div className="login-logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" strokeWidth="1.7" />
                <path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v8.5" stroke="currentColor" strokeWidth="1.7" />
              </svg>
            </div>
            <span>Smart Inventory</span>
          </div>

          <div className="login-heading">
            <p>Check your inbox</p>
            <h1 id="verify-title">Verify your email</h1>
          </div>

          <p className="verify-copy">
            We sent a verification link to <strong>{user.email}</strong>. Open the link (check spam
            too), then continue below.
          </p>

          {errorMessage && <p className="login-feedback error" role="alert">{errorMessage}</p>}
          {statusMessage && <p className="login-feedback success" role="status">{statusMessage}</p>}

          <div className="verify-actions">
            <button
              type="button"
              className="login-button"
              onClick={handleCheckVerification}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Checking…' : "I've verified my email"}
            </button>
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={handleResendVerification}
              disabled={isSubmitting}
            >
              Resend verification email
            </button>
          </div>

          <p className="login-switch">
            Wrong email?{' '}
            <button type="button" className="forgot-link" onClick={handleSignOutUnverified}>
              Use a different account
            </button>
          </p>
        </section>
      </main>
    )
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand">
          <div className="login-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="currentColor" strokeWidth="1.7" />
              <path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v8.5" stroke="currentColor" strokeWidth="1.7" />
            </svg>
          </div>
          <span>Smart Inventory</span>
        </div>

        <div className="login-heading">
          <p>{isSignUp ? 'Get started' : 'Welcome back'}</p>
          <h1 id="login-title">{isSignUp ? 'Create your account' : 'Sign in to your account'}</h1>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />

          <div className="password-label">
            <label htmlFor="password">Password</label>
            {!isSignUp && (
              <button type="button" className="forgot-link" onClick={handlePasswordReset}>
                Forgot password?
              </button>
            )}
          </div>
          <div className="password-field">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={isSignUp ? 'At least 6 characters' : 'Enter your password'}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={isSignUp ? 6 : undefined}
              required
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>

          {isSignUp && (
            <>
              <label htmlFor="confirm-password">Confirm password</label>
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Re-enter your password"
                autoComplete="new-password"
                minLength={6}
                required
              />
            </>
          )}

          <label className="remember-option">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            <span>Remember me</span>
          </label>

          {errorMessage && <p className="login-feedback error" role="alert">{errorMessage}</p>}
          {statusMessage && <p className="login-feedback success" role="status">{statusMessage}</p>}

          <button type="submit" className="login-button" disabled={isSubmitting}>
            {submitLabel}
          </button>
        </form>

        <p className="login-switch">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button type="button" className="forgot-link" onClick={handleToggleMode}>
            {isSignUp ? 'Sign in' : 'Create account'}
          </button>
        </p>
      </section>
    </main>
  )
}
