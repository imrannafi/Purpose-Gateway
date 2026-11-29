import DocsView from "./DocsView";
import KeysView from "./KeysView";
import WebhooksView from "./WebhooksView";
import SdksView from "./SdksView";
import SupportView from "./SupportView";
import AccountView from "./AccountView";
import SettingsView from "./SettingsView";
import { LogoutView, SignedOutView } from "./SessionViews";

/** View name → component. Titles, sizes and lock state live in viewMeta.js. */
export const VIEWS = {
  docs: DocsView,
  keys: KeysView,
  webhooks: WebhooksView,
  sdks: SdksView,
  support: SupportView,
  account: AccountView,
  settings: SettingsView,
  logout: LogoutView,
  signedout: SignedOutView
};
