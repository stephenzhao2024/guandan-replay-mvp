export const DEMO_VIDEO_URL = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const baseSummary = {
  total_errors: 3,
  overall_comment: "这局不是不会打，而是三次关键轮次都把队友牌权、炸弹资源和残局收尾顺序处理反了。",
  coach_tip: "掼蛋双人协同的核心不是你能不能接上，而是谁应该在关键轮次留在牌权里。",
  winRateImpact: "预计损失胜率 27%",
};

const keyErrors = [
  {
    error_id: "error_001",
    timestamp_sec: 134,
    timestamp_text: "02:14",
    title: "明显抢走队友牌权",
    short_desc: "队友已经建立强压制，你仍然用中高张顶出，导致团队节奏断裂。",
    error_type: "teammate_priority",
    severity: "high",
    seat: "你方下家",
    tag: "牌权协同",
    detail: {
      your_action: "队友打完顺子后，对手只跟出单张，你选择用 Q 顶回牌权，试图自己组织下一轮进攻。",
      why_wrong: "此时队友仍保留强控制和收尾结构，最佳方案是继续让队友压制。你提前抢回这一手，反而暴露了关键点位，让对手重新拿到判断空间。",
      better_action: "直接过牌，保留 Q 作为兜底控制牌，让队友继续逼出对手的大牌和保护牌。",
      coach_comment: "双人掼蛋里，让队友顺着赢两手，通常比你自己抢回一次表面牌权更值钱。",
    },
  },
  {
    error_id: "error_002",
    timestamp_sec: 188,
    timestamp_text: "03:08",
    title: "拆炸时机错误",
    short_desc: "你为了抢一个短期回合把炸弹拆开，后续失去终结能力。",
    error_type: "bomb_management",
    severity: "critical",
    seat: "你方上手",
    tag: "炸弹资源",
    detail: {
      your_action: "面对对手三带二，你把四张 9 拆成对子和单张，只为了当场接回出牌权。",
      why_wrong: "炸弹是残局最稳定的强制控制资源，拆掉之后没有形成明显收益，却直接削弱了终局封顶能力。对手后续保留更大组合后，你方就没有硬控手段了。",
      better_action: "这一轮可以先让，保留完整炸弹，等对手暴露真正的收尾牌型后再一次性断掉节奏。",
      coach_comment: "炸弹不是证明你能接上的工具，而是你决定这局什么时候结束的按钮。",
    },
  },
  {
    error_id: "error_003",
    timestamp_sec: 221,
    timestamp_text: "03:41",
    title: "残局收尾时机判断失误",
    short_desc: "你过早交出最大单牌，导致真正的收尾窗口出现时无牌可控。",
    error_type: "endgame_timing",
    severity: "high",
    seat: "残局轮次",
    tag: "收尾判断",
    detail: {
      your_action: "残局剩 4 张牌时，你先手打出 A，想逼掉对手可能的 K 和小王。",
      why_wrong: "残局里最重要的是把最后一个关键单张轮次留在己方手里，而不是先展示最大单牌。A 提前打出后，你失去了最后一轮兜底能力，队友也无法安全放行。",
      better_action: "优先打中段过渡牌，保留 A 作为最后一道保险，确保最后单张轮次仍由己方控制。",
      coach_comment: "残局不是比谁先把大牌扔掉，而是比谁把最后一个关键轮次留在自己队里。",
    },
  },
];

export function buildReplayResult(taskId, videoUrl = DEMO_VIDEO_URL) {
  return {
    task_id: taskId,
    status: "completed",
    video: {
      url: videoUrl,
      cover: "",
      duration_sec: 252,
      source_name: "demo_match_recording.mp4",
    },
    summary: baseSummary,
    key_errors: keyErrors,
  };
}

