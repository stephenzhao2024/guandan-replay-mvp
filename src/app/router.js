import { routes } from "./config/routes.js";
import { homePage } from "./pages/home/index.js";

export function navigate(hash) {
  window.location.hash = hash;
}

export function renderApp() {
  const app = document.getElementById("app");
  const route = window.location.hash || "#/";
  const render = routes[route] || homePage;
  app.innerHTML = "";
  render(app);
}
