import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, setToken, ApiErrorException } from '../lib/api'
import ketupat from '../assets/images/ketupat.svg'
import village from '../assets/images/malam-syawal.svg'

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  )
}

function localiseFieldError(field: string, message: string): string {
  const lower = message.toLowerCase()
  if (field === 'email') {
    if (lower.includes('already taken') || lower.includes('sudah didaftarkan')) {
      return 'E-mel ini sudah didaftarkan. Sila log masuk atau guna e-mel lain.'
    }
    return message || 'Masukkan alamat e-mel yang sah.'
  }
  if (field === 'password') return 'Kata laluan mesti sekurang-kurangnya 6 aksara.'
  if (field === 'name') return message || 'Nama penuh diperlukan.'
  return message
}

export default function Register({ requireLicense = false }: { requireLicense?: boolean }) {
  const navigate = useNavigate()
  const [licenseCode, setLicenseCode] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [generalError, setGeneralError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  function clearFieldError(field: string) {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
    if (generalError) setGeneralError('')
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault()
    if (isLoading) return

    setFieldErrors({})
    setGeneralError('')

    const errors: Record<string, string[]> = {}
    if (requireLicense && !licenseCode.trim()) errors.code = ['Kod lesen diperlukan.']
    else if (requireLicense && licenseCode.trim().length < 3) errors.code = ['Kod lesen tidak sah.']
    if (!name.trim()) errors.name = ['Nama penuh diperlukan.']
    if (!email.trim()) errors.email = ['E-mel diperlukan.']
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = ['Masukkan alamat e-mel yang sah.']
    if (!password) errors.password = ['Kata laluan diperlukan.']
    else if (password.length < 6) errors.password = ['Kata laluan mesti sekurang-kurangnya 6 aksara.']
    if (!passwordConfirmation) errors.passwordConfirmation = ['Sila sahkan kata laluan anda.']
    else if (password !== passwordConfirmation) errors.passwordConfirmation = ['Kata laluan tidak sepadan.']

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    setIsLoading(true)

    try {
      if (requireLicense) {
        await api.registerWithLicense({
          code: licenseCode,
          name,
          email,
          password,
        })
      } else {
        await api.register({
          name,
          email,
          password,
        })
      }
      const { token } = await api.login(email, password)
      setToken(token)
      setIsSuccess(true)
      setTimeout(() => {
        navigate('/merchant')
      }, 1000)
    } catch (err) {
      if (err instanceof ApiErrorException) {
        if (err.errors && Object.keys(err.errors).length > 0) {
          setFieldErrors(err.errors)
        } else {
          setGeneralError(err.message || 'Tidak dapat mendaftar. Sila cuba lagi.')
        }
      } else {
        setGeneralError('Tidak dapat mendaftar sekarang. Sila cuba lagi.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const codeError = fieldErrors.code?.[0]
  const emailError = fieldErrors.email?.[0]
  const nameError = fieldErrors.name?.[0]
  const passwordError = fieldErrors.password?.[0]
  const confirmationError = fieldErrors.passwordConfirmation?.[0]

  return (
    <main className="bk-login-shell bk-register-shell" lang="ms">
      <title>Daftar akaun | BookingKuih</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />

      <div className="bk-login-hero bk-shop-hero">
        <div className="bk-login-greeting">
          <p className="bk-shop-eyebrow">Salam Aidilfitri</p>
          <p className="bk-shop-title">Manisnya Raya,<br /><em>Meriahnya Syawal</em></p>
        </div>
        <img className="bk-login-scene" src={village} alt="" fetchPriority="high" />
      </div>

      <section className="bk-login-panel" aria-label="Daftar akaun">
        <div className="bk-login-content">
          <div className="bk-login-brand">
            <img src={ketupat} alt="" width="38" height="43" />
            BookingKuih
          </div>

          {isSuccess ? (
            <div role="status">
              <h1 className="bk-shop-title">Akaun dicipta</h1>
              <p className="bk-login-subtitle">Membuka panel peniaga anda…</p>
            </div>
          ) : (
            <form onSubmit={handleRegister} noValidate>
              {requireLicense && (
                <p className="bk-login-subtitle">
                  Masukkan kod lesen TheBrainlogic yang anda terima selepas pembelian untuk mengaktifkan akaun peniaga.
                </p>
              )}
              {generalError && <p className="bk-login-error" role="alert">{generalError}</p>}

              {requireLicense && (
                <div className="bk-login-field">
                  <label htmlFor="register-license-code">Kod lesen TheBrainlogic</label>
                  <div className="bk-login-control">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3l7 3v5c0 4.5-2.9 8.2-7 10-4.1-1.8-7-5.5-7-10V6l7-3z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                    <input
                      id="register-license-code"
                      name="licenseCode"
                      type="text"
                      placeholder="Contoh: ABCD1234EFG"
                      value={licenseCode}
                      onChange={(e) => { setLicenseCode(e.target.value); clearFieldError('code') }}
                      autoComplete="off"
                      autoCapitalize="characters"
                      aria-invalid={!!codeError}
                      aria-describedby={codeError ? 'register-license-code-error' : undefined}
                      required
                    />
                  </div>
                  {codeError && (
                    <span className="bk-login-field-error" id="register-license-code-error">
                      {localiseFieldError('code', codeError)}
                    </span>
                  )}
                </div>
              )}

              <div className="bk-login-field">
                <label htmlFor="register-name">Nama penuh</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />
                  </svg>
                  <input
                    id="register-name"
                    name="name"
                    type="text"
                    placeholder="Nama anda"
                    value={name}
                    onChange={(e) => { setName(e.target.value); clearFieldError('name') }}
                    autoComplete="name"
                    aria-invalid={!!nameError}
                    aria-describedby={nameError ? 'register-name-error' : undefined}
                    required
                  />
                </div>
                {nameError && (
                  <span className="bk-login-field-error" id="register-name-error">{localiseFieldError('name', nameError)}</span>
                )}
              </div>

              <div className="bk-login-field">
                <label htmlFor="register-email">E-mel</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
                    <path d="m3 6 9 7 9-7" />
                  </svg>
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    placeholder="nama@example.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); clearFieldError('email') }}
                    autoComplete="email"
                    aria-invalid={!!emailError}
                    aria-describedby={emailError ? 'register-email-error' : undefined}
                    required
                  />
                </div>
                {emailError && (
                  <span className="bk-login-field-error" id="register-email-error">{localiseFieldError('email', emailError)}</span>
                )}
              </div>

              <div className="bk-login-field">
                <label htmlFor="register-password">Kata laluan</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="3" />
                    <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4.5v2" />
                  </svg>
                  <input
                    id="register-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 6 aksara"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); clearFieldError('password') }}
                    autoComplete="new-password"
                    minLength={6}
                    aria-invalid={!!passwordError}
                    aria-describedby={passwordError ? 'register-password-error' : undefined}
                    required
                  />
                  <button
                    type="button"
                    className="bk-login-eye"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan kata laluan' : 'Tunjukkan kata laluan'}
                  >
                    <EyeIcon off={showPassword} />
                  </button>
                </div>
                {passwordError && (
                  <span className="bk-login-field-error" id="register-password-error">{localiseFieldError('password', passwordError)}</span>
                )}
              </div>

              <div className="bk-login-field">
                <label htmlFor="register-password-confirmation">Sahkan kata laluan</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="3" />
                    <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4.5v2" />
                  </svg>
                  <input
                    id="register-password-confirmation"
                    name="passwordConfirmation"
                    type={showPasswordConfirmation ? 'text' : 'password'}
                    placeholder="Ulang kata laluan"
                    value={passwordConfirmation}
                    onChange={(e) => { setPasswordConfirmation(e.target.value); clearFieldError('passwordConfirmation') }}
                    autoComplete="new-password"
                    minLength={6}
                    aria-invalid={!!confirmationError}
                    aria-describedby={confirmationError ? 'register-password-confirmation-error' : undefined}
                    required
                  />
                  <button
                    type="button"
                    className="bk-login-eye"
                    onClick={() => setShowPasswordConfirmation((v) => !v)}
                    aria-label={showPasswordConfirmation ? 'Sembunyikan pengesahan kata laluan' : 'Tunjukkan pengesahan kata laluan'}
                  >
                    <EyeIcon off={showPasswordConfirmation} />
                  </button>
                </div>
                {confirmationError && (
                  <span className="bk-login-field-error" id="register-password-confirmation-error">
                    {localiseFieldError('passwordConfirmation', confirmationError)}
                  </span>
                )}
              </div>

              <button type="submit" className="bk-shop-btn bk-login-submit" disabled={isLoading}>
                {isLoading ? (
                  <><span className="cf-spinner" aria-hidden="true" /> Sedang mendaftar…</>
                ) : (
                  <>
                    Daftar akaun
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12h16m-7-7 7 7-7 7" />
                    </svg>
                  </>
                )}
              </button>
              <p className="bk-login-register">Sudah ada akaun? <Link to="/login">Log masuk</Link></p>
              {requireLicense ? (
                <p className="bk-login-register">Tiada kod lesen? <Link to="/register">Daftar akaun percuma</Link></p>
              ) : (
                <p className="bk-login-register">Ada kod lesen TheBrainlogic? <Link to="/register/license">Daftar dengan kod lesen</Link></p>
              )}
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
