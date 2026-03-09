import { getApiRuntimeInfo, getReplayTaskAnalysis, getReplayTaskExportSummary, getReplayTaskLog, getReplayTaskResult, getReplayTaskStatus } from "../../services/replayService.js";
import { renderDesignAReportPage } from "../../components/report/designAReportPage.js";
import { renderAppFrame } from "../../components/common/appFrame.js";
import { getState, setState, upsertTaskHistory } from "../../store/sessionStore.js";

function renderScenarioBanner(uploadScenario) {
  const isFailure = uploadScenario === "failure";
  return `
    <section class="panel-card scenario-banner-card">
      <div class="panel-head"><h2>当前演示模式</h2><span>${isFailure ? "失败态" : "成功态"}</span></div>
      <p class="pipeline-log-path">${isFailure ? "本次结果页用于讲解失败收口：失败原因、日志尾部和恢复建议。" : "本次结果页用于讲解成功收口：视频回看、关键失误、处理依据和教练讲解。"}</p>
    </section>
  `;
}

function attachFramePreviewUrls(analysis, taskId) {
  if (!analysis?.artifacts?.extracted_frames?.length) {
    return analysis;
  }
  const { mode, baseUrl } = getApiRuntimeInfo();
  if (mode !== "real") {
    return analysis;
  }
  const normalizedBase = (baseUrl || "").replace(/\/$/, "");
  return {
    ...analysis,
    artifacts: {
      ...analysis.artifacts,
      extracted_frames: analysis.artifacts.extracted_frames.map((frame) => ({
        ...frame,
        preview_url: `${normalizedBase}/api/v1/replay/tasks/${taskId}/frames/${frame.frame_id}`,
      })),
    },
  };
}

function mergeResultWithAnalysis(result, analysis) {
  if (!result || !analysis?.artifacts?.candidate_errors) {
    return result;
  }

  const candidates = analysis.artifacts.candidate_errors;
  const frames = analysis.artifacts.extracted_frames || [];
  return {
    ...result,
    key_errors: (result.key_errors || []).map((error) => {
      const candidate = candidates.find((item) => item.error_type === error.error_type);
      if (!candidate) {
        return error;
      }
      const frame = frames.find((item) => item.frame_id === candidate.source_frame_id);
      return {
        ...error,
        confidence: candidate.confidence,
        source_evidence: candidate.source_evidence,
        source_frame_id: candidate.source_frame_id,
        source_turn_id: candidate.source_turn_id,
        ocr_signal_score: candidate.ocr_signal_score,
        heuristic_match: candidate.heuristic_match,
        heuristic_score: candidate.heuristic_score,
        heuristic_grade: candidate.heuristic_grade,
        structure_match: candidate.structure_match,
        structure_score: candidate.structure_score,
        combined_score: candidate.combined_score,
        evidence_mode: analysis?.diagnostics?.rules_engine?.evidence_mode || "",
        source_token_line: candidate.source_token_line || "",
        source_tokens: candidate.source_tokens || [],
        source_frame_preview_url: frame?.preview_url || "",
        source_round_state: candidate.source_round_state || null,
        source_hand_summary: candidate.source_hand_summary || null,
        source_center_play: candidate.source_center_play || null,
        source_temporal_state: candidate.source_temporal_state || null,
        decision_labels: candidate.decision_labels || [],
        analysis_brief: candidate.analysis_brief || "",
        control_signal: candidate.control_signal || "",
        hand_pressure_signal: candidate.hand_pressure_signal || "",
        tempo_signal: candidate.tempo_signal || "",
        action_assessment: candidate.action_assessment || "",
        recommended_action_type: candidate.recommended_action_type || "",
        action_gap_summary: candidate.action_gap_summary || "",
        judgment_bias_type: candidate.judgment_bias_type || "",
        reasonableness_verdict: candidate.reasonableness_verdict || "",
        recommendation_rationale: candidate.recommendation_rationale || "",
        control_flow_assessment: candidate.control_flow_assessment || "",
        resource_tradeoff_assessment: candidate.resource_tradeoff_assessment || "",
        tempo_window_assessment: candidate.tempo_window_assessment || "",
        resource_cost_level: candidate.resource_cost_level || "",
        turn_exchange_verdict: candidate.turn_exchange_verdict || "",
        exchange_worthiness: candidate.exchange_worthiness || "",
        exchange_rationale: candidate.exchange_rationale || "",
        lost_benefit_type: candidate.lost_benefit_type || "",
        lost_benefit_severity: candidate.lost_benefit_severity || "",
        lost_benefit_summary: candidate.lost_benefit_summary || "",
        better_outcome_hint: candidate.better_outcome_hint || "",
        benefit_domain: candidate.benefit_domain || "",
        benefit_domain_label: candidate.benefit_domain_label || "",
        opportunity_cost_level: candidate.opportunity_cost_level || "",
        benefit_model_summary: candidate.benefit_model_summary || "",
        decision_quality_score: candidate.decision_quality_score ?? null,
        score_band: candidate.score_band || "",
        team_control_score: candidate.team_control_score ?? null,
        resource_finish_score: candidate.resource_finish_score ?? null,
        endgame_safety_score: candidate.endgame_safety_score ?? null,
        tempo_window_score: candidate.tempo_window_score ?? null,
      };
    }),
  };
}

