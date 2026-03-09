import { getRuntimeConfig } from "../config/runtime.config.js";

function buildUrl(path) {
  if (/^https?:\/\//.test(path)) {
    return path;
  }
  const runtime = getRuntimeConfig();
  const base = runtime.apiBaseUrl.replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export async function httpRequest(path, options = {}) {
  const runtime = getRuntimeConfig();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), runtime.requestTimeoutMs);
  const headers = new Headers(options.headers || {});
  const init = {
    method: options.method || "GET",
    headers,
    body: options.body,
    signal: controller.signal,
  };

  if (options.json && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(options.json);
  }

  try {
    const response = await fetch(buildUrl(path), init);
    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const message = typeof payload === "string"
        ? payload
        : payload?.message || `HTTP ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }

    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("请求超时，请检查后端服务是否可用");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
