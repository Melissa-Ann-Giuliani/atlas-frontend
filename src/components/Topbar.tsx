import { useState, useEffect } from 'react';
import { FiSun, FiMoon, FiLogOut } from "react-icons/fi";
import {
  getCachedUserInitial,
  PROFILE_UPDATED_EVENT,
  requestNavigation,
} from '../utils/auth';
import './Topbar.css';

// SVG Icons
const SunIcon = () => (
  <FiSun size={20} aria-hidden="true" />
);

const MoonIcon = () => (
  <FiMoon size={20} aria-hidden="true" />
);

const LogoutIcon = () => (
  <FiLogOut size={20} aria-hidden="true" />
);

interface TopbarProps {
  onLogout?: () => void;
  onNavigate?: (page: 'perfil') => void;
  isProfileActive?: boolean;
  theme?: 'admin' | 'docente';
}

export default function Topbar({
  onLogout,
  onNavigate,
  isProfileActive = false,
  theme = 'admin',
}: TopbarProps) {
  const [isDark, setIsDark] = useState(false);
  const [userInitial, setUserInitial] = useState<string>(() => getCachedUserInitial());

  useEffect(() => {
    // Optionally sync with localStorage or system preference
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
      setIsDark(true);
      document.body.classList.add('dark-theme');
    }
  }, []);

  useEffect(() => {
    const syncInitial = () => {
      setUserInitial(getCachedUserInitial());
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, syncInitial);
    window.addEventListener('storage', syncInitial);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, syncInitial);
      window.removeEventListener('storage', syncInitial);
    };
  }, []);

  const toggleTheme = () => {
    setIsDark(prev => {
      const newTheme = !prev;
      if (newTheme) {
        document.body.classList.add('dark-theme');
        localStorage.setItem('theme', 'dark');
      } else {
        document.body.classList.remove('dark-theme');
        localStorage.setItem('theme', 'light');
      }
      return newTheme;
    });
  };

  const handleProfileClick = () => {
    if (onNavigate) {
      onNavigate('perfil');
    } else {
      requestNavigation('perfil');
    }
  };

  return (
    <header className={`topbar ${theme === 'docente' ? 'topbar--docente' : ''}`}>
      <div className="topbar-brand">
        <div className="logo-icon" aria-hidden="true">
          <div className="logo-quadrant yellow">F</div>
          <div className="logo-quadrant green">F</div>
          <div className="logo-quadrant green-dark">H</div>
          <div className="logo-quadrant green">A</div>
        </div>
        <span className="logo-text">Atlas</span>
      </div>
      <div className="topbar-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          title={isDark ? "Modo Claro" : "Modo Oscuro"}
          aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        >
          {isDark ? <SunIcon /> : <MoonIcon />}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onLogout}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
        >
          <LogoutIcon />
        </button>
        <button
          type="button"
          className={`user-avatar ${isProfileActive ? 'active' : ''}`}
          onClick={handleProfileClick}
          title="Mi perfil"
          aria-label="Ir a mi perfil"
          aria-current={isProfileActive ? 'page' : undefined}
        >
          {userInitial}
        </button>
      </div>
    </header>
  );
}
