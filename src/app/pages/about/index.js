import { renderAppFrame } from "../../components/common/appFrame.js";
import { bindDemoControlActions, renderDemoControlCard } from "../../components/demo/demoControlCard.js";
import { formatDemoTime, renderScenarioShortcutGroup } from "../../components/demo/demoSessionCard.js";
import { renderRuntimeStatusCard } from "../../components/runtime/runtimeStatusCard.js";
import { getApiRuntimeInfo, getReplayRuntimeStatus } from "../../services/replayService.js";
import { getState, setState } from "../../store/sessionStore.js";

function renderInstallGuide(runtimeStatus) {
  const ffmpegReady = runtimeStatus?.ffmpeg?.available;
  const tesseractReady = runtimeStatus?.tesseract?.available;

  return `
    <section class="panel-card about-card">
      <div class="panel-head"><h2>如何切到真实模式</h2><span>安装建议</span></div>
      <div class="pipeline-grid runtime-guide-grid">
        <article><span>真实抽帧</span><p class="pipeline-log-path">${ffmpegReady ? "本机已具备 ffmpeg，可以继续实现真实抽帧命令链。" : "先安装 ffmpeg，并确保命令行可以直接执行 ffmpeg。安装后，抽帧阶段会从 template 自动切到 real 入口。"}</p></article>
        <article><span>真实 OCR</span><p class="pipeline-log-path">${tesseractReady ? "本机已具备 tesseract，可以继续实现真实 OCR 命令链。" : "先安装 tesseract，并确保命令行可以直接执行 tesseract。安装后，OCR 阶段会从 template 自动切到 real 入口。"}</p></article>
        <article><span>规则引擎</span><p class="pipeline-log-path">当前已经改成读取外部规则表。下一步继续扩展 [rules.catalog.json](D:/codex/guandan-replay-mvp/backend/processors/config/rules.catalog.json) 和真实牌谱输入。</p></article>
        <article><span>安装后动作</span><p class="pipeline-log-path">安装完成后，重启前后端服务，再到说明页确认“已安装”，最后重新上传视频验证流水线是否切换。</p></article>
      </div>
    </section>
  `;
}

function renderCockpitPanel(state, runtime) {
  return `
    <section class="panel-card cockpit-card">
      <div class="panel-head"><h2>演示驾驶舱</h2><span>${runtime.mode === "real" ? "REAL API" : "MOCK API"}</span></div>
      <div class="snapshot-grid">
        <article><span>当前接口</span><strong>${runtime.mode === "real" ? "本地后端" : "前端 Mock"}</strong></article>
        <article><span>当前分支</span><strong>${state.uploadScenario === "failure" ? "失败态" : "成功态"}</strong></article>
        <article><span>当前任务</span><strong>${state.currentTaskId ? "进行中" : "无任务"}</strong></article>
      </div>
      ${renderScenarioShortcutGroup(state, {
        successFallbackHref: "#/upload",
        successFallbackLabel: "准备成功态",
        failureFallbackHref: "#/upload",
        failureFallbackLabel: "准备失败态",
        demoFallbackHref: "#/demo",
        demoFallbackLabel: "打开示例态",
        successRouteLabel: "最近成功态",
        failureRouteLabel: "最近失败态",
        demoRouteLabel: "最近示例态",
      })}
    </section>
  `;
}

