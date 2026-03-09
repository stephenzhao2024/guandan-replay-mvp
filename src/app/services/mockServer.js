import { buildExportSummary, buildIntermediateAnalysis, buildReplayResult, demoReport, DEMO_VIDEO_URL } from "../mocks/replayReport.js";
import { getState } from "../store/sessionStore.js";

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
      message: "分析完成，正在装配复盘报告",
    };
  }

  const steps = [
    ["extracting_frames", 20, "正在拆解录屏关键片段"],
    ["identifying_turns", 46, "正在识别对局轮次与牌权流转"],
    ["detecting_errors", 68, "正在提炼关键失误点"],
    ["generating_report", 88, "正在生成教练讲解卡片"],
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

function buildRuntimeStatus() {
  return {
    mode: "mock",
    ffmpeg: {
      available: false,
      command: "",
      note: "Mock 模式不依赖 ffmpeg",
    },
    tesseract: {
      available: false,
      command: "",
      note: "Mock 模式不依赖 tesseract",
    },
    config: {
      pipeline: "mock://processors/config/pipeline.config.json",
      rulesCatalog: "mock://processors/config/rules.catalog.json",
    },
  };
}

function buildTaskLog(taskId) {
  return {
    task_id: taskId,
    exists: true,
    log_path: `mock://logs/${taskId}.log`,
    tail: [
      "[extracting_frames] Mock 模式生成模板抽帧数据",
      "[identifying_turns] Mock 模式生成模板 OCR 数据",
      "[detecting_errors] Mock 模式按规则表返回候选失误点",
      "[generating_report] Mock 模式组装报告输入",
      "[completed] Mock 模式装配最终结果",
    ],
  };
}

export async function mockRequest(method, url, body) {
  await wait(420);

  if (method === "POST" && url === "/api/v1/replay/tasks") {
    const taskId = `task_demo_${String(Date.now()).slice(-6)}`;
    taskState.set(taskId, {
      pollCount: 0,
      fileName: body?.fileName || body?.get?.("file")?.name || "demo_upload.mp4",
      durationSec: Number(body?.durationSec || body?.get?.("duration_sec") || 252),
      size: Number(body?.size || body?.get?.("size") || 10485760),
    });
    return {
      task_id: taskId,
      status: "queued",
      message: "上传成功，已进入分析队列",
    };
  }

  if (method === "GET" && url === "/api/v1/replay/runtime") {
    return buildRuntimeStatus();
  }

  if (method === "GET" && url === "/api/v1/replay/demo-report") {
    return demoReport;
  }

  if (method === "GET" && /\/api\/v1\/replay\/tasks\/[^/]+\/analysis$/.test(url)) {
    const taskId = parseTaskId(url);
    const entry = taskState.get(taskId) || {};
    return buildIntermediateAnalysis(taskId, {
      file_name: entry.fileName || "demo_upload.mp4",
      duration_sec: entry.durationSec || 252,
      size: entry.size || 10485760,
      uploaded_file_path: `mock://uploads/${entry.fileName || "demo_upload.mp4"}`,
    });
  }

  if (method === "GET" && /\/api\/v1\/replay\/tasks\/[^/]+\/log$/.test(url)) {
    return buildTaskLog(parseTaskId(url));
  }

  if (method === "GET" && /\/api\/v1\/replay\/tasks\/[^/]+\/export-summary$/.test(url)) {
    return buildExportSummary(parseTaskId(url));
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
    const { uploadedVideoObjectUrl, uploadedVideo } = getState();
    const videoUrl = uploadedVideoObjectUrl || DEMO_VIDEO_URL;
    const result = buildReplayResult(taskId, videoUrl);
    if (uploadedVideo?.name) {
      result.video.source_name = uploadedVideo.name;
      result.video.duration_sec = uploadedVideo.durationSec || result.video.duration_sec;
    }
    return result;
  }

  throw new Error(`Unknown mock endpoint: ${method} ${url}`);
}
