import Icon from "./Icon";

/** Dialog shell shared by the tutorial and view modals. Clicking the backdrop calls onClose. */
export default function Modal({
  id, open, title, titleId, boxId, boxClassName = "modal__box",
  onClose, closeId, closeRef, closeHidden, children
}) {
  return (
    <div
      className="modal"
      id={id}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      hidden={!open}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={boxClassName} id={boxId}>
        <header className="modal__head">
          <h3 id={titleId}>{title}</h3>
          <button className="icon-btn icon-btn--ghost-dark" id={closeId} ref={closeRef} data-close="" aria-label="Close" hidden={closeHidden} onClick={onClose}>
            <Icon id="i-x" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
