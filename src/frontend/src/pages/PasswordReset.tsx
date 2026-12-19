import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiErrorException } from '../lib/api'
import ketupat from '../assets/images/ketupat.svg'
import village from '../assets/images/malam-syawal.svg'

type PasswordResetMode = 'request' | 'reset'

export default function PasswordReset({ mode }: { mode: PasswordResetMode }) {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isComplete, setIsComplete] = useState(false)

  const isResetMode = mode === 'reset'
  const hasResetLink = Boolean(token && email)

  useEffect(() => {
    setEmail(searchParams.get('email') ?? '')
  }, [searchParams])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isLoading) return

    setIsLoading(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      if (isResetMode) {
        const result = await api.resetPassword({ email, token, password, passwordConfirmation })
        setStatusMessage(result.message)
        setIsComplete(true)
      } else {
        await api.requestPasswordReset(email)
        setStatusMessage('Jika akaun wujud untuk e-mel ini, pautan untuk menetapkan semula kata laluan akan dihantar.')
      }
    } catch (error) {
      if (error instanceof ApiErrorException) {
        setErrorMessage(Object.values(error.errors ?? {}).flat()[0] ?? error.message)
      } else {
        setErrorMessage(isResetMode
          ? 'Tidak dapat menetapkan semula kata laluan. Sila cuba lagi.'
          : 'Tidak dapat menghantar permintaan. Sila cuba lagi.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="bk-login-shell" lang="ms">
      <title>{isResetMode ? 'Tetapkan kata laluan | BookingKuih' : 'Lupa kata laluan | BookingKuih'}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />

      <div className="bk-login-hero bk-shop-hero">
        <div className="bk-login-greeting">
          <p className="bk-shop-eyebrow">Salam Aidilfitri</p>
          <p className="bk-shop-title">Manisnya Raya,<br /><em>Meriahnya Syawal</em></p>
        </div>
        <img className="bk-login-scene" src={village} alt="" fetchPriority="high" />
      </div>

      <section className="bk-login-panel" aria-labelledby="password-reset-title">
        <div className="bk-login-content">
          <div className="bk-login-brand">
            <img src={ketupat} alt="" width="38" height="43" />
            BookingKuih
          </div>

          {isResetMode && !hasResetLink ? (
            <div role="alert">
              <h1 id="password-reset-title" className="bk-shop-title">Pautan tidak sah</h1>
              <p className="bk-login-error">Pautan ini tidak lengkap atau sudah tamat tempoh. Minta pautan reset yang baharu.</p>
              <p className="bk-login-register"><Link to="/forgot-password">Minta pautan baharu</Link></p>
            </div>
          ) : isComplete ? (
            <div role="status">
              <h1 id="password-reset-title" className="bk-shop-title">Kata laluan dikemas kini</h1>
              <p className="bk-login-subtitle">{statusMessage}</p>
              <p className="bk-login-register"><Link to="/login">Log masuk</Link></p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <h1 id="password-reset-title" className="bk-shop-title">
                {isResetMode ? 'Tetapkan kata laluan baharu' : 'Lupa kata laluan?'}
              </h1>
              <p className="bk-login-subtitle">
                {isResetMode
                  ? 'Pautan ini sah selama 30 minit. Pilih kata laluan baharu untuk akaun anda.'
                  : 'Masukkan e-mel akaun anda untuk menerima pautan reset kata laluan.'}
              </p>

              {errorMessage && <p className="bk-login-error" role="alert">{errorMessage}</p>}
              {statusMessage && <p className="bk-login-subtitle" role="status">{statusMessage}</p>}

              <div className="bk-login-field">
                <label htmlFor="reset-email">E-mel</label>
                <div className="bk-login-control">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
                    <path d="m3 6 9 7 9-7" />
                  </svg>
                  <input
                    id="reset-email"
                    name="email"
                    type="email"
                    placeholder="nama@example.com"
                    value={email}
                    onChange={(event) => { setEmail(event.target.value); setErrorMessage('') }}
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              {isResetMode && (
                <>
                  <div className="bk-login-field">
                    <label htmlFor="reset-password">Kata laluan baharu</label>
                    <div className="bk-login-control">
                      <input
                        id="reset-password"
                        name="new-password"
                        type="password"
                        value={password}
                        onChange={(event) => { setPassword(event.target.value); setErrorMessage('') }}
                        autoComplete="new-password"
                        minLength={6}
                        required
                      />
                    </div>
                  </div>

                  <div className="bk-login-field">
                    <label htmlFor="reset-password-confirmation">Sahkan kata laluan baharu</label>
                    <div className="bk-login-control">
                      <input
                        id="reset-password-confirmation"
                        name="new-password-confirmation"
                        type="password"
                        value={passwordConfirmation}
                        onChange={(event) => { setPasswordConfirmation(event.target.value); setErrorMessage('') }}
                        autoComplete="new-password"
                        minLength={6}
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              <button type="submit" className="bk-shop-btn bk-login-submit" disabled={isLoading}>
                {isLoading ? (
                  <><span className="cf-spinner" aria-hidden="true" /> Sedang diproses…</>
                ) : isResetMode ? 'Simpan kata laluan baharu' : 'Hantar pautan reset'}
              </button>
              <p className="bk-login-register"><Link to="/login">Kembali ke log masuk</Link></p>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
