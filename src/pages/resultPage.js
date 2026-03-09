import { getReplayTaskResult } from "../api/replayApi.js";
import { renderResultView } from "../components/resultView.js";
import { navigate } from "../router.js";
import { getState, setState } from "../state/store.js";

export async function resultPage(container) {
  const { currentTaskId } = getState();
  if (!currentTaskId) {
    navigate("#/upload");
    return;
  }

  container.innerHTML = `
    <section class="shell page">
      <div class="card loading-card">
        <div class="spinner"></div>
        <p>正在加载复盘结果...</p>
      </div>
    </section>
  `;

  try {
    const result = await getReplayTaskResult(currentTaskId);
    setState({ latestResult: result });
    renderResultView(container, result, {
      title: "复盘结果页",
      subTitle: "默认已选中第一条关键失误点，点击列表可联动视频和详情。",
    });
  } catch (error) {
    container.innerHTML = `
      <section class="shell page">
        <div class="card error-card">
          <h1>结果加载失败</h1>
          <p>${error.message}</p>
          <a class="button primary" href="#/upload">返回上传页</a>
        </div>
      </section>
    `;
  }
}
