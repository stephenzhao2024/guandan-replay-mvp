import { renderAppFrame } from "../../components/common/appFrame.js";
import { createReportController, wireMistakeList } from "../../components/report/reportController.js";
import { getDemoReport } from "../../services/replayService.js";

export async function designBResultPage(container) {
  const report = await getDemoReport();
  const controller = createReportController(report);
  const active = controller.getActiveError();

  container.innerHTML = renderAppFrame(`
    <section class="design-page design-b-page shell-width">
      <div class="broadcast-topline">
        <div>
          <span class="hero-chip tech">方案 B · 赛事复盘屏</span>
          <h1>把一局掼蛋复盘成可展示、可汇报、可指标化的分析屏。</h1>
        </div>
        <div class="signal-panel">
          <span>牌权波动异常</span>
          <strong>02 次</strong>
          <span>终局决策错误</span>
          <strong>01 次</strong>
        </div>
      </div>
      <section class="timeline-shell">
        <div class="timeline-track">
          ${report.key_errors.map((item) => `<div class="timeline-node"><span>${item.timestamp_text}</span><strong>${item.title}</strong></div>`).join("")}
        </div>
      </section>
      <section class="design-board design-b-board">
        <div class="hud-video-panel">
          <div class="hud-title">
            <span class="section-kicker">战术回放</span>
            <h2>录像与事件时间轴</h2>
          </div>
          <video id="design-b-video" class="replay-video hud" src="${report.video.url}" controls preload="metadata"></video>
          <p id="design-b-tip" class="video-status"></p>
        </div>
        <aside class="insight-panel">
          <div class="rail-header compact">
            <span class="section-kicker">重点事件</span>
            <h2>战术节点</h2>
          </div>
          <div id="design-b-list" class="mistake-stack broadcast">${controller.renderMistakeList("theme-b")}</div>
        </aside>
      </section>
      <section class="analysis-console">
        <div class="console-metrics">
          <article><span>本局评级</span><strong>B-</strong></article>
          <article><span>最大风险</span><strong>炸弹资源处置</strong></article>
          <article><span>建议优先训练</span><strong>残局轮次判断</strong></article>
        </div>
        <div id="design-b-detail" class="analysis-detail">${controller.renderDetail(active)}</div>
      </section>
    </section>
  `, { compact: true });

  const list = container.querySelector("#design-b-list");
  const detail = container.querySelector("#design-b-detail");
  controller.setOnActiveErrorChange((error) => {
    list.innerHTML = controller.renderMistakeList("theme-b");
    detail.innerHTML = controller.renderDetail(error);
    wireMistakeList(list, controller);
  });
  controller.bindVideo(container.querySelector("#design-b-video"), container.querySelector("#design-b-tip"));
  wireMistakeList(list, controller);
}
