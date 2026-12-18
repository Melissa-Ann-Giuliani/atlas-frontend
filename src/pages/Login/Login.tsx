import { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import certFfhaLogo from '../../assets/membrete/cert-ffha.png';
import {
  consumeLoginNotice,
  saveUserRoleFromLogin,
  setCachedUserProfileSummary,
  setMustChangePassword,
} from '../../utils/auth';
import './Login.css';

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [view, setView] = useState<'login' | 'forgot-password'>('login');

  // Login states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loginNotice, setLoginNotice] = useState(() => consumeLoginNotice() || '');

  // Forgot password states
  const [resetUsername, setResetUsername] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState({ type: '', text: '' });

  const handleLoginSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loginNotice) setLoginNotice('');

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        setErrorMessage(errorData?.message || 'Nombre de usuario o contraseña inválidos.');
        return;
      }

      const data = await response.json();
      if (data.token) {
        localStorage.setItem('token', data.token);
      }
      setMustChangePassword(Boolean(data.debeCambiarContrasenia));
      saveUserRoleFromLogin(data.rol ?? data.role ?? data.roles ?? data.authorities);
      if (data.nombre || data.apellido || data.username) {
        setCachedUserProfileSummary({
          nombre: data.nombre,
          apellido: data.apellido,
          username: data.username ?? username,
        });
      }
      setErrorMessage('');
      onLogin();
    } catch (err) {
      setErrorMessage('Error de conexión con el servidor.');
    }
  };

  const handleResetSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setResetMessage({ type: '', text: '' });

    if (!resetUsername || !resetEmail) {
      setResetMessage({ type: 'error', text: 'Por favor complete todos los campos.' });
      return;
    }

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username: resetUsername, correo: resetEmail }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        setResetMessage({
          type: 'error',
          text: errorData?.message || 'No se pudo procesar la solicitud. Intente nuevamente más tarde.',
        });
        return;
      }

      const data = await response.json().catch(() => null);
      setResetMessage({
        type: 'success',
        text:
          data?.message ||
          'Si los datos coinciden con una cuenta activa, se ha enviado una contraseña temporal al correo registrado.',
      });
      setResetUsername('');
      setResetEmail('');
    } catch (err) {
      setResetMessage({ type: 'error', text: 'Error de conexión con el servidor.' });
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <p className="welcome-text">Bienvenido a</p>
          <div className="logo-container">
            <img src={certFfhaLogo} alt="Logo FFHA" className="login-logo-img" />
            <h1 className="logo-text">Atlas</h1>
          </div>
        </div>

        {view === 'login' ? (
          <>
            {loginNotice && (
              <div className="alert-success" role="status">
                {loginNotice}
              </div>
            )}

            {errorMessage && (
              <div className="alert-error">
                {errorMessage}
              </div>
            )}

            <form className="login-form" onSubmit={handleLoginSubmit}>
              <div className="form-group">
                <label htmlFor="username">Nombre de Usuario</label>
                <input
                  type="text"
                  id="username"
                  placeholder="Ingrese valor"
                  className={`form-input ${errorMessage ? 'input-error' : ''}`}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Contraseña</label>
                <div className="password-input-wrapper">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    placeholder="Ingrese valor"
                    className={`form-input ${errorMessage ? 'input-error' : ''}`}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle-button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <FiEyeOff size={18} aria-hidden="true" /> : <FiEye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button type="submit" className="login-button">
                Iniciar Sesión
              </button>
            </form>

            <div className="forgot-password">
              <p>¿Ha olvidado su contraseña?</p>
              <a
                href="#"
                className="forgot-link"
                onClick={(e) => {
                  e.preventDefault();
                  setView('forgot-password');
                  setErrorMessage('');
                  setLoginNotice('');
                }}
              >
                Presione aquí para renovarla
              </a>
            </div>
          </>
        ) : (
          <>
            <h2 className="reset-title" style={{ fontSize: '18px', fontWeight: '600', marginBottom: '16px', color: '#1a1a1a' }}>
              Recuperar Contraseña
            </h2>
            <p style={{ fontSize: '14px', color: '#666', marginBottom: '24px', textAlign: 'center' }}>
              Ingrese su nombre de usuario y correo electrónico para generar una nueva contraseña provisoria.
            </p>

            {resetMessage.text && (
              <div className={resetMessage.type === 'error' ? 'alert-error' : 'alert-success'}>
                {resetMessage.text}
              </div>
            )}

            <form className="login-form" onSubmit={handleResetSubmit}>
              <div className="form-group">
                <label htmlFor="resetUsername">Nombre de Usuario</label>
                <input
                  type="text"
                  id="resetUsername"
                  placeholder="Ingrese su usuario"
                  className={`form-input ${resetMessage.type === 'error' ? 'input-error' : ''}`}
                  value={resetUsername}
                  onChange={(e) => {
                    setResetUsername(e.target.value);
                    if (resetMessage.text) setResetMessage({ type: '', text: '' });
                  }}
                />
              </div>

              <div className="form-group">
                <label htmlFor="resetEmail">Correo Electrónico</label>
                <input
                  type="email"
                  id="resetEmail"
                  placeholder="Ingrese su correo"
                  className={`form-input ${resetMessage.type === 'error' ? 'input-error' : ''}`}
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetMessage.text) setResetMessage({ type: '', text: '' });
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="login-button"
                  style={{ backgroundColor: '#ccc', color: '#1a1a1a' }}
                  onClick={() => {
                    setView('login');
                    setResetMessage({ type: '', text: '' });
                    setResetUsername('');
                    setResetEmail('');
                  }}
                >
                  Volver
                </button>
                <button type="submit" className="login-button" style={{ width: '100%', padding: '12px 16px' }}>
                  Solicitar
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
