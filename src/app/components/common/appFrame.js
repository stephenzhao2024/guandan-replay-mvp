import { appConfig } from "../../config/app.config.js";
import { getApiRuntimeInfo } from "../../services/replayService.js";
import { getState } from "../../store/sessionStore.js";

function getNarrativeHint() {
  const route = window.location.hash || "#/";

  if (route.startsWith("#/upload")) {
    return {
      kicker: "输入页",
      text: "这里重点讲输入素材和三条分支：成功态、失败态、示例态分别怎么进入。",
    };
  }

  if (route.startsWith("#/processing")) {
    return {
      kicker: "处理中",
      text: "这里重点讲任务状态、处理器链和实时日志，证明系统不是静态播片。",
    };
  }

  if (route.startsWith("#/result")) {
    return {
      kicker: "成功态",
      text: "这里收口价值闭环：视频回看、关键失误、教练讲解和处理依据一起展示。",
    };
  }

  if (route.startsWith("#/demo")) {
    return {
      kicker: "示例态",
      text: "这里用于不依赖任务状态的稳定演示，适合临场快速展示标准汇报效果。",
    };
  }

  if (route.startsWith("#/about")) {
    return {
      kicker: "说明页",
      text: "这里统一解释当前能力边界、运行时状态，以及成功态与失败态怎么演示。",
    };
  }

  return {
    kicker: "开场页",
    text: "这里先讲产品目标，再顺着上传、分析中、结果页把整条复盘链路带出来。",
  };
}

function getQuickActions() {
  const route = window.location.hash || "#/";
  const state = getState();
  const actions = [
    { href: "#/", label: "首页" },
    { href: "#/upload", label: "上传" },
  ];

  if (state.currentTaskId) {
    actions.push({ href: "#/processing", label: "处理中" });
  }

  if (state.latestResult || route.startsWith("#/result")) {
    actions.push({ href: "#/result", label: "结果" });
  }

  actions.push({ href: "#/demo", label: "示例" });

  return actions
    .filter((action, index, list) => list.findIndex((item) => item.href === action.href) === index)
    .slice(0, 5)
    .map((action) => ({
      ...action,
      active: route === action.href,
    }));
}

function renderQuickActionBar() {
  const actions = getQuickActions();
  const state = getState();
  const route = window.location.hash || "#/";
  const scenario = route.startsWith("#/demo")
    ? "示例态"
    : state.uploadScenario === "failure"
      ? "失败态"
      : "成功态";
  const taskText = state.currentTaskId ? `任务 ${state.currentTaskId}` : "当前无任务";

  return `
    <footer class="quick-action-bar shell-width">
      <div class="quick-action-meta">
        <span>${scenario}</span>
        <p>${taskText}</p>
      </div>
      <div class="quick-action-grid">
        ${actions.map((action) => `<a class="quick-action-link ${action.active ? "active" : ""}" href="${action.href}">${action.label}</a>`).join("")}
      </div>
    </footer>
  `;
}

export function renderAppFrame(content) {
  const runtime = getApiRuntimeInfo();
  const hint = getNarrativeHint();

  return `
    <div class="demo-stage">
      <div class="device-caption">
        <span>Mobile Demo</span>
        <strong>${appConfig.brandName}</strong>
      </div>
      <div class="phone-frame">
        <div class="phone-notch"></div>
        <div class="phone-screen">
          <header class="topbar shell-width">
            <a class="brandmark" href="#/">
              <span class="brandmark-badge">A</span>
              <div>
                <strong>${appConfig.brandName}</strong>
                <span>${appConfig.productSlogan}</span>
              </div>
            </a>
            <div class="runtime-pill ${runtime.mode === "real" ? "real" : "mock"}">${runtime.mode === "real" ? "REAL API" : "MOCK API"}</div>
            <nav class="topnav topnav-4">
              <a href="#/upload">上传</a>
              <a href="#/result">结果</a>
              <a href="#/demo">示例</a>
              <a href="#/about">说明</a>
            </nav>
          </header>
          <main class="app-shell">
            <section class="shell-width frame-hint-card">
              <span>${hint.kicker}</span>
              <p>${hint.text}</p>
            </section>
            ${content}
          </main>
          ${renderQuickActionBar()}
        </div>
      </div>
    </div>
  `;
}
