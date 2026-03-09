export function homePage(container) {
  container.innerHTML = `
    <section class="shell hero-page">
      <div class="hero-panel">
        <span class="eyebrow">Guandan Replay MVP</span>
        <h1>掼蛋复盘小程序演示版</h1>
        <p>
          先用一条可演示的假闭环，跑通上传、分析、结果展示和关键失误回看。
          第一轮重点不在真实算法，而在把复盘体验做出来。
        </p>
        <div class="hero-actions">
          <a class="button primary" href="#/upload">上传一段录屏开始复盘</a>
          <a class="button secondary" href="#/demo">查看示例复盘报告</a>
        </div>
      </div>
      <div class="hero-side card">
        <h2>本轮演示包含</h2>
        <ul class="feature-list">
          <li>首页、上传页、分析中页、结果页、示例报告页</li>
          <li>4 个固定 mock 接口</li>
          <li>分析轮询状态流转</li>
          <li>点击失误点联动视频跳转</li>
        </ul>
      </div>
    </section>
  `;
}
