import { appConfig } from "./app.config.js";

const MODE_KEY = "guandan_replay_api_mode";
const BASE_URL_KEY = "guandan_replay_api_base_url";

function normalizeMode(mode) {
  return mode === "real" ? "real" : "mock";
}

export function getRuntimeConfig() {
  const mode = normalizeMode(window.localStorage.getItem(MODE_KEY) || appConfig.apiMode);
  const baseUrl = (window.localStorage.getItem(BASE_URL_KEY) || appConfig.apiBaseUrl || "").trim();
  return {
    ...appConfig,
    apiMode: mode,
    apiBaseUrl: baseUrl,
  };
}

export function setRuntimeApiMode(mode) {
  window.localStorage.setItem(MODE_KEY, normalizeMode(mode));
}

export function setRuntimeApiBaseUrl(baseUrl) {
  window.localStorage.setItem(BASE_URL_KEY, (baseUrl || "").trim());
}

export function resetRuntimeApiConfig() {
  window.localStorage.removeItem(MODE_KEY);
  window.localStorage.removeItem(BASE_URL_KEY);
}
