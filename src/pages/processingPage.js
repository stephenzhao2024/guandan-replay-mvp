import { getReplayTaskStatus } from "../api/replayApi.js";
import { navigate } from "../router.js";
import { getState } from "../state/store.js";

const stageLabelMap = {
  extracting_frames: "正在抽取关键片段",
  identifying_turns: "正在识别出牌轮次",
  detecting_errors: "正在分析关键失误点",
  generating_report: "正在生成复盘说明",
  completed: "分析完成",
};

export function processingPage(container) {
  const { currentTaskId } = getState();

  if (!currentTaskId) {
    navigate("#/upload");
    return;
  }

  container.innerHTML = `
    <section class="shell page processing-page">
      <div class="page-head">
        <span class="eyebrow">Step 2</span>
        <h1>分析中</h1>
        <p>当前先用 mock 状态轮询模拟算法处理过程，完成后自动进入复盘结果。</p>
      </div>

      <section class="card processing-card">
        <div class="spinner"></div>
        <h2 id="progress-stage">正在进入分析队列</h2>
        <div class="progress-bar">
          <div id="progress-fill" class="progress-fill" style="width: 10%;"></div>
        </div>
        <p id="progress-message">任务已创建，稍后开始分析。</p>
        <p class="processing-tip">请不要关闭页面，结果页会自动高亮首条关键失误点。</p>
      </section>
    </section>
  `;

  const stage = container.querySelector("#progress-stage");
  const fill = container.querySelector("#progress-fill");
  const message = container.querySelector("#progress-message");
  let timerId = 0;

  async function poll() {
    try {
      const response = await getReplayTaskStatus(currentTaskId);
      stage.textContent = stageLabelMap[response.progress_stage] || response.progress_stage;
      fill.style.width = `${response.progress_percent}%`;
      message.textContent = response.message;

      if (response.status === "completed") {
        window.clearTimeout(timerId);
        navigate("#/result");
        return;
      }

      if (response.status === "failed") {
        window.clearTimeout(timerId);
        stage.textContent = "分析失败";
        message.textContent = response.message || "请返回上传页重新提交。";
        return;
      }

      timerId = window.setTimeout(poll, 900);
    } catch (error) {
      stage.textContent = "状态查询失败";
      message.textContent = error.message;
    }
  }

  poll();
}
