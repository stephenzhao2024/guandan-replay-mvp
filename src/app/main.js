import { renderApp } from "./router.js";

window.addEventListener("hashchange", renderApp);
window.addEventListener("DOMContentLoaded", renderApp);
