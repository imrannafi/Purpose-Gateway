import { useEffect, useRef } from 'react';

/**
 * Modal dialog with a backdrop. Clicking the backdrop itself (not the dialog) closes it.
 * The dialog receives focus when it mounts.
 */
export default function Dialog({ id, className = '', backdropClassName = '', labelledBy, onClose, onKeyDown, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div
      className={`merchant-dialog-backdrop ${backdropClassName}`.trim()}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        ref={ref}
        className={`merchant-profile-dialog ${className}`.trim()}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        {children}
      </section>
    </div>
  );
}
