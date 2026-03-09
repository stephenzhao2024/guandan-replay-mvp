import { renderAppFrame } from "../../components/common/appFrame.js";
import { createReportController, wireMistakeList } from "../../components/report/reportController.js";
import { getDemoReport } from "../../services/replayService.js";

export async function designCResultPage(container) {
  const report = await getDemoReport();
  const controller = createReportController(report);
  const active = controller.getActiveError();

  container.innerHTML = renderAppFrame(`
    <section class="design-page design-c-page shell-width">
      <div class="manuscript-hero">
        <div>
          <span class="hero-chip traditional">方案 C · 国潮棋牌馆</span>
          <h1>把复盘做成一册有牌局气味的教练批注簿。</h1>
          <p>强调中式棋牌气质、批注感和品牌记忆点，适合做差异化视觉方向。</p>
        </div>
        <div class="seal-cluster">
          <span>掼蛋</span>
          <span>复盘</span>
          <span>批注版</span>
        </div>
      </div>
      <section class="design-board design-c-board">
        <div class="screen-column">
          <div class="wood-title">
            <span class="section-kicker">对局影像</span>
            <h2>牌局回看窗</h2>
          </div>
          <div class="wood-frame">
            <video id="design-c-video" class="replay-video manuscript" src="${report.video.url}" controls preload="metadata"></video>
          </div>
          <p id="design-c-tip" class="video-status"></p>
        </div>
        <aside class="catalog-column">
          <div class="wood-title">
            <span class="section-kicker">批注目录</span>
            <h2>三处误手</h2>
          </div>
          <div id="design-c-list" class="mistake-stack catalog">${controller.renderMistakeList("theme-c")}</div>
        </aside>
      </section>
      <section class="annotation-panel">
        <div class="annotation-summary">
          <article><span>总评</span><p>${report.summary.overall_comment}</p></article>
          <article><span>点醒</span><p>${report.summary.coach_tip}</p></article>
        </div>
        <div id="design-c-detail" class="annotation-detail">${controller.renderDetail(active)}</div>
      </section>
    </section>
  `);

  const list = container.querySelector("#design-c-list");
  const detail = container.querySelector("#design-c-detail");
  controller.setOnActiveErrorChange((error) => {
    list.innerHTML = controller.renderMistakeList("theme-c");
    detail.innerHTML = controller.renderDetail(error);
    wireMistakeList(list, controller);
  });
  controller.bindVideo(container.querySelector("#design-c-video"), container.querySelector("#design-c-tip"));
  wireMistakeList(list, controller);
}