function renderHistoryDigest(state) {
  const history = (state.taskHistory || []).slice(0, 4);
  if (!history.length) {
    return `<section class="panel-card about-card"><div class="panel-head"><h2>最近任务摘要</h2><span>会话内</span></div><p class="pipeline-log-path">当前还没有演示历史。先跑一轮成功态，说明页会自动出现最近任务摘要。</p></section>`;
  }

  return `
    <section class="panel-card about-card">
      <div class="panel-head"><h2>最近任务摘要</h2><span>会话内</span></div>
      <div class="history-grid">
        ${history.map((item) => `
          <article class="history-item">
            <div class="history-item-top"><strong>${item.taskId}</strong><span>${formatDemoTime(item.updatedAt || item.createdAt)}</span></div>
            <p>${item.summary || item.videoName || "最近一次演示任务"}</p>
            <div class="history-tags"><span>${item.scenario === "demo" ? "示例态" : item.scenario === "failure" ? "失败态" : "成功态"}</span><span>${item.status === "completed" ? "已完成" : item.status === "failed" ? "失败" : item.status === "processing" ? "处理中" : item.status === "queued" ? "排队中" : item.status || "未知"}</span></div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function renderEntryMatrix(state) {
  return `
    <section class="panel-card about-card">
      <div class="panel-head"><h2>入口矩阵</h2><span>从说明页直接跳</span></div>
      <div class="cockpit-shortcuts">
        <a class="button ghost" href="#/">回首页控制台</a>
        <a class="button ghost" href="#/upload">去上传页</a>
        <a class="button ghost" href="${state.currentTaskId ? "#/processing" : "#/upload"}">${state.currentTaskId ? "继续分析中页" : "先创建任务"}</a>
        <a class="button ghost" href="${state.latestResult ? "#/result" : "#/demo"}">${state.latestResult ? "打开最近结果" : "打开示例报告"}</a>
        <a class="button ghost" href="#/demo">稳定展示示例态</a>
      </div>
    </section>
  `;
}

export async function aboutPage(container) {
  const runtime = getApiRuntimeInfo();
  const state = getState();
  const { latestRuntimeStatus } = state;
  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width">
      <div class="page-heading">
        <span class="hero-chip">产品说明</span>
        <h1>掼蛋复盘 MVP 是什么</h1>
        <p>这一页用于演示时快速说明项目边界、当前能力和下一步方向。</p>
      </div>

      ${renderCockpitPanel(state, runtime)}
      ${renderDemoControlCard(runtime, state, { statusId: "about-control-status" })}

      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>总览话术</span></div>
        <div class="narrative-grid">
          <article><span>当前定位</span><p>这版已经不是单纯的 UI 稿，而是一条可演示、可联调、可观察中间产物的产品闭环。</p></article>
          <article><span>演示重点</span><p>先讲清成功态、失败态、示例态三条路径，再说明真实算法还没有接入，但处理器骨架、日志和运行时检查已经准备好。</p></article>
          <article><span>下一步承接</span><p>说明页负责把现状、边界和后续路线讲清楚，避免结果页看起来像一次性的假数据页面。</p></article>
        </div>
      </section>

      ${renderEntryMatrix(state)}
      ${renderHistoryDigest(state)}
      ${renderRuntimeStatusCard(latestRuntimeStatus, { title: "本机运行时状态", subtitle: runtime.mode === "real" ? "REAL API" : "MOCK API" })}
      ${latestRuntimeStatus ? renderInstallGuide(latestRuntimeStatus) : '<section class="panel-card about-card runtime-guide-loading"><div class="panel-head"><h2>如何切到真实模式</h2><span>安装建议</span></div><p class="pipeline-log-path">正在根据本机运行时生成安装建议。</p></section>'}

      <section class="panel-card about-card">
        <div class="panel-head"><h2>演示路径总览</h2><span>三条路径</span></div>
        <div class="journey-list">
          <div class="journey-step"><strong>01</strong><span>成功态：正常上传任意视频，进入分析中页，展示实时日志，再进入结果页讲视频联动与关键失误。</span></div>
          <div class="journey-step"><strong>02</strong><span>失败态：先切到失败态，再上传视频，系统会稳定走到 failed，并给出失败日志和恢复建议。</span></div>
          <div class="journey-step"><strong>03</strong><span>示例态：直接进入示例页，无需等待任务，适合临场快速展示标准汇报结构。</span></div>
        </div>
      </section>
    </section>
  `);

  try {
    const runtimeStatus = await getReplayRuntimeStatus();
    setState({ latestRuntimeStatus: runtimeStatus });
    const cards = container.querySelectorAll(".runtime-card");
    if (cards[0]) {
      cards[0].outerHTML = renderRuntimeStatusCard(runtimeStatus, { title: "本机运行时状态", subtitle: runtime.mode === "real" ? "REAL API" : "MOCK API" });
    }
    const guide = container.querySelector(".runtime-guide-loading");
    if (guide) {
      guide.outerHTML = renderInstallGuide(runtimeStatus);
    }
  } catch (error) {
    const cards = container.querySelectorAll(".runtime-card");
    if (cards[0]) {
      cards[0].outerHTML = `<section class="panel-card runtime-card"><div class="panel-head"><h2>本机运行时状态</h2><span>检测失败</span></div><p class="pipeline-log-path">${error.message}</p></section>`;
    }
  }

  bindDemoControlActions(container, { statusId: "about-control-status" });
}
