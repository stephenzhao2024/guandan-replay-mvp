import { resetRuntimeApiConfig, setRuntimeApiBaseUrl, setRuntimeApiMode } from "../../config/runtime.config.js";
import { clearTaskHistory, resetSessionState, setState } from "../../store/sessionStore.js";

export function renderDemoControlCard(runtime, state, options = {}) {
  const { statusId = "control-status" } = options;

  return `
    <section class="panel-card control-panel-card">
      <div class="panel-head"><h2>演示控制台</h2><span>一键切换</span></div>
      <div class="control-grid">
        <article>
          <span>接口模式</span>
          <p>当前：${runtime.mode === "real" ? `REAL API · ${runtime.baseUrl}` : "MOCK API"}</p>
          <div class="chip-row">
            <button class="button ghost demo-control-btn ${runtime.mode === "mock" ? "active" : ""}" data-action="set-mode" data-value="mock">Mock</button>
            <button class="button ghost demo-control-btn ${runtime.mode === "real" ? "active" : ""}" data-action="set-mode" data-value="real">Real</button>
          </div>
        </article>
        <article>
          <span>演示分支</span>
          <p>当前：${state.uploadScenario === "failure" ? "失败态演示" : "成功态演示"}</p>
          <div class="chip-row">
            <button class="button ghost demo-control-btn ${state.uploadScenario === "success" ? "active" : ""}" data-action="set-scenario" data-value="success">成功态</button>
            <button class="button ghost demo-control-btn ${state.uploadScenario === "failure" ? "active" : ""}" data-action="set-scenario" data-value="failure">失败态</button>
          </div>
        </article>
        <article>
          <span>会话状态</span>
          <p>${state.currentTaskId ? `当前任务：${state.currentTaskId}` : "当前没有进行中的任务"}</p>
          <div class="chip-row">
            <button class="button ghost demo-control-btn" data-action="clear-session">清空会话</button>
            <button class="button ghost demo-control-btn" data-action="clear-history">只清历史</button>
            <button class="button ghost demo-control-btn" data-action="reset-runtime">重置接口配置</button>
          </div>
        </article>
      </div>
      <p id="${statusId}" class="helper-text">控制台用于快速准备演示，不需要再打开浏览器控制台切模式。</p>
    </section>
  `;
}

export function bindDemoControlActions(container, options = {}) {
  const { statusId = "control-status" } = options;
  const status = container.querySelector(`#${statusId}`);
  const controls = Array.from(container.querySelectorAll(".demo-control-btn"));

  for (const button of controls) {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      const value = button.dataset.value || "";

      if (action === "set-mode") {
        if (value === "real") {
          setRuntimeApiMode("real");
          setRuntimeApiBaseUrl("http://localhost:3000");
          if (status) status.textContent = "已切到 REAL API，并默认指向 http://localhost:3000。正在刷新页面。";
        } else {
          setRuntimeApiMode("mock");
          if (status) status.textContent = "已切到 MOCK API。正在刷新页面。";
        }
        window.setTimeout(() => window.location.reload(), 250);
        return;
      }

      if (action === "set-scenario") {
        setState({ uploadScenario: value === "failure" ? "failure" : "success" });
        if (status) status.textContent = value === "failure" ? "已切到失败态演示。下一次上传会稳定走 failed 分支。" : "已切到成功态演示。下一次上传会走正常结果链路。";
        window.setTimeout(() => window.location.reload(), 250);
        return;
      }

      if (action === "clear-session") {
        resetSessionState();
        if (status) status.textContent = "已清空当前会话状态。正在刷新页面。";
        window.setTimeout(() => window.location.reload(), 250);
        return;
      }

      if (action === "clear-history") {
        clearTaskHistory();
        if (status) status.textContent = "已清空任务历史，当前会话和接口模式保持不变。";
        window.setTimeout(() => window.location.reload(), 250);
        return;
      }

      if (action === "reset-runtime") {
        resetRuntimeApiConfig();
        if (status) status.textContent = "已清空接口模式覆盖，正在恢复默认配置。";
        window.setTimeout(() => window.location.reload(), 250);
      }
    });
  }
}
