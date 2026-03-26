var currentIndex = 0;
var playlist = [];
var isSequenceBound = false;
var tokens = document.querySelectorAll("#list .token");
var assetPrefix = "/assets/";
var videoPlayer = document.getElementById("videoPlayer");
var statusEl = document.getElementById("playStatus");

function updateStatus(text) {
  statusEl.textContent = text;
}

function clearHighlights() {
  tokens.forEach(function (item) {
    item.classList.remove("active");
  });
}

function buildPlaylist() {
  playlist = [];
  tokens = document.querySelectorAll("#list .token");

  tokens.forEach(function (item) {
    var tok = item.textContent.trim();
    if (!tok || tok === "No tokens yet") {
      return;
    }
    playlist.push(assetPrefix + encodeURIComponent(tok) + ".mp4");
  });
}

function playAt(index) {
  if (index >= playlist.length) {
    clearHighlights();
    updateStatus("Completed");
    videoPlayer.pause();
    return;
  }

  clearHighlights();
  tokens[index].classList.add("active");
  currentIndex = index;
  videoPlayer.src = playlist[index];
  videoPlayer.load();
  videoPlayer
    .play()
    .then(function () {
      updateStatus("Playing " + (index + 1) + " / " + playlist.length);
    })
    .catch(function () {
      updateStatus("Playback blocked by browser");
    });
}

function play() {
  buildPlaylist();
  if (!playlist.length) {
    updateStatus("No tokens to play");
    return;
  }

  if (!isSequenceBound) {
    videoPlayer.addEventListener("ended", function () {
      playAt(currentIndex + 1);
    });
    isSequenceBound = true;
  }

  playAt(0);
}

function playPause() {
  if (!playlist.length || videoPlayer.ended || videoPlayer.currentTime === 0) {
    play();
    return;
  }

  if (videoPlayer.paused) {
    videoPlayer.play();
    updateStatus("Playing " + (currentIndex + 1) + " / " + playlist.length);
  } else {
    videoPlayer.pause();
    updateStatus("Paused");
  }
}

function record() {
  var SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    updateStatus("Speech recognition not supported");
    alert("Speech recognition is not supported in this browser.");
    return;
  }

  var recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  updateStatus("Listening...");

  recognition.onresult = function (event) {
    document.getElementById("speechToText").value =
      event.results[0][0].transcript;
    updateStatus("Voice captured");
  };

  recognition.onerror = function () {
    updateStatus("Voice capture failed");
  };

  recognition.onend = function () {
    if (statusEl.textContent === "Listening...") {
      updateStatus("Idle");
    }
  };

  recognition.start();
}
