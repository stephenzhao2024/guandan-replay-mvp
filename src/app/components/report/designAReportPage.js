import { renderAppFrame } from "../common/appFrame.js";
import { createReportController, wireMistakeList } from "./reportController.js";

function buildHeroStats(report, variant) {
  if (variant === "task") {
    return `
      <article><span>关键失误</span><strong>${report.summary.total_errors}</strong></article>
      <article><span>预计影响</span><strong>${report.summary.winRateImpact}</strong></article>
      <article><span>当前状态</span><strong>分析完成</strong></article>
    `;
  }

  return `
    <article><span>关键失误</span><strong>${report.summary.total_errors}</strong></article>
    <article><span>预计影响</span><strong>${report.summary.winRateImpact}</strong></article>
    <article><span>展示模式</span><strong>示例报告</strong></article>
  `;
}

function buildSummaryCards(report) {
  return `
    <article><span>本局结论</span><p>${report.summary.overall_comment}</p></article>
    <article><span>教练提醒</span><p>${report.summary.coach_tip}</p></article>
  `;
}

function buildActionCards() {
  return `
    <article>
      <span>建议优先训练</span>
      <p>优先练“让队友牌权继续滚动”和“残局最后一手兜底判断”。</p>
    </article>
    <article>
      <span>下一步可扩展</span>
      <p>后续可接入真实上传、真实任务状态和真实复盘结果接口。</p>
    </article>
  `;
}

function buildExportPanel(exportSummary) {
  if (!exportSummary) {
    return "";
  }

  return `
    <section class="panel-card export-card">
      <div class="panel-head"><h2>导出摘要</h2><span>汇报版 JSON</span></div>
      <div class="pipeline-metrics">
        <article><span>导出状态</span><strong>ready</strong></article>
        <article><span>关键节点</span><strong>${exportSummary.key_moments?.length || 0}</strong></article>
        <article><span>证据模式</span><strong>${exportSummary.pipeline?.evidence_mode || "unknown"}</strong></article>
        <article><span>启发命中</span><strong>${exportSummary.pipeline?.heuristic_hits ?? 0}</strong></article>
        <article><span>结构命中</span><strong>${exportSummary.pipeline?.structured_hits ?? 0}</strong></article>
        <article><span>识别帧数</span><strong>${exportSummary.pipeline?.recognized_frames ?? 0}</strong></article>
        <article><span>区域模式</span><strong>${exportSummary.pipeline?.region_mode || "unknown"}</strong></article>
        <article><span>平均动作分</span><strong>${exportSummary.pipeline?.avg_decision_quality ?? 0}</strong></article>
        <article><span>协同均分</span><strong>${exportSummary.pipeline?.avg_team_control ?? 0}</strong></article>
        <article><span>资源均分</span><strong>${exportSummary.pipeline?.avg_resource_finish ?? 0}</strong></article>
        <article><span>残局均分</span><strong>${exportSummary.pipeline?.avg_endgame_safety ?? 0}</strong></article>
        <article><span>节奏均分</span><strong>${exportSummary.pipeline?.avg_tempo_window ?? 0}</strong></article>
      </div>
      <p class="pipeline-log-path">适合发给后端、算法或产品，保留任务摘要、运行模式和关键失误节点。</p>
      <div class="hero-actions compact-actions">
        <button id="report-export-json" class="button primary" type="button">下载简版摘要</button>
      </div>
    </section>
  `;
}

function buildModeBadge(label, value) {
  const normalized = value === "real" ? "live" : value === "template" ? "fallback" : "config";
  return `<span class="pipeline-badge ${normalized}">${label}: ${value || "unknown"}</span>`;
}

function buildRuntimeReasonCard(analysis) {
  if (!analysis?.diagnostics) {
    return "";
  }

  const extractMode = analysis.pipeline?.extract_mode || "unknown";
  const ocrMode = analysis.pipeline?.ocr_mode || "unknown";
  const extractReason = analysis.diagnostics.extract_frames?.fallback_reason || "当前已进入真实抽帧入口。";
  const ocrReason = analysis.diagnostics.ocr_reader?.fallback_reason || "当前已进入真实 OCR 入口。";

  return `
    <section class="runtime-reason-card panel-card">
      <div class="panel-head"><h2>当前为什么还是模板模式</h2><span>运行时解释</span></div>
      <div class="pipeline-mode-bar">
        ${buildModeBadge("抽帧", extractMode)}
        ${buildModeBadge("OCR", ocrMode)}
      </div>
      <div class="pipeline-grid runtime-reason-grid">
        <article>
          <span>抽帧原因</span>
          <p class="pipeline-log-path">${extractReason}</p>
        </article>
        <article>
          <span>OCR 原因</span>
          <p class="pipeline-log-path">${ocrReason}</p>
        </article>
      </div>
    </section>
  `;
}

