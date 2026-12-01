import { useApp } from '../../context/AppContext.jsx';

export default function Toast() {
  const { toastState } = useApp();
  return <div className="toast" id="toast" role="status" aria-live="polite" hidden={!toastState.visible}>{toastState.message}</div>;
}
