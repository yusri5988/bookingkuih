import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, setToken, homeForRole, ApiErrorException } from '../lib/api'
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

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isLoading) return

    if (!email || !password) {
      setErrorMessage('Sila masukkan e-mel dan kata laluan anda.')
      return
    }

    setIsLoading(true)
    setErrorMessage('')

    try {
      const { token } = await api.login(email, password)
      setToken(token)
      let target = '/merchant'
      try {
        target = homeForRole((await api.me()).role)
      } catch {
        // RoleGuard will redirect to /admin if the signed-in account is an admin.
      }
      setIsSuccess(true)
      setTimeout(() => navigate(target), 900)
    } catch (err) {
      if (err instanceof ApiErrorException) {
        const text = err.errors?.email?.join(' ') || err.errors?.password?.join(' ') || err.message
        setErrorMessage(text || 'Maklumat log masuk tidak betul. Sila semak semula dan cuba lagi.')
      } else {
        setErrorMessage('Tidak dapat log masuk dengan maklumat ini. Sila cuba lagi.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="bk-login-shell" lang="ms">
      <title>Log masuk | BookingKuih</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />

      <div className="bk-login-hero bk-shop-hero">
        <div className="bk-login-greeting">
          <p className="bk-shop-eyebrow">Salam Aidilfitri</p>
          <p className="bk-shop-title">Manisnya Raya,<br /><em>Meriahnya Syawal</em></p>
        </div>
        <img className="bk-login-scene" src={village} alt="" fetchPriority="high" />
      </div>

      <section className="bk-login-panel" aria-labelledby="login-title">
        <div className="bk-login-content">
          <div className="bk-login-brand">
            <img src={ketupat} alt="" width="38" height="43" />
            BookingKuih
          </div>
          {isSuccess ? (
            <div role="status">
              <h1 id="login-title" className="bk-shop-title">Berjaya log masuk</h1>
              <p className="bk-login-subtitle">Membuka panel anda…</p>
            </div>
          ) : (
            <form onSubmit={handleLogin} noValidate>
              <h1 id="login-title" className="bk-shop-title">Selamat kembali</h1>
              <p className="bk-login-subtitle">Log masuk untuk mengurus tempahan anda.</p>

              {errorMessage && <p className="bk-login-error" id="login-error" role="alert">{errorMessage}</p>}

              <div className="bk-login-field">
                <label htmlFor="login-email">E-mel</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
                    <path d="m3 6 9 7 9-7" />
                  </svg>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="nama@example.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setErrorMessage('') }}
                    autoComplete="email"
                    aria-invalid={!!errorMessage && !email}
                    aria-describedby={errorMessage ? 'login-error' : undefined}
                    required
                  />
                </div>
              </div>

              <div className="bk-login-field">
                <label htmlFor="login-password">Kata laluan</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="3" />
                    <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4.5v2" />
                  </svg>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Masukkan kata laluan"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setErrorMessage('') }}
                    autoComplete="current-password"
                    aria-invalid={!!errorMessage && !password}
                    aria-describedby={errorMessage ? 'login-error' : undefined}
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
              </div>

              <button type="submit" className="bk-shop-btn bk-login-submit" disabled={isLoading}>
                {isLoading ? (
                  <><span className="cf-spinner" aria-hidden="true" /> Sedang log masuk…</>
                ) : (
                  <>
                    Log masuk
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12h16m-7-7 7 7-7 7" />
                    </svg>
                  </>
                )}
              </button>
              <p className="bk-login-forgot-row">
                <Link to="/forgot-password" className="bk-login-forgot">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="8" cy="15" r="4" />
                    <path d="m10.85 12.15 7.65-7.65M16 7l2.5 2.5M19 4l2 2" />
                  </svg>
                  Lupa kata laluan?
                </Link>
              </p>
              <p className="bk-login-register">Belum ada akaun? <Link to="/register/license">Daftar sekarang</Link></p>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
