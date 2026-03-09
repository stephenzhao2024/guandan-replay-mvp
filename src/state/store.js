const STORE_KEY = "guandan-replay-mvp";

const defaultState = {
  currentTaskId: "",
  uploadedVideo: null,
  uploadedVideoObjectUrl: "",
  latestResult: null,
};

let state = loadState();

function loadState() {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY);
    return raw ? { ...defaultState, ...JSON.parse(raw) } : { ...defaultState };
  } catch {
    return { ...defaultState };
  }
}

function persist() {
  const serializable = {
    currentTaskId: state.currentTaskId,
    uploadedVideo: state.uploadedVideo,
    latestResult: state.latestResult,
  };
  window.sessionStorage.setItem(STORE_KEY, JSON.stringify(serializable));
}

export function getState() {
  return state;
}

export function setState(patch) {
  state = { ...state, ...patch };
  persist();
}

export function resetUpload() {
  if (state.uploadedVideoObjectUrl) {
    URL.revokeObjectURL(state.uploadedVideoObjectUrl);
  }
  state = {
    ...state,
    uploadedVideo: null,
    uploadedVideoObjectUrl: "",
  };
  persist();
}
