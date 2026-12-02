import { createRoot } from "react-dom/client";
import "./styles/styles.css";
import App from "./App.jsx";
import AuthGate from "./components/auth/AuthGate.jsx";

createRoot(document.getElementById("root")).render(<AuthGate><App /></AuthGate>);
