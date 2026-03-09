import { getDemoReport } from "../api/replayApi.js";
import { renderResultView } from "../components/resultView.js";

export async function demoPage(container) {
  container.innerHTML = `
    <section class="shell page">
      <div class="card loading-card">
        <div class="spinner"></div>
        <p>正在加载示例报告...</p>
      </div>
    </section>
  `;

  try {
    const report = await getDemoReport();
    renderResultView(container, report, {
      title: "示例复盘报告",
      subTitle: "这页不依赖任务状态，直接展示固定假数据，用于演示最终效果。",
    });
  } catch (error) {
    container.innerHTML = `
      <section class="shell page">
        <div class="card error-card">
          <h1>示例报告加载失败</h1>
          <p>${error.message}</p>
          <a class="button primary" href="#/">返回首页</a>
        </div>
      </section>
    `;
  }
}
