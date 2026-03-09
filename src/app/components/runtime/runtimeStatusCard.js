export function renderRuntimeStatusCard(runtimeStatus, options = {}) {
  const {
    title = "本机运行时状态",
    subtitle = "当前环境检查",
    compact = false,
  } = options;

  if (!runtimeStatus) {
    return `
      <section class="panel-card runtime-card ${compact ? "runtime-card-compact" : ""}">
        <div class="panel-head"><h2>${title}</h2><span>${subtitle}</span></div>
        <p class="pipeline-log-path">正在检测 ffmpeg、tesseract、处理器配置和规则表。</p>
      </section>
    `;
  }

  const ffmpeg = runtimeStatus.ffmpeg || { available: false, note: "未检测" };
  const tesseract = runtimeStatus.tesseract || { available: false, note: "未检测" };
  const config = runtimeStatus.config || {};

  return `
    <section class="panel-card runtime-card ${compact ? "runtime-card-compact" : ""}">
      <div class="panel-head"><h2>${title}</h2><span>${subtitle}</span></div>
      <div class="pipeline-metrics runtime-metrics">
        <article><span>ffmpeg</span><strong>${ffmpeg.available ? "已安装" : "未安装"}</strong></article>
        <article><span>tesseract</span><strong>${tesseract.available ? "已安装" : "未安装"}</strong></article>
        <article><span>处理器配置</span><strong>${config.pipeline ? "已加载" : "未加载"}</strong></article>
        <article><span>规则表</span><strong>${config.rulesCatalog ? "已加载" : "未加载"}</strong></article>
      </div>
      <div class="pipeline-grid runtime-grid">
        <article>
          <span>抽帧环境</span>
          <p class="pipeline-log-path">${ffmpeg.note || ffmpeg.command || "未配置"}</p>
        </article>
        <article>
          <span>OCR 环境</span>
          <p class="pipeline-log-path">${tesseract.note || tesseract.command || "未配置"}</p>
        </article>
        <article>
          <span>处理器配置</span>
          <p class="pipeline-log-path">${config.pipeline || "未配置"}</p>
        </article>
        <article>
          <span>规则目录</span>
          <p class="pipeline-log-path">${config.rulesCatalog || "未配置"}</p>
        </article>
      </div>
    </section>
  `;
}
