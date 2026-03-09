import { mockRequest } from "./mockServer.js";

export function createReplayTask(fileMeta) {
  return mockRequest("POST", "/api/v1/replay/tasks", fileMeta);
}

export function getReplayTaskStatus(taskId) {
  return mockRequest("GET", `/api/v1/replay/tasks/${taskId}`);
}

export function getReplayTaskResult(taskId) {
  return mockRequest("GET", `/api/v1/replay/tasks/${taskId}/result`);
}

export function getDemoReport() {
  return mockRequest("GET", "/api/v1/replay/demo-report");
}
