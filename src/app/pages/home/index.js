import { renderAppFrame } from "../../components/common/appFrame.js";
import { bindDemoControlActions, renderDemoControlCard } from "../../components/demo/demoControlCard.js";
import { formatDemoTime, getDemoScenarioCounts, renderScenarioShortcutGroup } from "../../components/demo/demoSessionCard.js";
import { renderRuntimeStatusCard } from "../../components/runtime/runtimeStatusCard.js";
import { getApiRuntimeInfo, getReplayRuntimeStatus } from "../../services/replayService.js";
import { getState, removeTaskHistory, resetSessionState, setState } from "../../store/sessionStore.js";
import { navigate } from "../../router.js";

function renderResumeCard(state) {
  if (state.latestResult?.status === "completed") {
    return `
      <section class="panel-card resume-card">
        <div class="panel-head"><h2>继续上次演示</h2><span>最近结果可直接打开</span></div>
        <div class="checklist-card compact-list"><div class="check-item"><span></span><p>最近一次任务已经产出结果，可以直接跳到结果页继续讲视频联动、关键失误和教练讲解。</p></div></div>
        <div class="hero-actions compact-actions"><a class="button primary" href="#/result">继续查看结果页</a><a class="button ghost" href="#/demo">切到示例报告</a></div>
      </section>
    `;
  }

  if (state.currentTaskId) {
    return `
      <section class="panel-card resume-card">
        <div class="panel-head"><h2>继续上次演示</h2><span>任务仍在会话中</span></div>
        <div class="checklist-card compact-list"><div class="check-item"><span></span><p>最近一次任务仍保留在当前会话里，可以直接回到分析中页继续展示任务状态、日志摘要和后续结果收口。</p></div></div>
        <div class="hero-actions compact-actions"><a class="button primary" href="#/processing">继续查看分析中页</a><a class="button ghost" href="#/upload">重新上传视频</a></div>
      </section>
    `;
  }

  return `
    <section class="panel-card resume-card">
      <div class="panel-head"><h2>开始一轮新演示</h2><span>推荐入口</span></div>
      <div class="checklist-card compact-list"><div class="check-item"><span></span><p>如果想走完整链路，从上传页开始；如果要稳定展示最终效果，直接打开示例页。</p></div></div>
      <div class="hero-actions compact-actions"><a class="button primary" href="#/upload">从上传页开始</a><a class="button ghost" href="#/demo">直接查看示例</a></div>
    </section>
  `;
}

