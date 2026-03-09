import { getRuntimeConfig } from "../config/runtime.config.js";
import { mockRequest } from "./mockServer.js";
import { httpRequest } from "./httpClient.js";

function isMockMode() {
  return getRuntimeConfig().apiMode !== "real";
}

async function request(method, path, options = {}) {
  if (isMockMode()) {
    return mockRequest(method, path, options.body || options.json || null);
  }

  return httpRequest(path, {
    method,
    body: options.body,
    json: options.json,
    headers: options.headers,
  });
}

export function createReplayTask(payload) {
  if (payload?.file instanceof File) {
    const formData = new FormData();
    formData.append("file", payload.file);
    if (payload.fileName) {
      formData.append("file_name", payload.fileName);
    }
    if (payload.durationSec) {
      formData.append("duration_sec", String(payload.durationSec));
    }
    if (payload.size) {
      formData.append("size", String(payload.size));
    }
    if (payload.simulateFailure) {
      formData.append("simulate_failure", "true");
    }
    return request("POST", "/api/v1/replay/tasks", { body: formData });
  }

  return request("POST", "/api/v1/replay/tasks", { json: payload });
}

export function getReplayTaskStatus(taskId) {
  return request("GET", `/api/v1/replay/tasks/${taskId}`);
}

export function getReplayTaskResult(taskId) {
  return request("GET", `/api/v1/replay/tasks/${taskId}/result`);
}

export function getReplayTaskAnalysis(taskId) {
  return request("GET", `/api/v1/replay/tasks/${taskId}/analysis`);
}

export function getReplayTaskLog(taskId) {
  return request("GET", `/api/v1/replay/tasks/${taskId}/log`);
}

export function getReplayTaskExportSummary(taskId) {
  return request("GET", `/api/v1/replay/tasks/${taskId}/export-summary`);
}

export function getReplayRuntimeStatus() {
  return request("GET", "/api/v1/replay/runtime");
}

export function getDemoReport() {
  return request("GET", "/api/v1/replay/demo-report");
}

export function getApiRuntimeInfo() {
  const runtime = getRuntimeConfig();
  return {
    mode: runtime.apiMode,
    baseUrl: runtime.apiBaseUrl,
  };
}
