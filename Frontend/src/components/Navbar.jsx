import React from 'react';

export default function Navbar({ theme, onToggleTheme }) {
  return (
    <header className="navbar">
      <div className="nav-container">
        <div className="nav-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <div className="brand-icon">
            <i className="fa-solid fa-graduation-cap"></i>
          </div>
          <div className="brand-text">
            <span className="brand-title">
              Scholar<span className="brand-accent">Metrics</span>
            </span>
            <span className="brand-badge">Academic Minor Project</span>
          </div>
        </div>

        <div className="nav-actions">
          <button
            id="themeToggleBtn"
            className="btn-icon"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle Theme"
          >
            <i className={`fa-solid ${theme === 'dark' ? 'fa-moon' : 'fa-sun'}`}></i>
          </button>
        </div>
      </div>
    </header>
  );
}

