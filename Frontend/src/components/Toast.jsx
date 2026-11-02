import React from 'react';

export default function Toast({ toasts = [] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" id="toastContainer">
      {toasts.map((toast) => {
        let icon = 'fa-circle-info';
        if (toast.type === 'success') icon = 'fa-circle-check';
        if (toast.type === 'error') icon = 'fa-circle-exclamation';

        return (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <i className={`fa-solid ${icon}`}></i>
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}

