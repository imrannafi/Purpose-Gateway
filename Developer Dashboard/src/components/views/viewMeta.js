/**
 * Pages that open in the view modal. `hidden` views can't be reached from links or the URL hash;
 * `locked` views can't be dismissed (Escape, backdrop, close button).
 */
export const VIEW_META = {
  docs: { title: "API Documentation", size: "wide" },
  keys: { title: "API Keys" },
  webhooks: { title: "Webhooks" },
  sdks: { title: "SDK & Libraries" },
  support: { title: "Support Center" },
  account: { title: "Account" },
  settings: { title: "Settings" },
  logout: { title: "Sign out", size: "narrow" },
  signedout: { title: "Signed out", size: "narrow", locked: true, hidden: true }
};

export function isRoutable(name) {
  return Object.prototype.hasOwnProperty.call(VIEW_META, name) && !VIEW_META[name].hidden;
}