function buildPipelineRuntimeSnapshot(analysis) {
  const snapshot = analysis?.runtime_snapshot;
  if (!snapshot) {
    return "";
  }

  const ffmpeg = snapshot.ffmpeg || {};
  const tesseract = snapshot.tesseract || {};

  return `
    <article>
      <span>任务环境快照</span>
      <p class="pipeline-log-path">ffmpeg: ${ffmpeg.available ? "已安装" : "未安装"}<br>tesseract: ${tesseract.available ? "已安装" : "未安装"}</p>
    </article>
  `;
}

function buildOcrHitPanel(analysis) {
  const timeline = analysis?.artifacts?.turn_timeline || [];
  const realHits = timeline
    .filter((item) => item?.ocr_text && item.ocr_text.trim())
    .slice(0, 3);

  if (!realHits.length) {
    return "";
  }

  const ocrMode = analysis?.pipeline?.ocr_mode || "unknown";
  const hitCards = realHits
    .map((item) => {
      const frameId = item.frame_id || item.turn_id || "frame";
      const timestamp = item.timestamp_text || item.time_text || "未标记";
      const text = item.ocr_text.trim();

      return `
        <li class="ocr-hit-card">
          <div class="ocr-hit-meta">
            <span>${timestamp}</span>
            <strong>${frameId}</strong>
          </div>
          <p>${text}</p>
          ${item.token_summary?.token_line ? `<div class="ocr-token-line">${item.token_summary.token_line}</div>` : ""}
          ${item.region_hits?.length ? `<div class="ocr-region-list">${item.region_hits.map((region) => `<span>${region.region_id}: ${region.token_summary?.token_line || "none"}</span>`).join("")}</div>` : ""}
        </li>
      `;
    })
    .join("");

  return `
    <article class="pipeline-wide ocr-hit-panel">
      <span>真实 OCR 命中</span>
      <div class="pipeline-mode-bar">
        ${buildModeBadge("OCR 命中", String(realHits.length))}
        ${buildModeBadge("OCR 模式", ocrMode)}
      </div>
      <ul class="ocr-hit-list">${hitCards}</ul>
    </article>
  `;
}

function buildFramePreviewPanel(analysis, activeError) {
  const frames = (analysis?.artifacts?.extracted_frames || []).slice(0, 3);
  if (!frames.length) {
    return "";
  }

  const cards = frames
    .map((frame) => `
      <li>
        <button class="frame-preview-card ${activeError?.source_frame_id === frame.frame_id ? "active" : ""}" data-frame-id="${frame.frame_id}">
          ${frame.preview_url ? `<img src="${frame.preview_url}" alt="${frame.frame_id}" loading="lazy">` : `<div class="frame-preview-placeholder">${frame.frame_id}</div>`}
          <div class="frame-preview-meta">
            <strong>${frame.frame_id}</strong>
            <span>${frame.offset_sec ?? "--"}s</span>
          </div>
        </button>
      </li>
    `)
    .join("");

  return `
    <article class="pipeline-wide frame-preview-panel">
      <span>抽帧样本</span>
      <ul class="frame-preview-list">${cards}</ul>
    </article>
  `;
}

function buildScenarioBanner(scenario, variant) {
  if (variant === "demo") {
    return `
      <section class="panel-card scenario-banner-card">
        <div class="panel-head"><h2>当前演示模式</h2><span>示例态</span></div>
        <p class="pipeline-log-path">当前不依赖任务状态，适合现场快速展示标准报告结构。</p>
      </section>
    `;
  }

  const isFailure = scenario === "failure";
  return `
    <section class="panel-card scenario-banner-card">
      <div class="panel-head"><h2>当前演示模式</h2><span>${isFailure ? "失败态回切后查看成功页" : "成功态"}</span></div>
      <p class="pipeline-log-path">${isFailure ? "当前任务最初以失败态演示为主，但你现在看到的是最近一次成功结果，可继续讲视频联动和关键失误。" : "当前任务沿成功链路进入结果页，用于讲解视频回看、关键失误、处理依据和教练讲解。"}</p>
    </section>
  `;
}

