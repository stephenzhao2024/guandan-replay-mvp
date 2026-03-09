import { renderDesignAReportPage } from "../../components/report/designAReportPage.js";
import { getDemoReport } from "../../services/replayService.js";

export async function designAResultPage(container) {
  const report = await getDemoReport();
  renderDesignAReportPage(container, report, {
    pageTitle: "方案 A · 牌桌教练台",
    pageDescription: "当前先锁定方案 A 作为主方向，用它继续推进整套移动端复盘体验。",
    variant: "demo",
  });
}
