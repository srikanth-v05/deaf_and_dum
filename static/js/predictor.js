const cameraEl = document.getElementById("camera");
const canvasEl = document.getElementById("captureCanvas");
const ctx = canvasEl.getContext("2d", { willReadFrequently: false });
const skeletonEl = document.getElementById("skeletonImage");
const symbolEl = document.getElementById("symbol");
const groupsEl = document.getElementById("groups");
const statusEl = document.getElementById("status");
const cameraToggleBtn = document.getElementById("cameraToggle");

let stream = null;
let pollTimer = null;
let isSending = false;
let cameraRunning = false;

function setStatus(message) {
  statusEl.textContent = message;
}

function updateState(data) {
  symbolEl.textContent = (data.symbol || "-").toString();

  const groups = Array.isArray(data.group_top3) ? data.group_top3 : [];
  groupsEl.textContent = groups.length ? groups.join(" , ") : "-";

  if (data.skeleton_image) {
    skeletonEl.src = `data:image/jpeg;base64,${data.skeleton_image}`;
  } else {
    skeletonEl.removeAttribute("src");
  }

  setStatus(data.has_hand ? "Prediction updated." : "No hand detected.");
}

async function sendFrame() {
  if (!cameraRunning || isSending || !stream) {
    return;
  }

  if (cameraEl.readyState < 2) {
    return;
  }

  isSending = true;

  try {
    ctx.drawImage(cameraEl, 0, 0, canvasEl.width, canvasEl.height);
    const image = canvasEl.toDataURL("image/jpeg", 0.8);

    const response = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "Prediction request failed.");
    }

    const data = await response.json();
    updateState(data);
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  } finally {
    isSending = false;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(sendFrame, 280);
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

  cameraEl.srcObject = null;
  stream = null;
  cameraRunning = false;
  cameraToggleBtn.textContent = "Start Camera";
  setStatus("Camera stopped.");
}

cameraToggleBtn.addEventListener("click", () => {
  if (cameraRunning) {
    stopCamera();
  } else {
    startCamera();
  }
});

window.addEventListener("beforeunload", stopCamera);
startCamera();
