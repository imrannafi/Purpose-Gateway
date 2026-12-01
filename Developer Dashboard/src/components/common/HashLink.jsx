import { usePortal } from "../../context/PortalContext";

/**
 * In-page "#…" link. Scrolls to the matching section, or opens the matching view
 * (Docs, Webhooks, Account…) when the page has no such section or `view` is given.
 */
export default function HashLink({ href, view, isNav, children, ...rest }) {
  const { navigate } = usePortal();
  return (
    <a
      href={href}
      data-view={view}
      onClick={(e) => {
        e.preventDefault();
        navigate(href, { view, isNav });
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
