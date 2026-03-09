import { buildReplayResult, demoReport, DEMO_VIDEO_URL } from "../mock/replayData.js";
import { getState } from "../state/store.js";

const taskState = new Map();

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function parseTaskId(url) {
  const match = url.match(/\/api\/v1\/replay\/tasks\/([^/]+)/);
  return match ? match[1] : "";
}

function buildProgressResponse(taskId, pollCount) {
  if (pollCount >= 4) {
    return {
      task_id: taskId,
      status: "completed",
      progress_stage: "completed",
      progress_percent: 100,
      message: "分析完成",
    };
  }

  const steps = [
    ["extracting_frames", 20, "正在抽取关键片段"],
    ["identifying_turns", 45, "正在识别出牌轮次"],
    ["detecting_errors", 65, "正在分析关键失误点"],
    ["generating_report", 85, "正在生成复盘说明"],
  ];
  const [progress_stage, progress_percent, message] = steps[Math.min(pollCount, steps.length - 1)];

  return {
    task_id: taskId,
    status: "processing",
    progress_stage,
    progress_percent,
    message,
  };
}

export async function mockRequest(method, url, body) {
  await wait(500);

  if (method === "POST" && url === "/api/v1/replay/tasks") {
    const taskId = "task_demo_001";
    taskState.set(taskId, { pollCount: 0, fileName: body?.fileName || "demo_upload.mp4" });
    return {
      task_id: taskId,
      status: "queued",
      message: "上传成功，已进入分析队列",
    };
  }

  if (method === "GET" && url === "/api/v1/replay/demo-report") {
    return demoReport;
  }

  if (method === "GET" && /\/api\/v1\/replay\/tasks\/[^/]+$/.test(url)) {
    const taskId = parseTaskId(url);
    const entry = taskState.get(taskId) || { pollCount: 0 };
    const response = buildProgressResponse(taskId, entry.pollCount);
    taskState.set(taskId, { ...entry, pollCount: entry.pollCount + 1 });
    return response;
  }

  if (method === "GET" && /\/api\/v1\/replay\/tasks\/[^/]+\/result$/.test(url)) {
    const taskId = parseTaskId(url);
    const { uploadedVideoObjectUrl } = getState();
    const videoUrl = uploadedVideoObjectUrl || DEMO_VIDEO_URL;
    return buildReplayResult(taskId, videoUrl);
  }

  throw new Error(`Unknown mock endpoint: ${method} ${url}`);
}
