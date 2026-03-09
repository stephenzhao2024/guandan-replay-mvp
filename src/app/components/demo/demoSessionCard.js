function formatDemoTime(value) {
  if (!value) {
    return "刚刚";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "刚刚";
  }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hours}:${minutes}`;
}

function getLatestScenarioEntries(state) {
  const history = state.taskHistory || [];
  return {
    latestSuccess: history.find((item) => item.scenario === "success" && item.status === "completed"),
    latestFailure: history.find((item) => item.scenario === "failure" || item.status === "failed"),
    latestDemo: history.find((item) => item.scenario === "demo"),
  };
}

function renderShortcut(entry, fallbackHref, fallbackLabel, routeLabel) {
  if (!entry) {
    return `<a class="button ghost" href="${fallbackHref}">${fallbackLabel}</a>`;
  }

  const target = entry.scenario === "demo" ? "#/demo" : "#/result";
  return `<a class="button ghost" href="${target}">${routeLabel} · ${formatDemoTime(entry.updatedAt || entry.createdAt)}</a>`;
}

export function getDemoScenarioCounts(state) {
  const history = state.taskHistory || [];
  return {
    successCount: history.filter((item) => item.scenario === "success" && item.status === "completed").length,
    failureCount: history.filter((item) => item.scenario === "failure" || item.status === "failed").length,
    demoCount: history.filter((item) => item.scenario === "demo").length,
    lastItem: history[0] || null,
  };
}

export function renderScenarioShortcutGroup(state, options = {}) {
  const {
    successFallbackHref = "#/upload",
    successFallbackLabel = "准备成功态",
    failureFallbackHref = "#/upload",
    failureFallbackLabel = "准备失败态",
    demoFallbackHref = "#/demo",
    demoFallbackLabel = "打开示例态",
    successRouteLabel = "最近成功态",
    failureRouteLabel = "最近失败态",
    demoRouteLabel = "最近示例态",
  } = options;

  const { latestSuccess, latestFailure, latestDemo } = getLatestScenarioEntries(state);

  return `
    <div class="cockpit-shortcuts">
      ${renderShortcut(latestSuccess, successFallbackHref, successFallbackLabel, successRouteLabel)}
      ${renderShortcut(latestFailure, failureFallbackHref, failureFallbackLabel, failureRouteLabel)}
      ${renderShortcut(latestDemo, demoFallbackHref, demoFallbackLabel, demoRouteLabel)}
    </div>
  `;
}

export { formatDemoTime };