function buildPipelineSummary(analysis, activeError) {
  if (!analysis) {
    return "";
  }

  const stageFiles = (analysis.pipeline?.stage_files || [])
    .map((file) => `<li>${file}</li>`)
    .join("");

  const notes = (analysis.pipeline?.notes || [])
    .map((note) => `<li>${note}</li>`)
    .join("");

  const processors = (analysis.pipeline?.processors || [])
    .map((processor) => `<li>${processor}</li>`)
    .join("");

  const candidateCount = analysis.artifacts?.candidate_errors?.length || 0;
  const candidates = analysis.artifacts?.candidate_errors || [];
  const timelineCount = analysis.artifacts?.turn_timeline?.length || 0;
  const segmentCount = analysis.artifacts?.frame_segments?.length || 0;
  const logPath = analysis.pipeline?.log_path || "未生成";
  const diagnostics = analysis.diagnostics || {};
  const extractReason = diagnostics.extract_frames?.fallback_reason || "已接入实时抽帧入口";
  const ocrReason = diagnostics.ocr_reader?.fallback_reason || "已接入实时 OCR 入口";
  const rulesEnabled = (diagnostics.rules_engine?.enabled_rules || []).join("、") || "未配置";
  const evidenceMode = diagnostics.rules_engine?.evidence_mode || "template-only";
  const heuristicHits = diagnostics.rules_engine?.heuristic_hits ?? 0;
  const structuredHits = diagnostics.rules_engine?.structured_hits ?? 0;
  const regionMode = diagnostics.ocr_reader?.region_mode || "unknown";
  const avgConfidence = candidateCount
    ? `${Math.round(candidates.reduce((sum, item) => sum + (item.confidence || 0), 0) / candidateCount * 100)}%`
    : "0%";
  const maxSignal = candidateCount
    ? String(Math.max(...candidates.map((item) => item.ocr_signal_score || 0)))
    : "0";
  const logTail = (analysis.log_preview?.tail || [])
    .map((line) => `<li>${line}</li>`)
    .join("");

  return `
    <section class="pipeline-panel panel-card">
      <div class="panel-head"><h2>分析流水线摘要</h2><span>第八轮运行时说明增强</span></div>
      <div class="pipeline-metrics">
        <article><span>当前阶段</span><strong>${analysis.pipeline?.stage || "completed"}</strong></article>
        <article><span>候选失误</span><strong>${candidateCount}</strong></article>
        <article><span>轮次节点</span><strong>${timelineCount}</strong></article>
        <article><span>关键片段</span><strong>${segmentCount}</strong></article>
        <article><span>平均置信度</span><strong>${avgConfidence}</strong></article>
        <article><span>启发命中</span><strong>${heuristicHits}</strong></article>
        <article><span>结构命中</span><strong>${structuredHits}</strong></article>
      </div>
      <div class="pipeline-mode-bar">
        ${buildModeBadge("抽帧", analysis.pipeline?.extract_mode)}
        ${buildModeBadge("OCR", analysis.pipeline?.ocr_mode)}
        ${buildModeBadge("区域", regionMode)}
        ${buildModeBadge("规则表", analysis.pipeline?.rules_catalog || "none")}
        ${buildModeBadge("证据模式", evidenceMode)}
      </div>
      <div class="pipeline-grid">
        <article>
          <span>阶段文件</span>
          <ul>${stageFiles}</ul>
        </article>
        <article>
          <span>处理器链</span>
          <ul>${processors}</ul>
        </article>
        <article>
          <span>抽帧状态</span>
          <p class="pipeline-log-path">${extractReason}</p>
        </article>
        <article>
          <span>OCR 状态</span>
          <p class="pipeline-log-path">${ocrReason}</p>
        </article>
        <article>
          <span>启用规则</span>
          <p class="pipeline-log-path">${rulesEnabled}</p>
        </article>
        <article>
          <span>最高 OCR 信号</span>
          <p class="pipeline-log-path">${maxSignal}</p>
        </article>
        <article>
          <span>任务日志</span>
          <p class="pipeline-log-path">${logPath}</p>
        </article>
        ${buildPipelineRuntimeSnapshot(analysis)}
        ${buildOcrHitPanel(analysis)}
        ${buildFramePreviewPanel(analysis, activeError)}
        ${logTail ? `<article class="pipeline-wide"><span>日志尾部预览</span><ul>${logTail}</ul></article>` : ""}
        <article class="pipeline-wide">
          <span>处理说明</span>
          <ul>${notes}</ul>
        </article>
      </div>
    </section>
  `;
}

function syncFramePreviewState(container, error) {
  container.querySelectorAll("[data-frame-id]").forEach((button) => {
    button.classList.toggle("active", button.dataset.frameId === error?.source_frame_id);
  });
}

