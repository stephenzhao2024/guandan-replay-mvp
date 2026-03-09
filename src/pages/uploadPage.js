import { createReplayTask } from "../api/replayApi.js";
import { navigate } from "../router.js";
import { getState, resetUpload, setState } from "../state/store.js";

function formatBytes(bytes) {
  if (!bytes) {
    return "0 MB";
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return "--:--";
  }
  const min = String(Math.floor(seconds / 60)).padStart(2, "0");
  const sec = String(Math.floor(seconds % 60)).padStart(2, "0");
  return `${min}:${sec}`;
}

export function uploadPage(container) {
  const { uploadedVideo } = getState();

  container.innerHTML = `
    <section class="shell page">
      <div class="page-head">
        <span class="eyebrow">Step 1</span>
        <h1>上传对局录屏</h1>
        <p>先选择一段本地视频，本轮只做演示，不会真正上传到服务器。</p>
      </div>

      <div class="upload-grid">
        <section class="card">
          <div class="section-title">
            <h2>视频选择</h2>
            <span>支持本地文件</span>
          </div>
          <label class="file-picker">
            <input id="video-input" type="file" accept="video/*">
            <span>选择视频文件</span>
          </label>
          <p class="upload-note">建议选择 2 到 5 分钟的对局录屏，用于演示复盘流程。</p>
        </section>

        <section class="card">
          <div class="section-title">
            <h2>视频信息</h2>
            <span>自动读取</span>
          </div>
          <div id="video-info" class="video-info"></div>
          <div class="upload-actions">
            <button id="start-analysis" class="button primary" ${uploadedVideo ? "" : "disabled"}>开始分析</button>
            <button id="reset-video" class="button ghost">重新选择视频</button>
          </div>
          <p id="upload-status" class="inline-status"></p>
        </section>
      </div>
    </section>
  `;

  const fileInput = container.querySelector("#video-input");
  const info = container.querySelector("#video-info");
  const startButton = container.querySelector("#start-analysis");
  const resetButton = container.querySelector("#reset-video");
  const status = container.querySelector("#upload-status");

  function renderInfo() {
    const { uploadedVideo: currentVideo } = getState();
    info.innerHTML = currentVideo
      ? `
        <div class="info-row"><span>文件名</span><strong>${currentVideo.name}</strong></div>
        <div class="info-row"><span>时长</span><strong>${formatDuration(currentVideo.durationSec)}</strong></div>
        <div class="info-row"><span>大小</span><strong>${formatBytes(currentVideo.size)}</strong></div>
      `
      : `<p class="empty-state">尚未选择视频文件。</p>`;
    startButton.disabled = !currentVideo;
  }

  renderInfo();

  fileInput.addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    if (!file) {
      return;
    }

    status.textContent = "正在读取视频信息...";
    resetUpload();
    const objectUrl = URL.createObjectURL(file);
    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";
    tempVideo.src = objectUrl;

    await new Promise((resolve) => {
      tempVideo.onloadedmetadata = resolve;
      tempVideo.onerror = resolve;
    });

    setState({
      uploadedVideo: {
        name: file.name,
        size: file.size,
        type: file.type || "video/mp4",
        durationSec: Number.isFinite(tempVideo.duration) ? tempVideo.duration : 0,
      },
      uploadedVideoObjectUrl: objectUrl,
      latestResult: null,
      currentTaskId: "",
    });

    renderInfo();
    status.textContent = "视频已就绪，可以开始分析。";
  });

  startButton.addEventListener("click", async () => {
    const { uploadedVideo: currentVideo } = getState();
    if (!currentVideo) {
      return;
    }
    startButton.disabled = true;
    status.textContent = "正在创建分析任务...";

    try {
      const response = await createReplayTask({
        fileName: currentVideo.name,
        durationSec: currentVideo.durationSec,
        size: currentVideo.size,
      });
      setState({ currentTaskId: response.task_id });
      navigate("#/processing");
    } catch (error) {
      startButton.disabled = false;
      status.textContent = `创建任务失败：${error.message}`;
    }
  });

  resetButton.addEventListener("click", () => {
    fileInput.value = "";
    resetUpload();
    renderInfo();
    status.textContent = "已清空当前选择。";
  });
}