export function buildIntermediateAnalysis(taskId, videoMeta = {}) {
  return {
    schema_version: "v1",
    task_id: taskId,
    video_meta: {
      file_name: videoMeta.file_name || videoMeta.source_name || "demo_match_recording.mp4",
      duration_sec: videoMeta.duration_sec || 252,
      size: videoMeta.size || 10485760,
      uploaded_file_path: videoMeta.uploaded_file_path || "mock://uploads/demo_match_recording.mp4",
    },
    pipeline: {
      stage: "completed",
      status: "completed",
      generated_at: "2026-03-08T15:00:00",
      stage_files: [
        "01_frame_segments.json",
        "02_turn_timeline.json",
        "03_candidate_errors.json",
        "04_report_input.json",
      ],
      processors: ["extract-frames", "ocr-reader", "rules-engine", "report-builder"],
      extract_mode: "template",
      ocr_mode: "template",
      rules_catalog: "rules.catalog.json",
      log_path: `mock://logs/${taskId}.log`,
      notes: [
        "当前已具备真实抽帧入口，未安装 ffmpeg 时会自动回退模板模式",
        "当前已具备真实 OCR 入口，未安装 tesseract 时会自动回退模板模式",
        "规则引擎已改为读取外部规则表",
      ],
    },
    artifacts: {
      frame_segments: [
        { segment_id: "segment_01", start_sec: 118, end_sec: 142, label: "中盘牌权争夺" },
        { segment_id: "segment_02", start_sec: 176, end_sec: 194, label: "炸弹资源使用" },
        { segment_id: "segment_03", start_sec: 214, end_sec: 228, label: "残局收尾判断" },
      ],
      extracted_frames: [],
      turn_timeline: [
        { turn_id: "turn_001", timestamp_sec: 134, seat: "你方下家", phase: "midgame", tag: "teammate_priority" },
        { turn_id: "turn_002", timestamp_sec: 188, seat: "你方上手", phase: "midgame", tag: "bomb_management" },
        { turn_id: "turn_003", timestamp_sec: 221, seat: "残局轮次", phase: "endgame", tag: "endgame_timing" },
      ],
      candidate_errors: [
        { candidate_id: "candidate_001", timestamp_sec: 134, error_type: "teammate_priority", severity: "high", confidence: 0.76, reason: "队友牌权延续被主动打断" },
        { candidate_id: "candidate_002", timestamp_sec: 188, error_type: "bomb_management", severity: "critical", confidence: 0.84, reason: "高价值炸弹资源被拆散" },
        { candidate_id: "candidate_003", timestamp_sec: 221, error_type: "endgame_timing", severity: "high", confidence: 0.79, reason: "残局兜底单牌提前交出" },
      ],
    },
    diagnostics: {
      extract_frames: {
        mode: "template",
        fallback_reason: "Mock 模式下固定返回模板抽帧结果",
        ffmpeg_available: false,
        frame_output_dir: `mock://frames/${taskId}`,
      },
      ocr_reader: {
        mode: "template",
        fallback_reason: "Mock 模式下固定返回模板 OCR 结果",
        tesseract_available: false,
        engine: "tesseract",
      },
      rules_engine: {
        catalog: "rules.catalog.json",
        enabled_rules: ["teammate-priority", "bomb-management", "endgame-timing"],
        matched_rules: 3,
      },
    },
    report_input: {
      summary_hint: "三次关键轮次都把队友牌权、炸弹资源和残局收尾顺序处理反了。",
      selected_error_ids: ["candidate_001", "candidate_002", "candidate_003"],
      coach_focus: "优先强调队友牌权、炸弹资源和残局时机",
    },
  };
}

export const demoReport = buildReplayResult("demo_report_static");

export function buildExportSummary(taskId) {
  const report = buildReplayResult(taskId);
  const analysis = buildIntermediateAnalysis(taskId);
  const candidates = analysis.artifacts.candidate_errors || [];
  const avgConfidence = candidates.length
    ? Number((candidates.reduce((sum, item) => sum + (item.confidence || 0), 0) / candidates.length).toFixed(2))
    : 0;
  const maxSignal = candidates.length
    ? Math.max(...candidates.map((item) => item.ocr_signal_score || 0))
    : 0;

  return {
    task_id: taskId,
    exported_at: "2026-03-08T15:00:00",
    status: report.status,
    video: {
      source_name: report.video.source_name,
      duration_sec: report.video.duration_sec,
    },
    summary: {
      total_errors: report.summary.total_errors,
      win_rate_impact: report.summary.winRateImpact,
      overall_comment: report.summary.overall_comment,
      coach_tip: report.summary.coach_tip,
    },
    pipeline: {
      extract_mode: analysis.pipeline.extract_mode,
      ocr_mode: analysis.pipeline.ocr_mode,
      evidence_mode: analysis.diagnostics.rules_engine?.evidence_mode || "template-only",
      avg_confidence: avgConfidence,
      max_ocr_signal: maxSignal,
    },
    key_moments: report.key_errors.map((item) => ({
      error_id: item.error_id,
      title: item.title,
      timestamp_text: item.timestamp_text,
      severity: item.severity,
      short_desc: item.short_desc,
    })),
  };
}
