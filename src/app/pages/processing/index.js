import { getReplayRuntimeStatus, getReplayTaskAnalysis, getReplayTaskLog, getReplayTaskStatus } from "../../services/replayService.js";
import { renderRuntimeStatusCard } from "../../components/runtime/runtimeStatusCard.js";
import { renderAppFrame } from "../../components/common/appFrame.js";
import { navigate } from "../../router.js";
import { getState, setState, upsertTaskHistory } from "../../store/sessionStore.js";

function renderScenarioBanner(uploadScenario) {
  const isFailure = uploadScenario === "failure";
  return `
    <section class="panel-card scenario-banner-card">
      <div class="panel-head"><h2>当前演示模式</h2><span>${isFailure ? "失败态" : "成功态"}</span></div>
      <p class="pipeline-log-path">${isFailure ? "本次任务会稳定演示 failed 分支，用于讲解失败日志、恢复建议和异常收口。" : "本次任务会沿成功链路继续进入结果页，用于讲解视频联动、关键失误和教练讲解。"}</p>
    </section>
  `;
}

const stageMap = {
  extracting_frames: {
    title: "正在拆解关键片段",
    desc: "先把录屏按轮次切开，定位中盘与残局里的关键节点。",
  },
  identifying_turns: {
    title: "正在识别牌权轮次",
    desc: "开始读取抽帧画面中的真实文本与轮次信号。",
  },
  detecting_errors: {
    title: "正在提炼关键失误",
    desc: "根据 OCR 片段和规则证据筛出最值得回看的 3 个决策错误。",
  },
  generating_report: {
    title: "正在生成教练讲解",
    desc: "把错误原因、更优打法和一句话总结装配成结果页。",
  },
  completed: {
    title: "分析完成",
    desc: "结果页已准备好，正在跳转。",
  },
};

function renderRuntimeHint(runtimeStatus) {
  if (!runtimeStatus) {
    return `
      <section class="panel-card processing-runtime-card">
        <div class="panel-head"><h2>运行时准备情况</h2><span>处理中同步说明</span></div>
        <p class="pipeline-log-path">正在检测本机是否具备 ffmpeg 和 tesseract，稍后会决定抽帧和 OCR 走 real 还是 template。</p>
      </section>
    `;
  }

  const ffmpegReady = runtimeStatus.ffmpeg?.available;
  const tesseractReady = runtimeStatus.tesseract?.available;

  return `
    <section class="panel-card processing-runtime-card">
      <div class="panel-head"><h2>运行时准备情况</h2><span>处理中同步说明</span></div>
      <div class="pipeline-mode-bar">
        <span class="pipeline-badge ${ffmpegReady ? "live" : "fallback"}">抽帧: ${ffmpegReady ? "real" : "template"}</span>
        <span class="pipeline-badge ${tesseractReady ? "live" : "fallback"}">OCR: ${tesseractReady ? "real" : "template"}</span>
      </div>
      <div class="pipeline-grid runtime-grid">
        <article>
          <span>抽帧说明</span>
          <p class="pipeline-log-path">${ffmpegReady ? "本机已检测到 ffmpeg，当前处理中会走真实抽帧命令链。" : runtimeStatus.ffmpeg?.note || "未检测到 ffmpeg，因此当前会回退到模板抽帧。"}</p>
        </article>
        <article>
          <span>OCR 说明</span>
          <p class="pipeline-log-path">${tesseractReady ? "本机已检测到 tesseract，当前处理中会走真实 OCR 命令链。" : runtimeStatus.tesseract?.note || "未检测到 tesseract，因此当前会回退到模板 OCR。"}</p>
        </article>
      </div>
    </section>
  `;
}

function renderLogPanel(taskLog) {
  const tail = taskLog?.tail || [];
  const lines = tail.length
    ? tail.map((line) => `<li>${line}</li>`).join("")
    : '<li>日志尚未生成，处理器开始运行后会显示最近步骤。</li>';
  const logPath = taskLog?.log_path || "任务开始后会生成日志路径";

  return `
    <section class="panel-card processing-log-card">
      <div class="panel-head"><h2>实时日志摘要</h2><span>可直接用于讲解处理链</span></div>
      <p class="pipeline-log-path processing-log-path">${logPath}</p>
      <ul class="processing-log-list">${lines}</ul>
    </section>
  `;
}

