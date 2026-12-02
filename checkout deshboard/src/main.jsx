import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import DemoPayPage from "./demo/DemoPayPage.jsx";
import "./styles/styles.css";
import "./styles/checkout.css";
import "./styles/demo-pay.css";

// /demo-pay/<id> is the demo provider simulator (university showcase); everything else is the hosted checkout.
const isDemoProviderPage = window.location.pathname.startsWith("/demo-pay/");

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isDemoProviderPage ? <DemoPayPage /> : <App />}
  </StrictMode>
);
