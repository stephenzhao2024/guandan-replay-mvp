const STORE_KEY = "guandan-replay-mvp";
const MAX_HISTORY = 6;

const defaultState = {
  currentTaskId: "",
  uploadedVideo: null,
  uploadedVideoFile: null,
  uploadedVideoObjectUrl: "",
  uploadScenario: "success",
  latestResult: null,
  latestAnalysis: null,
  latestRuntimeStatus: null,
  latestTaskLog: null,
  taskHistory: [],
};

let state = loadState();

function loadState() {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY);
    return raw ? { ...defaultState, ...JSON.parse(raw), uploadedVideoFile: null } : { ...defaultState };
  } catch {
    return { ...defaultState };
  }
}

function persist() {
  const serializable = {
    currentTaskId: state.currentTaskId,
    uploadedVideo: state.uploadedVideo,
    uploadScenario: state.uploadScenario,
    latestResult: state.latestResult,
    latestAnalysis: state.latestAnalysis,
    latestRuntimeStatus: state.latestRuntimeStatus,
    latestTaskLog: state.latestTaskLog,
    taskHistory: state.taskHistory,
  };
  window.sessionStorage.setItem(STORE_KEY, JSON.stringify(serializable));
}

function normalizeHistory(entries) {
  return (entries || [])
    .filter(Boolean)
    .sort((left, right) => {
      const leftTime = new Date(left.updatedAt || left.createdAt || 0).getTime();
      const rightTime = new Date(right.updatedAt || right.createdAt || 0).getTime();
      return rightTime - leftTime;
    })
    .slice(0, MAX_HISTORY);
}

export function getState() {
  return state;
}

export function setState(patch) {
  state = { ...state, ...patch };
  persist();
}

export function upsertTaskHistory(entry) {
  if (!entry?.taskId) {
    return;
  }

  const existing = state.taskHistory || [];
  const index = existing.findIndex((item) => item.taskId === entry.taskId);
  const nextEntry = {
    ...(index >= 0 ? existing[index] : {}),
    ...entry,
    updatedAt: entry.updatedAt || new Date().toISOString(),
  };
  const nextHistory = [...existing];
  if (index >= 0) {
    nextHistory[index] = nextEntry;
  } else {
    nextHistory.unshift(nextEntry);
  }
  state = {
    ...state,
    taskHistory: normalizeHistory(nextHistory),
  };
  persist();
}

export function removeTaskHistory(taskId) {
  if (!taskId) {
    return;
  }
  state = {
    ...state,
    taskHistory: normalizeHistory((state.taskHistory || []).filter((item) => item.taskId !== taskId)),
  };
  persist();
}

export function clearTaskHistory() {
  state = {
    ...state,
    taskHistory: [],
  };
  persist();
}

export function resetUpload() {
  if (state.uploadedVideoObjectUrl) {
    URL.revokeObjectURL(state.uploadedVideoObjectUrl);
  }
  state = {
    ...state,
    uploadedVideo: null,
    uploadedVideoFile: null,
    uploadedVideoObjectUrl: "",
    latestTaskLog: null,
  };
  persist();
}

export function resetSessionState() {
  if (state.uploadedVideoObjectUrl) {
    URL.revokeObjectURL(state.uploadedVideoObjectUrl);
  }
  state = { ...defaultState };
  window.sessionStorage.removeItem(STORE_KEY);
}
