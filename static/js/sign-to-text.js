const cameraEl = document.getElementById("camera");
const canvasEl = document.getElementById("captureCanvas");
const ctx = canvasEl.getContext("2d", { willReadFrequently: false });
const skeletonEl = document.getElementById("skeletonImage");
const symbolEl = document.getElementById("symbol");
const sentenceEl = document.getElementById("sentence");
const statusEl = document.getElementById("status");
const cameraToggleBtn = document.getElementById("cameraToggle");
const clearBtn = document.getElementById("clearBtn");
const speakBtn = document.getElementById("speakBtn");
const suggestionButtons = Array.from(document.querySelectorAll(".btn-suggestion"));

let stream = null;
let pollTimer = null;
let isSending = false;
let cameraRunning = false;

function setStatus(message) {
  statusEl.textContent = message;
}

function setDefaultSuggestions() {
  suggestionButtons.forEach((btn, i) => {
    btn.textContent = `Suggestion ${i + 1}`;
    btn.disabled = true;
  });
}

function updateState(data) {
  symbolEl.textContent = (data.symbol || "-").toString();
  sentenceEl.textContent = data.sentence || " ";

  if (data.skeleton_image) {
    skeletonEl.src = `data:image/jpeg;base64,${data.skeleton_image}`;
  } else {
    skeletonEl.removeAttribute("src");
  }

  const suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
  suggestionButtons.forEach((btn, i) => {
    const label = (suggestions[i] || "").trim();
    if (label) {
      btn.textContent = label.toUpperCase();
      btn.disabled = false;
    } else {
      btn.textContent = `Suggestion ${i + 1}`;
      btn.disabled = true;
    }
  });

  if (data.has_hand) {
    setStatus("Hand detected and prediction updated.");
  } else {
    setStatus("No hand detected. Keep your hand inside the frame.");
  }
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
  if (pollTimer) {
    clearInterval(pollTimer);
  }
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

async function clearSentence() {
  try {
    const response = await fetch("/api/clear", { method: "POST" });
    const data = await response.json();
    updateState(data);
    setStatus("Sentence cleared.");
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  }
}

function speakSentence() {
  const text = sentenceEl.textContent.trim();
  if (!text) {
    setStatus("Nothing to speak yet.");
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.95;
  utterance.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

async function applySuggestion(index) {
  try {
    const response = await fetch("/api/suggestion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "Could not apply suggestion.");
    }

    const data = await response.json();
    updateState(data);
    setStatus("Suggestion applied.");
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  }
}

cameraToggleBtn.addEventListener("click", () => {
  if (cameraRunning) {
    stopCamera();
  } else {
    startCamera();
  }
});

clearBtn.addEventListener("click", clearSentence);
speakBtn.addEventListener("click", speakSentence);

suggestionButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const idx = Number(btn.dataset.index || 1);
    applySuggestion(idx);
  });
});

window.addEventListener("beforeunload", () => {
  stopCamera();
});

setDefaultSuggestions();
startCamera();
