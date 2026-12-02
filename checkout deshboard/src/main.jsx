import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import DemoPayPage from "./demo/DemoPayPage.jsx";
import GroupSharePage from "./group/GroupSharePage.jsx";
import "./styles/styles.css";
import "./styles/checkout.css";
import "./styles/demo-pay.css";

// /demo-pay/<id>: demo provider simulator (university showcase)
// /group/<token>: a friend's share of a group payment
// everything else: the hosted checkout
const p = window.location.pathname;
const Page = p.startsWith("/demo-pay/") ? DemoPayPage : p.startsWith("/group/") ? GroupSharePage : App;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Page />
  </StrictMode>
);