function renderHistoryPanel(state) {
  const history = state.taskHistory || [];
  if (!history.length) {
    return `
      <section class="panel-card history-card">
        <div class="panel-head"><h2>最近任务</h2><span>会话内历史</span></div>
        <div class="checklist-card compact-list"><div class="check-item"><span></span><p>当前还没有任务历史。完成一次成功态或失败态演示后，这里会出现快捷入口。</p></div></div>
      </section>
    `;
  }

  return `
    <section class="panel-card history-card">
      <div class="panel-head"><h2>最近任务</h2><span>会话内历史</span></div>
      <div class="history-grid">
        ${history.map((item) => {
          const statusLabel = item.status === "completed" ? "已完成" : item.status === "failed" ? "失败" : item.status === "processing" ? "处理中" : item.status === "queued" ? "排队中" : item.status || "未知";
          const scenarioLabel = item.scenario === "demo" ? "示例态" : item.scenario === "failure" ? "失败态" : "成功态";
          const target = item.route || (item.status === "completed" || item.status === "failed" ? "#/result" : "#/processing");
          const summary = item.summary || item.videoName || "最近一次演示任务";
          return `
            <article class="history-item">
              <div class="history-item-top"><strong>${item.taskId}</strong><span>${formatDemoTime(item.updatedAt || item.createdAt)}</span></div>
              <p>${summary}</p>
              <div class="history-tags"><span>${scenarioLabel}</span><span>${statusLabel}</span>${item.stage ? `<span>${item.stage}</span>` : ""}</div>
              <div class="history-actions">
                <button class="button ghost history-link history-open-btn" data-task-id="${item.taskId}" data-target="${target}" data-scenario="${item.scenario || "success"}">${item.scenario === "demo" ? "打开示例" : item.status === "completed" || item.status === "failed" ? "打开结果" : "继续查看"}</button>
                <button class="button ghost history-delete-btn" data-task-id="${item.taskId}">移除</button>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

function renderSnapshotPanel(state) {
  const { successCount, failureCount, demoCount, lastItem } = getDemoScenarioCounts(state);
  return `
    <section class="panel-card snapshot-card">
      <div class="panel-head"><h2>演示快照</h2><span>会话摘要</span></div>
      <div class="snapshot-grid">
        <article><span>成功态</span><strong>${successCount}</strong></article>
        <article><span>失败态</span><strong>${failureCount}</strong></article>
        <article><span>示例态</span><strong>${demoCount}</strong></article>
      </div>
      <div class="checklist-card compact-list"><div class="check-item"><span></span><p>${lastItem ? `最近一次演示是 ${formatDemoTime(lastItem.updatedAt || lastItem.createdAt)} 的 ${lastItem.scenario === "demo" ? "示例态" : lastItem.scenario === "failure" ? "失败态" : "成功态"}，可以直接从下方历史任务继续。` : "当前还没有演示记录。建议先跑一轮成功态，再补一次失败态和示例态。"} </p></div></div>
      <div class="snapshot-actions">${renderScenarioShortcutGroup(state, {
        successFallbackHref: "#/upload",
        successFallbackLabel: "跑一轮成功态",
        failureFallbackHref: "#/upload",
        failureFallbackLabel: "准备失败态",
        demoFallbackHref: "#/demo",
        demoFallbackLabel: "加载示例态",
        successRouteLabel: "最近成功态",
        failureRouteLabel: "最近失败态",
        demoRouteLabel: "最近示例态",
      })}</div>
    </section>
  `;
}

export async function homePage(container) {
  const runtime = getApiRuntimeInfo();
  const state = getState();
  const { latestRuntimeStatus } = state;
  container.innerHTML = renderAppFrame(`
    <section class="home-page shell-width">
      <div class="home-hero">
        <div class="home-copy">
          <span class="hero-chip">方案 A 主视觉</span>
          <h1>把掼蛋录屏，转成一份能讲清失误和更优打法的复盘报告。</h1>
          <p>这版 MVP 先做假闭环，但重点把移动端产品体验走通：上传录屏、轮询分析、关键失误回看、教练式讲解和示例报告展示。</p>
          <div class="hero-actions"><a class="button primary" href="#/upload">上传一段录屏开始复盘</a><a class="button ghost" href="#/demo">查看示例复盘报告</a></div>
        </div>
        <div class="design-picker-card">
          <div class="picker-head"><span class="section-kicker">当前运行模式</span><h2>${runtime.mode === "real" ? "正在连接本地后端" : "默认保持 Mock 演示"}</h2></div>
          <div class="design-picker-grid">
            <div class="design-picker-item"><strong>1</strong><span>${runtime.mode === "real" ? `后端地址：${runtime.baseUrl}` : "前端继续使用本地 mock 接口"}</span></div>
            <div class="design-picker-item"><strong>2</strong><span>上传视频并读取本地信息</span></div>
            <div class="design-picker-item"><strong>3</strong><span>结果页联动视频跳转与教练讲解</span></div>
          </div>
        </div>
      </div>

      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>演示开场话术</span></div>
        <div class="narrative-grid">
          <article><span>开场定位</span><p>这不是算法成品，而是一条已经能演示的掼蛋复盘链路。</p></article>
          <article><span>用户价值</span><p>用户上传一段录屏后，系统会提炼出最值得回看的决策节点，而不是只给一段视频。</p></article>
          <article><span>演示路径</span><p>首页负责讲目标，上传页讲输入，分析中页讲处理中，结果页讲价值闭环。</p></article>
        </div>
      </section>

      ${renderDemoControlCard(runtime, state)}
      ${renderResumeCard(state)}
      ${renderSnapshotPanel(state)}
      ${renderHistoryPanel(state)}
      ${renderRuntimeStatusCard(latestRuntimeStatus, { title: "本机能力提示", subtitle: "用于判断是否能切真实抽帧 / OCR", compact: true })}

      <section class="feature-overview">
        <article class="overview-card"><span class="section-kicker">你会得到什么</span><h2>不是一段录像，而是 3 个最值得回看的决策节点</h2><p>系统优先提炼最影响结果的轮次，包括抢队友牌权、拆炸失误和残局时机判断。</p></article>
        <div class="overview-metrics">
          <article><span>报告结构</span><strong>视频 + 节点 + 讲解</strong></article>
          <article><span>当前模式</span><strong>${runtime.mode === "real" ? "本地后端联调" : "Mock 闭环"}</strong></article>
          <article><span>后续替换</span><strong>可切真实接口</strong></article>
        </div>
      </section>

      <section class="journey-panel panel-card">
        <div class="panel-head"><h2>移动端演示路径</h2><span>适合路演和评审</span></div>
        <div class="journey-list">
          <div class="journey-step"><strong>上传录屏</strong><span>选择本地对局视频，读取文件名、时长、大小</span></div>
          <div class="journey-step"><strong>分析中</strong><span>展示任务进度、处理阶段和实时日志摘要</span></div>
          <div class="journey-step"><strong>结果页</strong><span>成功态看复盘报告，失败态看恢复建议，示例页看标准展示效果</span></div>
        </div>
      </section>
    </section>
  `);

  try {
    const runtimeStatus = await getReplayRuntimeStatus();
    setState({ latestRuntimeStatus: runtimeStatus });
    const cards = container.querySelectorAll(".runtime-card");
    if (cards[0]) {
      cards[0].outerHTML = renderRuntimeStatusCard(runtimeStatus, { title: "本机能力提示", subtitle: "用于判断是否能切真实抽帧 / OCR", compact: true });
    }
  } catch {}

  bindDemoControlActions(container);

  for (const button of Array.from(container.querySelectorAll(".history-open-btn"))) {
    button.addEventListener("click", () => {
      const taskId = button.dataset.taskId || "";
      const target = button.dataset.target || "#/processing";
      const scenario = button.dataset.scenario || "success";
      if (!taskId) return;
      if (scenario === "demo") {
        navigate("#/demo");
        return;
      }
      setState({ currentTaskId: taskId, uploadScenario: scenario === "failure" ? "failure" : "success" });
      navigate(target);
    });
  }

  for (const button of Array.from(container.querySelectorAll(".history-delete-btn"))) {
    button.addEventListener("click", () => {
      const taskId = button.dataset.taskId || "";
      if (!taskId) return;
      removeTaskHistory(taskId);
      window.location.reload();
    });
  }
}
