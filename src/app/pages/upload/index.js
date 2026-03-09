import { renderRuntimeStatusCard } from "../../components/runtime/runtimeStatusCard.js";
import { createReplayTask, getApiRuntimeInfo, getReplayRuntimeStatus } from "../../services/replayService.js";
import { navigate } from "../../router.js";
import { getState, resetUpload, setState, upsertTaskHistory } from "../../store/sessionStore.js";
import { formatBytes, formatClock } from "../../utils/format.js";
import { renderAppFrame } from "../../components/common/appFrame.js";

export async function uploadPage(container) {
  const { uploadedVideo, latestRuntimeStatus, uploadScenario } = getState();
  const runtime = getApiRuntimeInfo();
  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width">
      <div class="page-heading">
        <span class="hero-chip">Step 1</span>
        <h1>上传对局录屏</h1>
        <p>当前页面已经具备真实接口接法。现在运行模式为 ${runtime.mode === "real" ? "真实后端" : "Mock 演示"}。</p>
      </div>

      ${renderRuntimeStatusCard(latestRuntimeStatus, { title: "上传前检查", subtitle: runtime.mode === "real" ? "REAL API" : "MOCK API", compact: true })}

      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>输入与分支说明</span></div>
        <div class="narrative-grid">
          <article><span>成功态演示</span><p>上传一段正常录屏，进入分析中页，展示完整复盘报告。</p></article>
          <article><span>失败态演示</span><p>直接切到“失败态演示”，系统会在提交时自动带上失败标记，不需要你手动改文件名。</p></article>
          <article><span>当前重点</span><p>这里不是强调识别准确率，而是强调输入信息读取、任务创建和后续状态流转稳定。</p></article>
        </div>
      </section>

      <section class="upload-intro panel-card">
        <div class="upload-intro-grid">
          <article>
            <span class="section-kicker">推荐素材</span>
            <p>1 到 5 分钟的掼蛋录屏，最好包含中盘博弈和残局收尾阶段。</p>
          </article>
          <article>
            <span class="section-kicker">接口模式</span>
            <p>${runtime.mode === "real" ? `当前会提交到 ${runtime.baseUrl}` : "当前仍使用本地 mock 返回，切换配置后可接真实后端。"}</p>
          </article>
        </div>
      </section>

      <div class="two-col-grid">
        <section class="panel-card">
          <div class="panel-head"><h2>视频选择</h2><span>本地录屏</span></div>
          <label class="upload-dropzone">
            <input id="video-input" type="file" accept="video/*">
            <strong>选择视频文件</strong>
            <span>建议选择 mp4，确保能被浏览器直接播放</span>
          </label>
          <section class="scenario-card">
            <div class="panel-head"><h2>演示模式</h2><span>提交流程切换</span></div>
            <div class="scenario-grid">
              <label class="scenario-option ${uploadScenario === "success" ? "active" : ""}">
                <input type="radio" name="upload-scenario" value="success" ${uploadScenario === "success" ? "checked" : ""}>
                <strong>成功态演示</strong>
                <p>正常创建任务，进入成功结果页。</p>
              </label>
              <label class="scenario-option ${uploadScenario === "failure" ? "active" : ""}">
                <input type="radio" name="upload-scenario" value="failure" ${uploadScenario === "failure" ? "checked" : ""}>
                <strong>失败态演示</strong>
                <p>自动附带失败标记，稳定进入 failed 并展示恢复建议。</p>
              </label>
            </div>
          </section>
          <div class="checklist-card">
            <div class="check-item"><span></span><p>真实模式下会用 FormData 上传原始视频文件</p></div>
            <div class="check-item"><span></span><p>Mock 模式下仍只模拟任务创建与结果返回</p></div>
            <div class="check-item"><span></span><p>若视频较短，结果页会自动用演示映射跳转</p></div>
            <div class="check-item"><span></span><p>失败态演示现在可直接通过页面模式切换触发，不必手改文件名</p></div>
          </div>
        </section>
        <section class="panel-card">
          <div class="panel-head"><h2>视频信息</h2><span>自动读取</span></div>
          <div id="video-info"></div>
          <div class="status-card">
            <span class="section-kicker">上传说明</span>
            <p>点击“开始分析”后，会调用创建任务接口；真实模式下提交视频文件，成功后进入任务轮询。</p>
          </div>
          <div class="status-card scenario-summary-card">
            <span class="section-kicker">当前演示模式</span>
            <p id="scenario-summary">${uploadScenario === "failure" ? "当前将触发失败态演示：创建任务后会稳定返回 failed，并展示失败日志与恢复建议。" : "当前将走成功态演示：创建任务后会进入分析中页，并最终进入复盘结果页。"}</p>
          </div>
          <div class="hero-actions compact-actions">
            <button id="start-analysis" class="button primary" ${uploadedVideo ? "" : "disabled"}>开始分析</button>
            <button id="reset-video" class="button ghost">重新选择视频</button>
          </div>
          <p id="upload-status" class="helper-text"></p>
        </section>
      </div>
    </section>
  `);

  try {
    const runtimeStatus = await getReplayRuntimeStatus();
    setState({ latestRuntimeStatus: runtimeStatus });
    const cards = container.querySelectorAll(".runtime-card");
    if (cards[0]) {
      cards[0].outerHTML = renderRuntimeStatusCard(runtimeStatus, {
        title: "上传前检查",
        subtitle: runtime.mode === "real" ? "REAL API" : "MOCK API",
        compact: true,
      });
    }
  } catch {}

  const input = container.querySelector("#video-input");
  const info = container.querySelector("#video-info");
  const status = container.querySelector("#upload-status");
  const startButton = container.querySelector("#start-analysis");
  const summary = container.querySelector("#scenario-summary");
  const scenarioInputs = Array.from(container.querySelectorAll('input[name="upload-scenario"]'));

  function renderScenario() {
    const state = getState();
    const mode = state.uploadScenario || "success";
    for (const input of scenarioInputs) {
      const card = input.closest(".scenario-option");
      const active = input.value === mode;
      input.checked = active;
      if (card) {
        card.classList.toggle("active", active);
      }
    }
    if (summary) {
      summary.textContent = mode === "failure"
        ? "当前将触发失败态演示：创建任务后会稳定返回 failed，并展示失败日志与恢复建议。"
        : "当前将走成功态演示：创建任务后会进入分析中页，并最终进入复盘结果页。";
    }
  }

  function renderInfo() {
    const state = getState();
    const modeLabel = (state.uploadScenario || "success") === "failure" ? "失败态演示" : "成功态演示";
    if (!state.uploadedVideo) {
      info.innerHTML = `
        <div class="empty-state-card">
          <strong>还没有视频</strong>
          <p>先从上方选择一段本地录屏，读取信息后才能创建分析任务。</p>
        </div>
      `;
      startButton.disabled = true;
      return;
    }
    info.innerHTML = `
      <div class="info-line"><span>文件名</span><strong>${state.uploadedVideo.name}</strong></div>
      <div class="info-line"><span>时长</span><strong>${formatClock(state.uploadedVideo.durationSec)}</strong></div>
      <div class="info-line"><span>大小</span><strong>${formatBytes(state.uploadedVideo.size)}</strong></div>
      <div class="info-line"><span>上传方式</span><strong>${runtime.mode === "real" ? "FormData 文件上传" : "Mock 任务创建"}</strong></div>
      <div class="info-line"><span>演示模式</span><strong>${modeLabel}</strong></div>
    `;
    startButton.disabled = false;
  }

  renderScenario();
  renderInfo();

  for (const scenarioInput of scenarioInputs) {
    scenarioInput.addEventListener("change", () => {
      setState({ uploadScenario: scenarioInput.value });
      renderScenario();
      renderInfo();
      status.textContent = scenarioInput.value === "failure"
        ? "已切到失败态演示，提交时会自动附带失败标记。"
        : "已切到成功态演示。";
    });
  }

  input.addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    if (!file) return;
    if (!(file.type || "").startsWith("video/")) {
      status.textContent = "请选择视频文件。";
      input.value = "";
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
      uploadedVideoFile: file,
      uploadedVideoObjectUrl: objectUrl,
      latestResult: null,
      latestAnalysis: null,
      latestTaskLog: null,
      currentTaskId: "",
    });
    renderInfo();
    status.textContent = "视频已就绪，可以开始分析。";
  });

  container.querySelector("#reset-video").addEventListener("click", () => {
    input.value = "";
    resetUpload();
    renderInfo();
    status.textContent = "已清空当前选择。";
  });

  startButton.addEventListener("click", async () => {
    const state = getState();
    if (!state.uploadedVideo) {
      status.textContent = "请先选择视频文件。";
      return;
    }
    const simulateFailure = state.uploadScenario === "failure";
    startButton.disabled = true;
    status.textContent = runtime.mode === "real"
      ? (simulateFailure ? "正在上传视频并创建失败态演示任务..." : "正在上传视频并创建任务...")
      : (simulateFailure ? "正在创建失败态演示任务..." : "正在创建分析任务...");
    try {
      const response = await createReplayTask({
        file: state.uploadedVideoFile,
        fileName: state.uploadedVideo.name,
        durationSec: state.uploadedVideo.durationSec,
        size: state.uploadedVideo.size,
        simulateFailure,
      });
      setState({ currentTaskId: response.task_id, latestTaskLog: null });
      upsertTaskHistory({
        taskId: response.task_id,
        status: "queued",
        scenario: simulateFailure ? "failure" : "success",
        videoName: state.uploadedVideo.name,
        route: "#/processing",
        createdAt: new Date().toISOString(),
      });
      navigate("#/processing");
    } catch (error) {
      startButton.disabled = false;
      status.textContent = `创建任务失败：${error.message}`;
    }
  });
}