function renderAnalysisEvidencePanel(analysis) {
  const hits = (analysis?.artifacts?.turn_timeline || [])
    .filter((item) => item?.ocr_text)
    .slice(0, 2);
  const candidates = (analysis?.artifacts?.candidate_errors || []).slice(0, 2);

  const hitContent = hits.length
    ? hits.map((item) => `
        <li class="processing-evidence-item">
          <strong>${item.frame_id || item.turn_id || "frame"}</strong>
          <span>${item.timestamp_sec ?? "--"}s</span>
          <p>${item.ocr_text}</p>
        </li>
      `).join("")
    : '<li class="processing-evidence-item"><p>等待真实 OCR 片段产出。</p></li>';

  const candidateContent = candidates.length
    ? candidates.map((item) => `
        <li class="processing-evidence-item">
          <strong>${item.rule_label || item.error_type}</strong>
          <span>${item.timestamp_text || "--"}</span>
          <p>${item.source_evidence || item.reason || "等待规则证据生成。"}</p>
          <p>牌权 ${item.control_signal || "unknown"} · 手牌 ${item.hand_pressure_signal || "unknown"} · 节奏 ${item.tempo_signal || "unknown"}</p>
        </li>
      `).join("")
    : '<li class="processing-evidence-item"><p>等待规则引擎输出候选失误。</p></li>';

  return `
    <section class="panel-card processing-evidence-card">
      <div class="panel-head"><h2>处理中依据摘要</h2><span>真实 OCR 与规则证据</span></div>
      <div class="pipeline-mode-bar">
        <span class="pipeline-badge ${analysis?.pipeline?.extract_mode === "real" ? "live" : "fallback"}">抽帧: ${analysis?.pipeline?.extract_mode || "pending"}</span>
        <span class="pipeline-badge ${analysis?.pipeline?.ocr_mode === "real" ? "live" : "fallback"}">OCR: ${analysis?.pipeline?.ocr_mode || "pending"}</span>
      </div>
      <div class="pipeline-grid">
        <article>
          <span>最近 OCR 命中</span>
          <ul class="processing-evidence-list">${hitContent}</ul>
        </article>
        <article>
          <span>最近规则证据</span>
          <ul class="processing-evidence-list">${candidateContent}</ul>
        </article>
      </div>
    </section>
  `;
}

function renderFailurePanel(message, taskLog) {
  const tail = taskLog?.tail || [];
  const lines = tail.length
    ? tail.map((line) => `<li>${line}</li>`).join("")
    : '<li>失败前未生成更多处理日志。</li>';

  return `
    <section class="panel-card failure-state-card">
      <span class="hero-chip">分析失败</span>
      <h2>本次任务在处理中中断</h2>
      <p class="helper-text">${message || "请检查录屏素材后重试。"}</p>
      <div class="processing-failure-actions hero-actions compact-actions">
        <a class="button primary" href="#/upload">重新上传</a>
        <a class="button ghost" href="#/demo">查看示例报告</a>
      </div>
      <ul class="processing-log-list">${lines}</ul>
    </section>
  `;
}

