import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { startUpdateWatcher } from "./lib/appUpdate";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// A phone resumed from the background keeps the old page and never asks for
// the new one. This reloads once when the server has moved to a new build.
if (import.meta.env.PROD) startUpdateWatcher();

// PWA: the worker makes the app open with no connection and keeps the
// question packs cached. It never touches API calls.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      // updateViaCache:'none' is the important part. Without it Chrome is
      // allowed to satisfy the sw.js request from its own HTTP cache, so a
      // browser can keep running a worker from months ago while the server
      // serves a current one. That is exactly how "the site never updates on
      // this Chrome" happens.
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // pick up a new worker immediately rather than on next cold start
        reg.addEventListener("updatefound", () => {
          reg.installing?.postMessage({ type: "SKIP_WAITING" });
        });
        // Ask for a fresh worker on every load, and again when the tab comes
        // back. Cheap: the browser sends If-None-Match and usually gets a 304.
        void reg.update().catch(() => undefined);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") void reg.update().catch(() => undefined);
        });
      })
      .catch(() => undefined);
  });
}
