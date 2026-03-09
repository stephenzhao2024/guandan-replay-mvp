export const DEMO_VIDEO_URL = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const baseSummary = {
  total_errors: 3,
  overall_comment: "这局不是不会打，而是节奏判断连续失真。三次关键回合都在牌权和终局时机上做了反方向决策。",
  coach_tip: "先保住队友牌权，再考虑个人输出。残局里每一手都要围绕谁来收尾。",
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
    detail: {
      your_action: "队友出完顺子后，对手只跟出单张，你选择用 Q 顶回牌权，想自己组织下一轮进攻。",
      why_wrong: "此时队友手里保留大牌和收尾结构，最优目标是让队友继续掌控轮次。你顶牌后让对手重新观察到你们的关键点位，反而把主导权送了出去。",
      better_action: "直接选择过牌，保留 Q 作为兜底控制牌，让队友继续压制并逼出对手的高张。",
      coach_comment: "双人牌局里，能让队友连走两手，价值通常高过你自己拿一次表面牌权。",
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
    detail: {
      your_action: "面对对手的三带二，你把四张 9 拆成对子和单张，只为了当场接回出牌权。",
      why_wrong: "炸弹是残局里最稳定的强制控制资源，拆掉之后既没有形成明显收益，也直接降低了后续封顶能力。对手随后保留了更大组合，你方再也没有硬控手段。",
      better_action: "这一轮宁可先让，保留完整炸弹，等对手暴露收尾牌型后再一次性断节奏。",
      coach_comment: "炸弹不是用来证明你能接上，而是用来决定这一局什么时候结束。",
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
    detail: {
      your_action: "残局剩 4 张牌时，你先手打出 A，想逼掉对手可能的 K 和小王。",
      why_wrong: "此时最重要的是让队友完成最后两手衔接，而不是提前暴露自己的最高单牌。A 出手后，你失去了对最后一轮单张的兜底能力，队友也无法安全放行。",
      better_action: "优先出中段过渡牌，保留 A 作为最后一道保险，确保最后单张轮次仍能控住局面。",
      coach_comment: "残局不是比谁先出大，而是比谁把最后一个关键轮次留在自己队里。",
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

export const demoReport = buildReplayResult("demo_report_static");