function wireFramePreviewList(container, controller, report) {
  const frameMap = new Map(
    (report.key_errors || [])
      .filter((item) => item.source_frame_id)
      .map((item) => [item.source_frame_id, item.error_id]),
  );

  container.querySelectorAll("[data-frame-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const errorId = frameMap.get(button.dataset.frameId);
      if (errorId) {
        controller.setActiveError(errorId);
      }
    });
  });
}

export function renderDesignAReportPage(container, report, options = {}) {
  const {
    pageTitle = "方案 A · 牌桌教练台",
    pageDescription = "强调牌桌氛围、队友协同和教练讲解感，适合正式汇报和现场演示。",
    variant = "task",
    analysis = null,
    scenario = "success",
    exportSummary = null,
    onExportJson = null,
  } = options;

  const controller = createReportController(report);
  const active = controller.getActiveError();

  container.innerHTML = renderAppFrame(`
    <section class="design-page design-a-page shell-width">
      <div class="design-hero design-a-hero">
        <div>
          <span class="hero-chip">${pageTitle}</span>
          <h1>像职业复盘桌一样讲清楚这一局为什么输。</h1>
          <p>${pageDescription}</p>
        </div>
        <div class="hero-stats">
          ${buildHeroStats(report, variant)}
        </div>
      </div>

      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>${variant === "demo" ? "示例态话术" : "成功态话术"}</span></div>
        <div class="narrative-grid">
          <article><span>价值闭环</span><p>${variant === "demo" ? "这页用固定数据稳定展示最终效果，不依赖任务状态，适合直接给业务或评审看结果。" : "这页负责把上传、处理、识别、讲解最终收成一份能讲清楚失误的复盘报告。"}</p></article>
          <article><span>核心交互</span><p>点击关键失误点时，视频跳转、卡片高亮和详情区会同步切换。</p></article>
          <article><span>可解释性</span><p>除了结论，还会展示处理中依据、运行时模式、任务日志和环境快照。</p></article>
        </div>
      </section>

      ${buildScenarioBanner(scenario, variant)}

      <section class="report-brief panel-card">
        <div class="panel-head"><h2>复盘摘要</h2><span>适合汇报开场</span></div>
        <div class="detail-summary-bar compact-summary">
          ${buildSummaryCards(report)}
        </div>
      </section>

      ${buildExportPanel(exportSummary)}
      ${buildRuntimeReasonCard(analysis)}
      ${buildPipelineSummary(analysis, active)}

      <section class="design-board design-a-board">
        <div class="table-stage">
          <div class="table-header">
            <div>
              <span class="section-kicker">牌桌录像</span>
              <h2>掼蛋对局回放</h2>
            </div>
            <span class="table-badge">庄位协同分析</span>
          </div>
          <div class="table-surface">
            <div class="player-seat seat-top">对家</div>
            <div class="player-seat seat-left">上手</div>
            <div class="player-seat seat-right">下手</div>
            <div class="player-seat seat-bottom active">你</div>
            <video id="design-a-video" class="replay-video themed" src="${report.video.url}" controls preload="metadata"></video>
          </div>
          <p id="design-a-tip" class="video-status"></p>
        </div>
        <aside class="coach-rail">
          <div class="rail-header">
            <span class="section-kicker">关键节点</span>
            <h2>教练点名区</h2>
          </div>
          <div id="design-a-list" class="mistake-stack">${controller.renderMistakeList("theme-a")}</div>
        </aside>
      </section>

      <section class="detail-panel detail-panel-a">
        <div class="detail-summary-bar compact-summary actions-summary">
          ${buildActionCards()}
        </div>
        <div id="design-a-detail">${controller.renderDetail(active)}</div>
      </section>
    </section>
  `);

  const list = container.querySelector("#design-a-list");
  const detail = container.querySelector("#design-a-detail");
  const framePreviewPanel = container.querySelector(".frame-preview-panel");
  controller.setOnActiveErrorChange((error) => {
    list.innerHTML = controller.renderMistakeList("theme-a");
    detail.innerHTML = controller.renderDetail(error);
    wireMistakeList(list, controller);
    syncFramePreviewState(container, error);
  });
  controller.bindVideo(container.querySelector("#design-a-video"), container.querySelector("#design-a-tip"));
  wireMistakeList(list, controller);
  if (framePreviewPanel) {
    wireFramePreviewList(framePreviewPanel, controller, report);
    syncFramePreviewState(container, active);
  }
  const exportButton = container.querySelector("#report-export-json");
  if (exportButton && onExportJson) {
    exportButton.addEventListener("click", onExportJson);
  }
}
