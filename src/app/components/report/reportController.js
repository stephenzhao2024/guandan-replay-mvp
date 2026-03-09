import { formatClock } from "../../utils/format.js";

function severityLabel(severity) {
  const map = {
    critical: "致命失误",
    high: "高风险",
    medium: "中风险",
  };
  return map[severity] || severity;
}

function confidenceLabel(value) {
  if (typeof value !== "number") {
    return "";
  }
  return `置信度 ${(value * 100).toFixed(0)}%`;
}

export function createReportController(report) {
  const maxTimestamp = Math.max(...report.key_errors.map((item) => item.timestamp_sec), 1);
  let activeErrorId = report.key_errors[0]?.error_id || "";
  let video = null;
  let tipNode = null;
  let onActiveErrorChange = null;
  let pendingError = report.key_errors[0] || null;

  function getActiveError() {
    return report.key_errors.find((item) => item.error_id === activeErrorId) || report.key_errors[0];
  }

  function resolveSeek(seconds) {
    const duration = Number.isFinite(video?.duration) ? video.duration : 0;
    if (!duration || duration <= 0.5) {
      return { seekTime: seconds, mode: "pending" };
    }
    if (duration >= seconds + 0.25) {
      return { seekTime: seconds, mode: "exact" };
    }
    const playableRange = Math.max(duration - 0.35, 0);
    const mapped = playableRange > 0 ? (seconds / maxTimestamp) * playableRange : 0;
    return { seekTime: mapped, mode: "scaled" };
  }

  function updateTip(error, seekInfo) {
    if (!tipNode || !error) {
      return;
    }
    if (seekInfo.mode === "scaled") {
      tipNode.textContent = `原始目标 ${error.timestamp_text} 超出当前视频时长，已映射到演示位置 ${formatClock(seekInfo.seekTime)}。`;
      return;
    }
    if (seekInfo.mode === "exact") {
      tipNode.textContent = `已跳转到 ${error.timestamp_text}，可继续点击其他失误点联动回看。`;
      return;
    }
    tipNode.textContent = `正在准备跳转到 ${error.timestamp_text}...`;
  }

  function seekToError(error) {
    if (!video || !error || !video.src) {
      return;
    }
    if (video.readyState >= 1) {
      const seekInfo = resolveSeek(error.timestamp_sec);
      video.currentTime = seekInfo.seekTime;
      video.pause();
      pendingError = null;
      updateTip(error, seekInfo);
    } else {
      pendingError = error;
      updateTip(error, { seekTime: error.timestamp_sec, mode: "pending" });
      video.load();
    }
  }

  function setActiveError(errorId) {
    activeErrorId = errorId;
    const error = getActiveError();
    if (onActiveErrorChange) {
      onActiveErrorChange(error);
    }
    seekToError(error);
  }

  function bindVideo(nextVideo, nextTipNode) {
    video = nextVideo;
    tipNode = nextTipNode;
    video.addEventListener("loadedmetadata", () => {
      if (!pendingError) {
        return;
      }
      const seekInfo = resolveSeek(pendingError.timestamp_sec);
      video.currentTime = seekInfo.seekTime;
      video.pause();
      updateTip(pendingError, seekInfo);
      pendingError = null;
    });
    if (getActiveError()) {
      seekToError(getActiveError());
    }
  }

  function renderMistakeList(themeClass = "") {
    return report.key_errors
      .map((item, index) => `
        <button class="mistake-card ${themeClass} ${item.error_id === activeErrorId ? "active" : ""}" data-error-id="${item.error_id}">
          <span class="mistake-card-index">0${index + 1}</span>
          <div class="mistake-card-copy">
            <div class="mistake-card-meta">
              <strong>${item.title}</strong>
              <span>${item.timestamp_text}</span>
            </div>
            <p>${item.short_desc}</p>
            <div class="mistake-card-tags">
              <span>${item.tag}</span>
              <span>${severityLabel(item.severity)}</span>
              ${item.confidence ? `<span>${confidenceLabel(item.confidence)}</span>` : ""}
            </div>
          </div>
        </button>
      `)
      .join("");
  }

  function renderDetail(error) {
    return `
      <div class="detail-headline">
        <div>
          <span class="detail-kicker">${error.timestamp_text} · ${error.seat}</span>
          <h3>${error.title}</h3>
        </div>
        <span class="severity-pill ${error.severity}">${severityLabel(error.severity)}</span>
      </div>
      <p class="detail-summary">${error.short_desc}</p>
      ${(error.confidence || error.source_evidence || error.source_frame_id) ? `
        <div class="detail-evidence-bar">
          ${error.confidence ? `<span>${confidenceLabel(error.confidence)}</span>` : ""}
          ${error.source_frame_id ? `<span>来源帧 ${error.source_frame_id}</span>` : ""}
          ${error.source_turn_id ? `<span>轮次 ${error.source_turn_id}</span>` : ""}
          ${error.ocr_signal_score ? `<span>OCR 信号 ${error.ocr_signal_score}</span>` : ""}
          ${error.heuristic_grade ? `<span>命中级别 ${error.heuristic_grade}</span>` : ""}
          ${typeof error.heuristic_score === "number" ? `<span>启发分 ${error.heuristic_score}</span>` : ""}
          ${typeof error.structure_score === "number" ? `<span>结构分 ${error.structure_score}</span>` : ""}
        </div>
      ` : ""}
      ${error.source_frame_preview_url ? `
        <div class="detail-frame-card">
          <span>对应抽帧截图</span>
          <img src="${error.source_frame_preview_url}" alt="${error.source_frame_id || error.error_id}" loading="lazy">
        </div>
      ` : ""}
      <div class="detail-grid">
        ${error.source_evidence ? `
          <article>
            <span>本次识别依据</span>
            <p>${error.source_evidence}</p>
          </article>
        ` : ""}
        ${error.analysis_brief ? `
          <article>
            <span>分析结论</span>
            <p>${error.analysis_brief}</p>
          </article>
        ` : ""}
        ${error.decision_labels?.length ? `
          <article>
            <span>判定标签</span>
            <p>${error.decision_labels.join(" · ")}</p>
          </article>
        ` : ""}
        ${(error.control_signal || error.hand_pressure_signal || error.tempo_signal) ? `
          <article>
            <span>局面信号</span>
            <p>牌权: ${error.control_signal || "unknown"} · 手牌: ${error.hand_pressure_signal || "unknown"} · 节奏: ${error.tempo_signal || "unknown"}</p>
          </article>
        ` : ""}
        ${(error.action_assessment || error.recommended_action_type || error.action_gap_summary) ? `
          <article>
            <span>动作判断</span>
            <p>实际判断: ${error.action_assessment || "unknown"} · 建议动作: ${error.recommended_action_type || "unknown"}</p>
          </article>
        ` : ""}
        ${(error.judgment_bias_type || error.reasonableness_verdict) ? `
          <article>
            <span>合理性结论</span>
            <p>偏差类型: ${error.judgment_bias_type || "unknown"} · 结论: ${error.reasonableness_verdict || "unknown"}</p>
          </article>
        ` : ""}
        ${error.action_gap_summary ? `
          <article>
            <span>动作差距总结</span>
            <p>${error.action_gap_summary}</p>
          </article>
        ` : ""}
        ${error.recommendation_rationale ? `
          <article>
            <span>建议理由</span>
            <p>${error.recommendation_rationale}</p>
          </article>
        ` : ""}
        ${(error.control_flow_assessment || error.resource_tradeoff_assessment || error.tempo_window_assessment) ? `
          <article>
            <span>牌权流转判断</span>
            <p>${error.control_flow_assessment || "unknown"}</p>
          </article>
          <article>
            <span>资源交换判断</span>
            <p>${error.resource_tradeoff_assessment || "unknown"}</p>
          </article>
          <article>
            <span>节奏窗口判断</span>
            <p>${error.tempo_window_assessment || "unknown"}</p>
          </article>
        ` : ""}
        ${(error.turn_exchange_verdict || error.exchange_worthiness || error.exchange_rationale) ? `
          <article>
            <span>交换值结论</span>
            <p>结论: ${error.turn_exchange_verdict || "unknown"} · 值得程度: ${error.exchange_worthiness || "unknown"} · 成本级别: ${error.resource_cost_level || "unknown"}</p>
          </article>
          <article>
            <span>交换值理由</span>
            <p>${error.exchange_rationale || "unknown"}</p>
          </article>
        ` : ""}
        ${(error.lost_benefit_type || error.lost_benefit_summary || error.better_outcome_hint) ? `
          <article>
            <span>收益损失类型</span>
            <p>类型: ${error.lost_benefit_type || "unknown"} · 级别: ${error.lost_benefit_severity || "unknown"}</p>
          </article>
          <article>
            <span>损失说明</span>
            <p>${error.lost_benefit_summary || "unknown"}</p>
          </article>
          <article>
            <span>如果不这样出</span>
            <p>${error.better_outcome_hint || "unknown"}</p>
          </article>
        ` : ""}
        ${(error.benefit_domain_label || error.opportunity_cost_level || error.benefit_model_summary) ? `
          <article>
            <span>收益模型</span>
            <p>收益域: ${error.benefit_domain_label || error.benefit_domain || "unknown"} · 机会成本: ${error.opportunity_cost_level || "unknown"}</p>
          </article>
          <article>
            <span>收益模型总结</span>
            <p>${error.benefit_model_summary || "unknown"}</p>
          </article>
        ` : ""}
        ${(typeof error.decision_quality_score === "number" || error.score_band) ? `
          <article>
            <span>统一评分</span>
            <p>动作质量分: ${typeof error.decision_quality_score === "number" ? error.decision_quality_score : "unknown"} · 分段: ${error.score_band || "unknown"}</p>
          </article>
        ` : ""}
        ${(typeof error.team_control_score === "number" || typeof error.resource_finish_score === "number" || typeof error.endgame_safety_score === "number" || typeof error.tempo_window_score === "number") ? `
          <article>
            <span>分项评分</span>
            <p>协同 ${error.team_control_score ?? "unknown"} · 资源 ${error.resource_finish_score ?? "unknown"} · 残局 ${error.endgame_safety_score ?? "unknown"} · 节奏 ${error.tempo_window_score ?? "unknown"}</p>
          </article>
        ` : ""}
        ${error.source_token_line ? `
          <article>
            <span>标准化牌面 Token</span>
            <p>${error.source_token_line}</p>
          </article>
        ` : ""}
        ${error.source_round_state ? `
          <article>
            <span>轮次状态提取</span>
            <p>状态: ${error.source_round_state.status_hint || "unknown"} · 主导牌面: ${error.source_round_state.dominant_rank || "none"} · 可见张数: ${error.source_round_state.visible_token_count ?? 0}</p>
          </article>
        ` : ""}
        ${error.source_hand_summary ? `
          <article>
            <span>手牌概要提取</span>
            <p>密度: ${error.source_hand_summary.hand_density || "unknown"} · 压力: ${error.source_hand_summary.pressure_hint || "unknown"} · 高牌: ${error.source_hand_summary.high_card_count ?? 0} · 可见牌面: ${error.source_hand_summary.visible_hand_tokens ?? 0}</p>
          </article>
        ` : ""}
        ${error.source_center_play ? `
          <article>
            <span>牌桌中心状态</span>
            <p>桌面压力: ${error.source_center_play.pressure_hint || "unknown"} · 可见牌面: ${error.source_center_play.visible_play_tokens ?? 0}</p>
          </article>
        ` : ""}
        ${error.source_temporal_state ? `
          <article>
            <span>前后帧变化</span>
            <p>手牌变化: ${error.source_temporal_state.hand_shift || "stable"} (${error.source_temporal_state.hand_delta_to_next ?? 0}) · 桌面变化: ${error.source_temporal_state.center_shift || "stable"} (${error.source_temporal_state.center_delta_to_next ?? 0})</p>
          </article>
        ` : ""}
        ${(error.evidence_mode || error.heuristic_match !== undefined) ? `
          <article>
            <span>规则命中方式</span>
            <p>${error.structure_match ? "已命中结构驱动规则" : error.heuristic_match ? "已命中 OCR 启发式规则" : "未命中启发式，回退到真实时间线最近点"}${error.evidence_mode ? ` · ${error.evidence_mode}` : ""}</p>
          </article>
        ` : ""}
        <article>
          <span>你当时的操作</span>
          <p>${error.detail.your_action}</p>
        </article>
        <article>
          <span>为什么错</span>
          <p>${error.detail.why_wrong}</p>
        </article>
        <article>
          <span>更合理的选择</span>
          <p>${error.detail.better_action}</p>
        </article>
        <article>
          <span>教练式总结</span>
          <p>${error.detail.coach_comment}</p>
        </article>
      </div>
    `;
  }

  return {
    getActiveError,
    setActiveError,
    bindVideo,
    renderMistakeList,
    renderDetail,
    setOnActiveErrorChange(handler) {
      onActiveErrorChange = handler;
    },
  };
}

export function wireMistakeList(container, controller) {
  container.querySelectorAll("[data-error-id]").forEach((button) => {
    button.addEventListener("click", () => {
      controller.setActiveError(button.dataset.errorId);
    });
  });
}
