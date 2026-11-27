import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

declare global {
  interface Window {
    __applyPwaUpdate?: () => Promise<void>;
  }
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.__applyPwaUpdate = () => updateSW(true);
    window.dispatchEvent(new CustomEvent("wa:sw-update-available"));
  },
  onOfflineReady() {
    window.dispatchEvent(new CustomEvent("wa:sw-offline-ready"));
  },
});

createRoot(document.getElementById("root")!).render(<App />);
