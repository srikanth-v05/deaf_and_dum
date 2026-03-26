const cameraEl = document.getElementById("camera");
const canvasEl = document.getElementById("captureCanvas");
const ctx = canvasEl.getContext("2d", { willReadFrequently: false });
const cameraToggleBtn = document.getElementById("cameraToggle");
const saveOneBtn = document.getElementById("saveOneBtn");
const autoBtn = document.getElementById("autoBtn");
const nextLabelBtn = document.getElementById("nextLabelBtn");
const labelSelect = document.getElementById("labelSelect");
const datasetDirInput = document.getElementById("datasetDir");
const sampleEveryInput = document.getElementById("sampleEvery");
const targetCountInput = document.getElementById("targetCount");
const modeContainer = document.getElementById("modeContainer");
const statusEl = document.getElementById("status");
const countInfoEl = document.getElementById("countInfo");

const previewEls = {
  skeleton: document.getElementById("previewSkeleton"),
  gray: document.getElementById("previewGray"),
  binary: document.getElementById("previewBinary"),
  gray_with_drawing: document.getElementById("previewGrayDrawing"),
};

let stream = null;
let pollTimer = null;
let isSending = false;
let cameraRunning = false;
let pendingSave = false;
let autoEnabled = false;
let autoStartCount = 0;
let frameTick = 0;
let latestCounts = {};

function setStatus(message) {
  statusEl.textContent = message;
}

function fillLabels() {
  for (let code = 65; code <= 90; code += 1) {
    const ch = String.fromCharCode(code);
    const opt = document.createElement("option");
    opt.value = ch;
    opt.textContent = ch;
    labelSelect.appendChild(opt);
  }
  labelSelect.value = "A";
}

function getSelectedModes() {
  const boxes = Array.from(modeContainer.querySelectorAll("input[type='checkbox']"));
  const modes = boxes.filter((b) => b.checked).map((b) => b.value);
  return modes.length ? modes : ["skeleton"];
}

function getPrimaryMode() {
  const modes = getSelectedModes();
  return modes[0] || "skeleton";
}

function updateCountsInfo(counts) {
  latestCounts = counts || {};
  const text = [
    `skeleton=${latestCounts.skeleton ?? 0}`,
    `gray=${latestCounts.gray ?? 0}`,
    `binary=${latestCounts.binary ?? 0}`,
    `gray_with_drawing=${latestCounts.gray_with_drawing ?? 0}`,
  ].join(" | ");
  countInfoEl.textContent = `Counts: ${text}`;
}

function setPreview(mode, base64) {
  const el = previewEls[mode];
  if (!el) {
    return;
  }

  if (base64) {
    el.src = `data:image/jpeg;base64,${base64}`;
  } else {
    el.removeAttribute("src");
  }
}

function normalizePositiveInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function maybeStopAuto(counts) {
  if (!autoEnabled) {
    return;
  }

  const primaryMode = getPrimaryMode();
  const current = counts?.[primaryMode] ?? 0;
  const target = normalizePositiveInt(targetCountInput.value, 180);

  if (current - autoStartCount >= target) {
    autoEnabled = false;
    autoBtn.textContent = "Start Auto";
    setStatus(`Auto stopped: reached target (${target}) for ${primaryMode}.`);
  }
}

function updateFromResponse(data, saveAttempted) {
  const previews = data.previews || {};
  Object.keys(previewEls).forEach((mode) => {
    setPreview(mode, previews[mode]);
  });

  updateCountsInfo(data.counts || {});
  maybeStopAuto(data.counts || {});

  const savedModes = Object.keys(data.saved_files || {});
  if (savedModes.length) {
    setStatus(`Saved ${savedModes.join(", ")} for label ${data.label}.`);
    return;
  }

  if (saveAttempted && !data.has_hand) {
    setStatus("Save requested but no hand was detected.");
    return;
  }

  if (data.error) {
    setStatus(data.error);
    return;
  }

  setStatus(data.has_hand ? "Preview updated." : "No hand detected.");
}

async function sendFrame() {
  if (!cameraRunning || !stream || isSending || cameraEl.readyState < 2) {
    return;
  }

  isSending = true;
  frameTick += 1;

  const sampleEvery = normalizePositiveInt(sampleEveryInput.value, 3);
  const autoSaveThisFrame = autoEnabled && frameTick % sampleEvery === 0;
  const saveThisFrame = pendingSave || autoSaveThisFrame;
  pendingSave = false;

  try {
    ctx.drawImage(cameraEl, 0, 0, canvasEl.width, canvasEl.height);
    const image = canvasEl.toDataURL("image/jpeg", 0.82);

    const response = await fetch("/api/collector/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image,
        label: labelSelect.value,
        dataset_dir: datasetDirInput.value.trim() || "collected_data",
        save: saveThisFrame,
        modes: getSelectedModes(),
      }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "Collector request failed.");
    }

    const data = await response.json();
    updateFromResponse(data, saveThisFrame);
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  } finally {
    isSending = false;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(sendFrame, 260);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function startCamera() {
  if (cameraRunning) {
    return;
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });

    cameraEl.srcObject = stream;
    await cameraEl.play();

    cameraRunning = true;
    cameraToggleBtn.textContent = "Stop Camera";
    setStatus("Camera started.");
    startPolling();
  } catch (err) {
    setStatus(`Could not start camera: ${err.message}`);
  }
}

function stopCamera() {
  if (!cameraRunning) {
    return;
  }

  stopPolling();

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  stream = null;
  cameraEl.srcObject = null;
  cameraRunning = false;
  cameraToggleBtn.textContent = "Start Camera";
  setStatus("Camera stopped.");
}

function moveToNextLabel() {
  const current = labelSelect.value || "A";
  const nextCode = current.charCodeAt(0) + 1;
  labelSelect.value = nextCode > 90 ? "A" : String.fromCharCode(nextCode);
  setStatus(`Switched label to ${labelSelect.value}.`);
}

cameraToggleBtn.addEventListener("click", () => {
  if (cameraRunning) {
    stopCamera();
  } else {
    startCamera();
  }
});

saveOneBtn.addEventListener("click", () => {
  pendingSave = true;
  setStatus("Save queued for next processed frame.");
});

autoBtn.addEventListener("click", () => {
  autoEnabled = !autoEnabled;
  if (autoEnabled) {
    const primaryMode = getPrimaryMode();
    autoStartCount = latestCounts[primaryMode] ?? 0;
    autoBtn.textContent = "Stop Auto";
    setStatus(`Auto capture started for ${primaryMode}.`);
  } else {
    autoBtn.textContent = "Start Auto";
    setStatus("Auto capture stopped.");
  }
});

nextLabelBtn.addEventListener("click", moveToNextLabel);
window.addEventListener("beforeunload", stopCamera);

fillLabels();
updateCountsInfo({});
startCamera();
