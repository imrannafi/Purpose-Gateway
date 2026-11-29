import { useEffect, useRef } from "react";
import Modal from "../common/Modal";
import { VIEWS } from "../views/registry";
import { VIEW_META } from "../views/viewMeta";
import { usePortal } from "../../context/PortalContext";

/** Hosts Docs, Keys, Webhooks, SDKs, Support, Account, Settings and Sign out. */
export default function ViewModal() {
  const { view, closeView } = usePortal();
  const bodyRef = useRef(null);
  const closeRef = useRef(null);
  const meta = view ? VIEW_META[view.name] : null;
  const ViewComponent = view ? VIEWS[view.name] : null;

  // Each open starts at the top; focus the close button (locked views focus their own action).
  useEffect(() => {
    if (!view) return;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (!meta.locked && closeRef.current) closeRef.current.focus();
  }, [view, meta]);

  useEffect(() => {
    if (!view) return undefined;
    const onKey = (e) => { if (e.key === "Escape") closeView(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [view, closeView]);

  return (
    <Modal
      id="viewModal"
      open={!!view}
      titleId="viewTitle"
      title={meta ? meta.title : ""}
      boxId="viewBox"
      boxClassName={"modal__box modal__box--view" + (meta && meta.size ? " modal__box--" + meta.size : "")}
      onClose={closeView}
      closeId="viewClose"
      closeRef={closeRef}
      closeHidden={!!(meta && meta.locked)}
    >
      <div className="modal__body" id="viewBody" ref={bodyRef}>
        {ViewComponent && <ViewComponent key={view.seq} arg={view.arg} bodyRef={bodyRef} />}
      </div>
    </Modal>
  );
}
