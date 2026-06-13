// Install window.api (the browser replacement for the Electron preload bridge)
// before importing App, since many renderer modules read window.api at load time.
import "../web/api";
import { createRoot } from "react-dom/client";
import App from "./App";

const container = document.getElementById("root") as HTMLElement;
const root = createRoot(container);
root.render(<App />);
