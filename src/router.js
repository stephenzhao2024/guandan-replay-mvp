import { homePage } from "./pages/homePage.js";
import { uploadPage } from "./pages/uploadPage.js";
import { processingPage } from "./pages/processingPage.js";
import { resultPage } from "./pages/resultPage.js";
import { demoPage } from "./pages/demoPage.js";

const routes = {
  "": homePage,
  "#/": homePage,
  "#/upload": uploadPage,
  "#/processing": processingPage,
  "#/result": resultPage,
  "#/demo": demoPage,
};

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