function renderFailedResult(container, payload, taskLog, uploadScenario) {
  const logTail = (taskLog?.tail || payload?.log_tail || [])
    .map((line) => `<li>${line}</li>`)
    .join("") || "<li>暂无失败日志</li>";
  const suggestions = (payload?.suggestions || [
    "返回上传页重新选择素材",
    "确认录屏清晰度和时长",
    "如需演示闭环，可先查看示例报告",
  ]).map((item) => `<li>${item}</li>`).join("");

  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width">
      ${renderScenarioBanner(uploadScenario)}
      <div class="panel-card center-card failed-result-card">
        <span class="hero-chip">任务失败</span>
        <h1>${payload?.title || "当前任务未生成复盘报告"}</h1>
        <p class="helper-text">${payload?.message || "这次分析在处理中中断，请根据日志和建议重新上传。"}</p>
      </div>
      <section class="panel-card narrative-card">
        <div class="panel-head"><h2>这一页怎么讲</h2><span>失败态话术</span></div>
        <div class="narrative-grid">
          <article><span>失败不是空白</span><p>系统没有直接报错退出，而是保留了失败原因、失败日志和恢复建议。</p></article>
          <article><span>演示价值</span><p>这说明任务链路不只支持成功场景，也支持可解释的异常收口。</p></article>
          <article><span>下一步动作</span><p>用户可以立刻重新上传，或者切到示例报告继续展示产品价值。</p></article>
        </div>
      </section>
      <section class="pipeline-panel panel-card">
        <div class="panel-head"><h2>恢复建议</h2><span>失败态收口</span></div>
        <ul class="processing-log-list">${suggestions}</ul>
      </section>
      <section class="pipeline-panel panel-card">
        <div class="panel-head"><h2>失败日志尾部</h2><span>最近 5 行</span></div>
        <p class="pipeline-log-path">${taskLog?.log_path || payload?.log_path || "未生成日志路径"}</p>
        <ul class="processing-log-list">${logTail}</ul>
      </section>
      <section class="panel-card center-card">
        <div class="hero-actions">
          <a class="button primary" href="#/upload">重新上传</a>
          <a class="button ghost" href="#/demo">查看示例报告</a>
        </div>
      </section>
    </section>
  `);
}

function downloadExportSummary(taskId, exportSummary) {
  const blob = new Blob([JSON.stringify(exportSummary, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${taskId}_export_summary.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function resultPage(container) {
  const { currentTaskId, latestResult, latestAnalysis, latestTaskLog, uploadScenario } = getState();
  if (!currentTaskId) {
    if (latestResult) {
      renderDesignAReportPage(container, latestResult, {
        pageTitle: "最近一次复盘结果",
        pageDescription: "当前没有进行中的任务，先展示本次会话里最近一次生成的复盘报告。",
        variant: "task",
        analysis: latestAnalysis,
        scenario: uploadScenario,
      });
      return;
    }
    container.innerHTML = renderAppFrame(`
      <section class="inner-page shell-width">
        <div class="panel-card center-card">
          <span class="hero-chip">暂无结果</span>
          <h1>还没有可展示的复盘结果</h1>
          <p class="helper-text">请先上传视频并完成一次分析，或者直接查看示例复盘报告。</p>
          <div class="hero-actions">
            <a class="button primary" href="#/upload">去上传页</a>
            <a class="button ghost" href="#/demo">看示例报告</a>
          </div>
        </div>
      </section>
    `);
    return;
  }

  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width">
      ${renderScenarioBanner(uploadScenario)}
      <div class="panel-card center-card">
        <div class="spinner"></div>
        <span class="hero-chip">Step 3</span>
        <h1>正在装配复盘报告</h1>
        <p class="helper-text">马上进入方案 A 结果页。</p>
      </div>
    </section>
  `);

  try {
    const [taskStatus, taskLog] = await Promise.all([
      getReplayTaskStatus(currentTaskId),
      getReplayTaskLog(currentTaskId).catch(() => latestTaskLog),
    ]);

    if (taskStatus.status === "failed") {
      setState({ latestTaskLog: taskLog || latestTaskLog });
      upsertTaskHistory({
        taskId: currentTaskId,
        status: "failed",
        scenario: uploadScenario || "failure",
        route: "#/result",
        updatedAt: new Date().toISOString(),
      });
      const failedPayload = await getReplayTaskResult(currentTaskId).catch((error) => error.payload || null);
      renderFailedResult(container, failedPayload, taskLog || latestTaskLog, uploadScenario);
      return;
    }

    const [result, analysis, exportSummary] = await Promise.all([
      getReplayTaskResult(currentTaskId),
      getReplayTaskAnalysis(currentTaskId).catch(() => null),
      getReplayTaskExportSummary(currentTaskId).catch(() => null),
    ]);
    const mergedAnalysis = analysis
      ? attachFramePreviewUrls({ ...analysis, log_preview: taskLog || latestTaskLog }, currentTaskId)
      : analysis;
    const mergedResult = mergeResultWithAnalysis(result, mergedAnalysis);
    setState({ latestResult: mergedResult, latestAnalysis: mergedAnalysis, latestTaskLog: taskLog || latestTaskLog });
    upsertTaskHistory({
      taskId: currentTaskId,
      status: "completed",
      scenario: uploadScenario || "success",
      route: "#/result",
      summary: mergedResult.summary?.overall_comment || "",
      updatedAt: new Date().toISOString(),
    });
    renderDesignAReportPage(container, mergedResult, {
      pageTitle: "复盘结果页",
      pageDescription: "这页负责把前面的处理链路收成价值闭环：视频回看、关键失误、教练讲解和处理依据同时呈现。",
      variant: "task",
      analysis: mergedAnalysis,
      scenario: uploadScenario,
      exportSummary,
      onExportJson: exportSummary ? () => downloadExportSummary(currentTaskId, exportSummary) : null,
    });
  } catch (error) {
    container.innerHTML = renderAppFrame(`
      <section class="inner-page shell-width">
        <div class="panel-card center-card">
          <span class="hero-chip">加载失败</span>
          <h1>结果加载失败</h1>
          <p class="helper-text">${error.message}</p>
          <div class="hero-actions"><a class="button primary" href="#/upload">返回上传页</a><a class="button ghost" href="#/demo">查看示例</a></div>
        </div>
      </section>
    `);
  }
}
