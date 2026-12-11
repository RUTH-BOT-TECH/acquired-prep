import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// PWA: the worker makes the app open with no connection and keeps the
// question packs cached. It never touches API calls.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        // pick up a new worker immediately rather than on next cold start
        reg.addEventListener("updatefound", () => {
          reg.installing?.postMessage({ type: "SKIP_WAITING" });
        });
      })
      .catch(() => undefined);
  });
}
