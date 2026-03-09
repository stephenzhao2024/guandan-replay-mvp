function formatSeverity(severity) {
  const map = {
    critical: "致命失误",
    high: "高优先级",
    medium: "中优先级",
  };
  return map[severity] || severity;
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const min = String(Math.floor(safe / 60)).padStart(2, "0");
  const sec = String(safe % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

export function renderResultView(container, report, options = {}) {
  const { title = "复盘结果", subTitle = "AI 教练已提炼出本局最值得回看的 3 个节点。" } = options;
  const initialError = report.key_errors[0];
  const maxTimestamp = Math.max(...report.key_errors.map((item) => item.timestamp_sec), 1);

  container.innerHTML = `
    <section class="shell page">
      <div class="page-head">
        <span class="eyebrow">Guandan Replay MVP</span>
        <h1>${title}</h1>
        <p>${subTitle}</p>
      </div>

      <div class="summary-banner">
        <div>
          <span class="summary-label">整体判断</span>
          <p>${report.summary.overall_comment}</p>
        </div>
        <div>
          <span class="summary-label">教练提醒</span>
          <p>${report.summary.coach_tip}</p>
        </div>
      </div>

      <div class="result-grid">
        <section class="card video-card">
          <div class="section-title">
            <h2>对局视频</h2>
            <span>${report.video.source_name}</span>
          </div>
          <video id="replay-video" class="replay-video" src="${report.video.url}" controls preload="metadata"></video>
          <p id="video-tip" class="video-tip">点击右侧失误点，播放器会自动跳转到对应时间。</p>
        </section>

        <section class="card mistakes-card">
          <div class="section-title">
            <h2>关键失误点</h2>
            <span>共 ${report.key_errors.length} 条</span>
          </div>
          <div id="mistake-list" class="mistake-list"></div>
        </section>

        <section class="card detail-card">
          <div class="section-title">
            <h2>当前失误详情</h2>
            <span id="detail-time">${initialError.timestamp_text}</span>
          </div>
          <div id="mistake-detail"></div>
        </section>
      </div>
    </section>
  `;

  const video = container.querySelector("#replay-video");
  const list = container.querySelector("#mistake-list");
  const detail = container.querySelector("#mistake-detail");
  const detailTime = container.querySelector("#detail-time");
  const videoTip = container.querySelector("#video-tip");
  let pendingSeek = initialError.timestamp_sec;
  let activeId = initialError.error_id;

  function resolveSeekTime(seconds) {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!duration || duration <= 0.5) {
      return { seekTime: seconds, mode: "pending" };
    }

    if (duration >= seconds + 0.25) {
      return { seekTime: seconds, mode: "exact" };
    }

    const playableRange = Math.max(duration - 0.35, 0);
    const mapped = playableRange > 0 ? (seconds / maxTimestamp) * playableRange : 0;
    return { seekTime: mapped, mode: "scaled" };
  }

  function updateVideoTip(item, seekInfo) {
    if (seekInfo.mode === "scaled") {
      videoTip.textContent = `原始目标 ${item.timestamp_text} 超出当前视频时长，已按比例跳转到演示位置 ${formatClock(seekInfo.seekTime)}。`;
      return;
    }

    if (seekInfo.mode === "exact") {
      videoTip.textContent = `已跳转到 ${item.timestamp_text}。点击其他失误点可继续联动。`;
      return;
    }

    videoTip.textContent = `正在准备跳转到 ${item.timestamp_text}...`;
  }

  function renderDetail(item) {
    detailTime.textContent = item.timestamp_text;
    detail.innerHTML = `
      <div class="detail-head">
        <h3>${item.title}</h3>
        <span class="severity-tag ${item.severity}">${formatSeverity(item.severity)}</span>
      </div>
      <p class="detail-short">${item.short_desc}</p>
      <dl class="detail-list">
        <div>
          <dt>你当时的操作</dt>
          <dd>${item.detail.your_action}</dd>
        </div>
        <div>
          <dt>为什么错</dt>
          <dd>${item.detail.why_wrong}</dd>
        </div>
        <div>
          <dt>更合理的选择</dt>
          <dd>${item.detail.better_action}</dd>
        </div>
        <div>
          <dt>教练式总结</dt>
          <dd>${item.detail.coach_comment}</dd>
        </div>
      </dl>
    `;
  }

  function seekTo(item) {
    if (!video.src) {
      return;
    }

    if (video.readyState >= 1) {
      const seekInfo = resolveSeekTime(item.timestamp_sec);
      video.currentTime = seekInfo.seekTime;
      video.pause();
      pendingSeek = null;
      updateVideoTip(item, seekInfo);
    } else {
      pendingSeek = item.timestamp_sec;
      updateVideoTip(item, { seekTime: item.timestamp_sec, mode: "pending" });
      video.load();
    }
  }

  function renderList() {
    list.innerHTML = report.key_errors
      .map((item, index) => `
        <button class="mistake-item ${item.error_id === activeId ? "active" : ""}" data-error-id="${item.error_id}">
          <span class="mistake-index">0${index + 1}</span>
          <div class="mistake-copy">
            <div class="mistake-meta">
              <strong>${item.title}</strong>
              <span>${item.timestamp_text}</span>
            </div>
            <p>${item.short_desc}</p>
          </div>
        </button>
      `)
      .join("");

    list.querySelectorAll(".mistake-item").forEach((button) => {
      button.addEventListener("click", () => {
        const item = report.key_errors.find((error) => error.error_id === button.dataset.errorId);
        if (!item) {
          return;
        }
        activeId = item.error_id;
        renderList();
        renderDetail(item);
        seekTo(item);
      });
    });
  }

  video.addEventListener("loadedmetadata", () => {
    if (pendingSeek !== null) {
      const item = report.key_errors.find((error) => error.timestamp_sec === pendingSeek) || initialError;
      const seekInfo = resolveSeekTime(pendingSeek);
      video.currentTime = seekInfo.seekTime;
      video.pause();
      pendingSeek = null;
      updateVideoTip(item, seekInfo);
    }
  });

  renderList();
  renderDetail(initialError);
  seekTo(initialError);
}
