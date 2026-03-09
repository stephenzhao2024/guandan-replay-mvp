import { renderDesignAReportPage } from "../../components/report/designAReportPage.js";
import { renderAppFrame } from "../../components/common/appFrame.js";
import { buildIntermediateAnalysis } from "../../mocks/replayReport.js";
import { getDemoReport } from "../../services/replayService.js";
import { upsertTaskHistory } from "../../store/sessionStore.js";

export async function demoPage(container) {
  container.innerHTML = renderAppFrame(`
    <section class="inner-page shell-width">
      <div class="panel-card center-card">
        <div class="spinner"></div>
        <span class="hero-chip">Demo</span>
        <h1>正在加载示例报告</h1>
        <p class="helper-text">使用固定 mock 数据展示方案 A 效果。</p>
      </div>
    </section>
  `);

  try {
    const report = await getDemoReport();
    upsertTaskHistory({
      taskId: report.task_id || "demo_report_static",
      status: "completed",
      scenario: "demo",
      route: "#/demo",
      summary: report.summary?.overall_comment || "固定示例复盘报告",
      updatedAt: new Date().toISOString(),
    });
    renderDesignAReportPage(container, report, {
      pageTitle: "示例复盘报告",
      pageDescription: "这页负责在不依赖任务状态的前提下，稳定展示标准汇报效果，适合临场直接演示。",
      variant: "demo",
      analysis: buildIntermediateAnalysis(report.task_id, report.video),
    });
  } catch (error) {
    container.innerHTML = renderAppFrame(`
      <section class="inner-page shell-width">
        <div class="panel-card center-card">
          <span class="hero-chip">加载失败</span>
          <h1>示例报告加载失败</h1>
          <p class="helper-text">${error.message}</p>
        </div>
      </section>
    `);
  }
}
