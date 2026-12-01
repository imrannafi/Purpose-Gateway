import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/ui/Icon.jsx";
import { usePopoverManager } from "./PopoverContext.jsx";

/**
 * A single dialog instance, like the original #modal. `openModal(title, node)`
 * replaces whatever is showing. Any element with `data-close` closes it.
 * <ModalHost> renders the dialog; it sits inside every other provider so modal
 * content can use all app contexts.
 */
const ModalContext = createContext(null);

const drawerIsOpen = () => {
  const sidebar = document.getElementById("sidebar");
  return Boolean(sidebar && sidebar.classList.contains("is-open"));
};

export function ModalProvider({ children }) {
  const { close: closePop } = usePopoverManager();
  const [modal, setModal] = useState(null); // { id, title, content }
  const lastFocus = useRef(null);
  const modalRef = useRef(null);
  modalRef.current = modal;
  const seq = useRef(0);

  const openModal = useCallback((title, content) => {
    closePop();
    lastFocus.current = document.activeElement;
    document.body.style.overflow = "hidden";
    setModal({ id: ++seq.current, title, content });
  }, [closePop]);

  const closeModal = useCallback(() => {
    setModal(null);
    document.body.style.overflow = drawerIsOpen() ? "hidden" : "";
    const last = lastFocus.current;
    if (last && document.contains(last)) last.focus();
  }, []);

  const isOpen = useCallback(() => Boolean(modalRef.current), []);

  const value = useMemo(() => ({ modal, openModal, closeModal, isOpen }), [modal, openModal, closeModal, isOpen]);
  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}

export const useModal = () => useContext(ModalContext);

export function ModalHost() {
  const { modal, closeModal } = useModal();
  const rootRef = useRef(null);
  const bodyRef = useRef(null);
  const closeBtnRef = useRef(null);

  // Focus the first field/button in the new dialog (or the close button).
  useEffect(() => {
    if (!modal) return;
    const f = bodyRef.current.querySelector("input, select, textarea, button");
    (f || closeBtnRef.current).focus();
  }, [modal && modal.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onClick = (e) => { if (e.target.closest("[data-close]")) closeModal(); };
  const onKeyDown = (e) => {
    if (e.key !== "Tab") return;
    const f = [...rootRef.current.querySelectorAll("button, input, select, textarea, a[href]")].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };

  return (
    <div className="modal" id="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" hidden={!modal} ref={rootRef} onClick={onClick} onKeyDown={onKeyDown}>
      <div className="modal__backdrop" data-close></div>
      <div className="modal__dialog" role="document">
        <div className="modal__head">
          <h2 id="modalTitle">{modal ? modal.title : "Title"}</h2>
          <button className="icon-btn" data-close aria-label="Close" ref={closeBtnRef}><Icon id="i-x" /></button>
        </div>
        <div className="modal__body" id="modalBody" ref={bodyRef}>
          {modal && <ModalContent key={modal.id}>{modal.content}</ModalContent>}
        </div>
      </div>
    </div>
  );
}

const ModalContent = ({ children }) => children;
