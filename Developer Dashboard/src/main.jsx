import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import App from "./App";
import AuthGate from "./components/auth/AuthGate";
import "./styles/styles.css";

const root = createRoot(document.getElementById("root"));

// Render the first frame synchronously so the page exists before the browser
// restores the scroll position on reload (as it did with the static HTML).
flushSync(() => {
  root.render(
    <StrictMode>
      <AuthGate>
        <App />
      </AuthGate>
    </StrictMode>
  );
});