export function processingPage(container) {
  const { currentTaskId, latestRuntimeStatus, latestTaskLog, latestAnalysis, uploadScenario } = getState();
  if (!currentTaskId) {
    container.innerHTML = renderAppFrame(`
      <section class="inner-page shell-width narrow">
        <div class="panel-card center-card">
          <span class="hero-chip">暂无任务</span>
          <h1>还没有可分析的任务</h1>
          <p class="helper-text">请先回到上传页选择一段录屏，再开始分析。</p>
          <div class="hero-actions"><a class="button primary" href="#/upload">去上传页</a></div>
        </div>
      </section>
    `);
    return;
  }

  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width narrow">
      <div class="processing-card panel-card center-card">
        <div class="spinner"></div>
        <span class="hero-chip">Step 2</span>
        <h1 id="stage-title">正在进入分析队列</h1>
        <div class="progress-shell"><div id="progress-bar" class="progress-bar-inner" style="width: 12%;"></div></div>
        <p id="stage-message" class="helper-text">任务已创建，稍后开始分析。</p>
      </div>

      ${renderRuntimeStatusCard(latestRuntimeStatus, { title: "本机能力提示", subtitle: "处理中会决定走 real 还是 template", compact: true })}
      ${renderScenarioBanner(uploadScenario)}
      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>处理中话术</span></div>
        <div class="narrative-grid">
          <article><span>进度解释</span><p>这页强调任务不是一次跳到结果，而是经历抽帧、轮次识别、失误提炼和报告生成。</p></article>
          <article><span>运行时说明</span><p>现在可以直接看到真实抽帧、真实 OCR 和规则证据是不是已经开始产出。</p></article>
          <article><span>日志价值</span><p>实时日志摘要和处理中依据摘要，能让演示时讲出系统正在识别什么。</p></article>
        </div>
      </section>
      ${renderRuntimeHint(latestRuntimeStatus)}
      ${renderLogPanel(latestTaskLog)}
      ${renderAnalysisEvidencePanel(latestAnalysis)}
      <div id="failure-panel-anchor"></div>

      <section class="stage-panel panel-card">
        <div class="panel-head"><h2>当前分析阶段</h2><span>任务状态轮询</span></div>
        <div id="stage-desc" class="stage-desc">系统正在准备分析链路。</div>
        <div class="stage-list">
          <div class="stage-item" data-stage="extracting_frames"><strong>01</strong><span>拆解片段</span></div>
          <div class="stage-item" data-stage="identifying_turns"><strong>02</strong><span>识别轮次</span></div>
          <div class="stage-item" data-stage="detecting_errors"><strong>03</strong><span>提炼失误</span></div>
          <div class="stage-item" data-stage="generating_report"><strong>04</strong><span>生成报告</span></div>
        </div>
      </section>
    </section>
  `);

  const title = container.querySelector("#stage-title");
  const bar = container.querySelector("#progress-bar");
  const message = container.querySelector("#stage-message");
  const stageDesc = container.querySelector("#stage-desc");

  function updateRuntime(runtimeStatus) {
    const cards = container.querySelectorAll(".runtime-card");
    if (cards[0]) {
      cards[0].outerHTML = renderRuntimeStatusCard(runtimeStatus, {
        title: "本机能力提示",
        subtitle: "处理中会决定走 real 还是 template",
        compact: true,
      });
    }
    const hint = container.querySelector(".processing-runtime-card");
    if (hint) {
      hint.outerHTML = renderRuntimeHint(runtimeStatus);
    }
  }

  function updateLog(taskLog) {
    const panel = container.querySelector(".processing-log-card");
    if (panel) {
      panel.outerHTML = renderLogPanel(taskLog);
    }
  }

  function updateAnalysis(analysis) {
    const panel = container.querySelector(".processing-evidence-card");
    if (panel) {
      panel.outerHTML = renderAnalysisEvidencePanel(analysis);
    }
  }

  function showFailure(messageText, taskLog) {
    title.textContent = "分析失败";
    message.textContent = messageText || "请返回上传页重试。";
    stageDesc.textContent = "系统已在失败态保留最近日志和恢复建议。";
    const anchor = container.querySelector("#failure-panel-anchor");
    if (anchor) {
      anchor.innerHTML = renderFailurePanel(messageText, taskLog);
    }
  }

  function markActiveStage(stageKey) {
    container.querySelectorAll(".stage-item").forEach((item) => {
      item.classList.toggle("active", item.dataset.stage === stageKey);
    });
  }

  getReplayRuntimeStatus()
    .then((runtimeStatus) => {
      setState({ latestRuntimeStatus: runtimeStatus });
      updateRuntime(runtimeStatus);
    })
    .catch(() => {});

  async function poll() {
    try {
      const [response, taskLog, analysis] = await Promise.all([
        getReplayTaskStatus(currentTaskId),
        getReplayTaskLog(currentTaskId).catch(() => latestTaskLog),
        getReplayTaskAnalysis(currentTaskId).catch(() => latestAnalysis),
      ]);
      const stage = stageMap[response.progress_stage] || { title: response.progress_stage, desc: response.message };
      title.textContent = stage.title;
      bar.style.width = `${response.progress_percent}%`;
      message.textContent = response.message;
      stageDesc.textContent = stage.desc;
      markActiveStage(response.progress_stage);
      if (taskLog) {
        setState({ latestTaskLog: taskLog });
        updateLog(taskLog);
      }
      if (analysis) {
        setState({ latestAnalysis: analysis });
        updateAnalysis(analysis);
      }
      upsertTaskHistory({
        taskId: currentTaskId,
        status: response.status,
        scenario: uploadScenario || "success",
        route: response.status === "completed" || response.status === "failed" ? "#/result" : "#/processing",
        stage: response.progress_stage,
        progressPercent: response.progress_percent,
        updatedAt: new Date().toISOString(),
      });
      if (response.status === "completed") {
        navigate("#/result");
        return;
      }
      if (response.status === "failed") {
        showFailure(response.message, taskLog || latestTaskLog);
        return;
      }
      window.setTimeout(poll, 900);
    } catch (error) {
      container.innerHTML = renderAppFrame(`
        <section class="inner-page shell-width narrow">
          <div class="panel-card center-card">
            <span class="hero-chip">状态异常</span>
            <h1>任务状态获取失败</h1>
            <p class="helper-text">${error.message}</p>
            <div class="hero-actions">
              <a class="button primary" href="#/processing">重新获取</a>
              <a class="button ghost" href="#/upload">返回上传页</a>
            </div>
          </div>
        </section>
      `);
    }
  }

  poll();
}
