import { sound, TICK_PROFILES, BUZZER_PRESETS } from "./audio.js";
import { launchConfetti } from "./confetti.js";

const FEEDBACK_STORAGE_KEY = "el7a2_olha_feedback_v1";

const TIMER_RANGES = {
  fast: { min: 30, max: 50 },
  normal: { min: 45, max: 75 },
  long: { min: 60, max: 90 },
};

const state = {
  packs: [],
  teamNamePool: [],
  selectedPackIds: new Set(),
  targetScore: 7,
  timerMode: "normal",
  soundEnabled: true,

  // Match state
  teamA: "Team Koshary",
  teamB: "Team Taameya",
  scoreA: 0,
  scoreB: 0,
  roundNumber: 1,
  matchGuessedTotal: 0,
  matchSkippedTotal: 0,

  // Deck state
  deck: [],
  usedInMatch: new Set(),

  // Active round state
  currentCard: null,
  roundHistory: [], // { text, status: 'guessed' | 'skipped' }
  roundDurationMs: 60000,
  roundElapsedMs: 0,
  lastFrameTs: 0,
  nextTickAtMs: 0,
  isPlaying: false,
  isPaused: false,
  rafId: null,

  // Feedback (Tester Mode)
  feedback: [],
  stopConfetti: null,
};

// ================= DOM REFERENCES =================
const $ = (id) => document.getElementById(id);

const screens = {
  setup: $("screen-setup"),
  ready: $("screen-ready"),
  play: $("screen-play"),
  buzzer: $("screen-buzzer"),
  victory: $("screen-victory"),
};

const urgencyRing = $("urgency-ring");
const toastEl = $("toast");

// ================= UTILITIES =================
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("toast--show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("toast--show");
  }, 2200);
}

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle("screen--active", key === name);
  });
  if (name !== "play") {
    setUrgencyStage(0);
  }
  if (name !== "victory" && state.stopConfetti) {
    state.stopConfetti();
    state.stopConfetti = null;
  }
}

function setUrgencyStage(stage) {
  urgencyRing.className = "urgency-ring";
  if (stage >= 1 && stage <= 4) {
    urgencyRing.classList.add(`urgency-ring--stage-${stage}`);
  }

  const dot = $("timer-pulse-dot");
  const statusText = $("play-status-text");
  if (!dot || !statusText) return;

  dot.className = "pulse-dot";
  if (stage === 2) {
    dot.classList.add("pulse-dot--warn");
    statusText.textContent = "Speeding up ⚡";
  } else if (stage === 3) {
    dot.classList.add("pulse-dot--danger");
    statusText.textContent = "Hurry! 🔥";
  } else if (stage === 4) {
    dot.classList.add("pulse-dot--danger");
    statusText.textContent = "Pass it now!! 🚨";
  } else {
    statusText.textContent = "Live";
  }
}

function openModal(id) {
  $(id)?.classList.remove("hidden");
}

function closeModal(id) {
  $(id)?.classList.add("hidden");
}

// ================= DATA & DECK =================
async function loadPacks() {
  try {
    const res = await fetch("./data/packs.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.packs = data.packs || [];
    state.teamNamePool = data.teamNamePool || [];
    state.selectedPackIds = new Set(state.packs.map((p) => p.id));
    renderPacks();
  } catch (err) {
    console.error("Failed to load packs:", err);
    $("selected-phrases-summary").textContent = "Failed to load decks — please refresh.";
  }
}

function renderPacks() {
  const container = $("packs-list");
  container.innerHTML = "";

  state.packs.forEach((pack) => {
    const selected = state.selectedPackIds.has(pack.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pack-card ${selected ? "pack-card--selected" : ""}`;
    btn.innerHTML = `
      <div class="pack-card__top">
        <span class="pack-card__icon">${pack.icon}</span>
        <span class="pack-card__check">✓</span>
      </div>
      <div class="pack-card__name">${pack.name}</div>
      <div class="pack-card__count">${pack.phrases.length} phrases</div>
    `;
    btn.addEventListener("click", () => {
      if (state.selectedPackIds.has(pack.id)) {
        state.selectedPackIds.delete(pack.id);
      } else {
        state.selectedPackIds.add(pack.id);
      }
      renderPacks();
    });
    container.appendChild(btn);
  });

  const totalPhrases = getSelectedPhrases().length;
  const allSelected = state.selectedPackIds.size === state.packs.length;
  $("btn-toggle-all-packs").textContent = allSelected ? "Clear All" : "Select All";
  $("selected-phrases-summary").textContent =
    totalPhrases > 0
      ? `${state.selectedPackIds.size} decks · ${totalPhrases} Egyptian phrases`
      : "Pick at least 1 deck to start";
  $("btn-start-game").disabled = totalPhrases === 0;
}

function getSelectedPhrases() {
  const list = [];
  for (const pack of state.packs) {
    if (!state.selectedPackIds.has(pack.id)) continue;
    for (const p of pack.phrases) {
      list.push({
        text: p.text,
        hint: p.hint || "",
        packName: `${pack.icon} ${pack.name}`,
        packId: pack.id,
      });
    }
  }
  return list;
}

function refillDeck() {
  const all = getSelectedPhrases();
  let remaining = all.filter((c) => !state.usedInMatch.has(c.text));
  if (remaining.length === 0) {
    state.usedInMatch.clear();
    remaining = all;
    showToast("Deck reshuffled 🔀");
  }
  state.deck = shuffle(remaining);
}

function drawNextCard() {
  if (state.deck.length === 0) {
    refillDeck();
  }
  const card = state.deck.pop();
  state.usedInMatch.add(card.text);
  state.currentCard = card;
  renderCurrentCard();
}

function renderCurrentCard() {
  const card = state.currentCard;
  if (!card) return;

  $("card-category").textContent = card.packName;
  $("card-text").textContent = card.text;

  const hintBtn = $("btn-show-hint");
  const hintText = $("card-hint");
  hintText.classList.add("hidden");
  hintText.textContent = card.hint || "";

  if (card.hint) {
    hintBtn.classList.remove("hidden");
  } else {
    hintBtn.classList.add("hidden");
  }

  const cardEl = $("phrase-card");
  cardEl.classList.remove("phrase-card--pop");
  void cardEl.offsetWidth;
  cardEl.classList.add("phrase-card--pop");
}

// ================= MATCH & ROUND FLOW =================
function syncTeamNamesFromInputs() {
  const a = $("input-team-a").value.trim() || "Team A";
  const b = $("input-team-b").value.trim() || "Team B";
  state.teamA = a;
  state.teamB = b;
}

function startNewMatch() {
  sound.unlock();
  syncTeamNamesFromInputs();

  state.scoreA = 0;
  state.scoreB = 0;
  state.roundNumber = 1;
  state.matchGuessedTotal = 0;
  state.matchSkippedTotal = 0;
  state.usedInMatch.clear();
  refillDeck();

  openReadyScreen();
}

function openReadyScreen() {
  $("ready-round-num").textContent = state.roundNumber;
  $("ready-name-a").textContent = state.teamA;
  $("ready-name-b").textContent = state.teamB;
  $("ready-desc-a").textContent = state.teamA;
  $("ready-desc-b").textContent = state.teamB;
  $("ready-score-a").textContent = state.scoreA;
  $("ready-score-b").textContent = state.scoreB;
  $("ready-target").textContent = state.targetScore;
  showScreen("ready");
}

function beginRound() {
  sound.unlock();
  sound.cancelPreview();
  sound.resetTickCounter();
  const range = TIMER_RANGES[state.timerMode] || TIMER_RANGES.normal;
  const randomSeconds = range.min + Math.random() * (range.max - range.min);

  state.roundDurationMs = Math.round(randomSeconds * 1000);
  state.roundElapsedMs = 0;
  state.nextTickAtMs = 0;
  state.roundHistory = [];
  state.isPlaying = true;
  state.isPaused = false;

  $("play-name-a").textContent = state.teamA;
  $("play-name-b").textContent = state.teamB;
  $("play-score-a").textContent = state.scoreA;
  $("play-score-b").textContent = state.scoreB;

  drawNextCard();
  showScreen("play");

  state.lastFrameTs = performance.now();
  state.rafId = requestAnimationFrame(tickLoop);
}

function getStageAndInterval(progress) {
  if (progress < 0.55) return { stage: 1, intervalMs: 950 };
  if (progress < 0.78) return { stage: 2, intervalMs: 520 };
  if (progress < 0.91) return { stage: 3, intervalMs: 280 };
  return { stage: 4, intervalMs: 145 };
}

function tickLoop(nowTs) {
  if (!state.isPlaying || state.isPaused) return;

  const delta = Math.min(nowTs - state.lastFrameTs, 250);
  state.lastFrameTs = nowTs;
  state.roundElapsedMs += delta;

  const progress = state.roundElapsedMs / state.roundDurationMs;

  if (progress >= 1) {
    triggerBuzzer();
    return;
  }

  const { stage, intervalMs } = getStageAndInterval(progress);
  setUrgencyStage(stage);

  if (state.roundElapsedMs >= state.nextTickAtMs) {
    sound.playTick(stage);
    state.nextTickAtMs = state.roundElapsedMs + intervalMs;
  }

  state.rafId = requestAnimationFrame(tickLoop);
}

let passBannerTimer = null;
function flashPassBanner() {
  const banner = $("pass-banner");
  banner.classList.add("pass-banner--show");
  clearTimeout(passBannerTimer);
  passBannerTimer = setTimeout(() => {
    banner.classList.remove("pass-banner--show");
  }, 850);
}

function handleGotIt() {
  if (!state.isPlaying || state.isPaused) return;
  sound.playGotIt();
  if (state.currentCard) {
    state.roundHistory.push({ text: state.currentCard.text, status: "guessed" });
    state.matchGuessedTotal++;
  }
  flashPassBanner();
  drawNextCard();
}

function handleSkip() {
  if (!state.isPlaying || state.isPaused) return;
  sound.playSkip();
  if (state.currentCard) {
    state.roundHistory.push({ text: state.currentCard.text, status: "skipped" });
    state.matchSkippedTotal++;
  }
  drawNextCard();
}

function pauseRound(showPauseModal = true) {
  if (!state.isPlaying || state.isPaused) return;
  state.isPaused = true;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  if (showPauseModal) {
    openModal("modal-pause");
  }
}

function resumeRound() {
  if (!state.isPlaying || !state.isPaused) return;
  closeModal("modal-pause");
  state.isPaused = false;
  state.lastFrameTs = performance.now();
  state.rafId = requestAnimationFrame(tickLoop);
}

function abortRound() {
  state.isPlaying = false;
  state.isPaused = false;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  closeModal("modal-pause");
  openReadyScreen();
}

function triggerBuzzer() {
  state.isPlaying = false;
  state.isPaused = false;
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }

  sound.playBuzzer();

  $("buzzer-last-phrase").textContent = state.currentCard ? state.currentCard.text : "—";
  $("award-name-a").textContent = state.teamA;
  $("award-name-b").textContent = state.teamB;

  const guessed = state.roundHistory.filter((h) => h.status === "guessed").length;
  const skipped = state.roundHistory.filter((h) => h.status === "skipped").length;
  $("recap-stats").textContent = `${guessed} got · ${skipped} skipped`;

  const recapList = $("recap-list");
  recapList.innerHTML = "";
  if (state.roundHistory.length === 0) {
    recapList.innerHTML = `<span class="recap-chip recap-chip--skipped">No phrases guessed this round</span>`;
  } else {
    state.roundHistory.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = `recap-chip recap-chip--${item.status} arabic-text`;
      chip.dir = "rtl";
      chip.textContent = item.status === "guessed" ? `✓ ${item.text}` : item.text;
      recapList.appendChild(chip);
    });
  }

  showScreen("buzzer");
}

function awardPoint(team) {
  if (team === "A") state.scoreA++;
  if (team === "B") state.scoreB++;

  if (state.scoreA >= state.targetScore || state.scoreB >= state.targetScore) {
    showVictoryScreen();
    return;
  }

  if (team === "A" || team === "B") {
    state.roundNumber++;
  }
  openReadyScreen();
}

function showVictoryScreen() {
  const winner = state.scoreA >= state.targetScore ? state.teamA : state.teamB;
  $("victory-winner-name").textContent = winner;
  $("final-name-a").textContent = state.teamA;
  $("final-name-b").textContent = state.teamB;
  $("final-score-a").textContent = state.scoreA;
  $("final-score-b").textContent = state.scoreB;
  $("victory-stats").textContent = `${state.matchGuessedTotal} guessed · ${state.matchSkippedTotal} skipped`;

  showScreen("victory");
  sound.playVictory();
  state.stopConfetti = launchConfetti($("confetti-canvas"));
}

// ================= SOUND LAB (TEMPORARY TESTER) =================
function renderSoundLab() {
  const tickList = $("tick-options-list");
  if (tickList) {
    tickList.innerHTML = "";
    TICK_PROFILES.forEach((profile) => {
      const active = profile.id === sound.tickId;
      const row = document.createElement("div");
      row.className = `buzzer-row ${active ? "buzzer-row--active" : ""}`;
      row.innerHTML = `
        <div class="buzzer-row__info">
          <span class="buzzer-row__name">${profile.icon} ${profile.name}${active ? " ✓" : ""}</span>
          <span class="buzzer-row__desc">${profile.desc}</span>
        </div>
        <button type="button" class="buzzer-row__play" aria-label="Preview ${profile.name}">▶</button>
      `;

      row.addEventListener("click", (e) => {
        if (e.target.closest(".buzzer-row__play")) return;
        sound.setTickProfile(profile.id, false);
        renderSoundLab();
        sound.previewFullArc(profile.id, sound.buzzerId);
      });

      row.querySelector(".buzzer-row__play").addEventListener("click", (e) => {
        e.stopPropagation();
        sound.previewFullArc(profile.id, sound.buzzerId);
      });

      tickList.appendChild(row);
    });
  }

  const chipList = $("buzzer-chips-list");
  if (chipList) {
    chipList.innerHTML = "";
    BUZZER_PRESETS.forEach((preset) => {
      const active = preset.id === sound.buzzerId;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `buzzer-chip ${active ? "buzzer-chip--active" : ""}`;
      chip.textContent = `${preset.icon} ${preset.name}`;
      chip.addEventListener("click", () => {
        sound.setBuzzer(preset.id);
        renderSoundLab();
        sound.playBuzzer(preset.id);
      });
      chipList.appendChild(chip);
    });
  }
}

function toggleSound() {
  sound.unlock();
  state.soundEnabled = !state.soundEnabled;
  sound.setEnabled(state.soundEnabled);
  const icon = state.soundEnabled ? "🔊" : "🔇";
  $("btn-sound-toggle").textContent = icon;
  $("btn-ready-sound").textContent = icon;
  showToast(state.soundEnabled ? "Sound on 🔊" : "Muted 🔇");
}

// ================= TESTER FEEDBACK MODE =================
function loadFeedback() {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    state.feedback = raw ? JSON.parse(raw) : [];
  } catch {
    state.feedback = [];
  }
  updateFeedbackBadge();
}

function saveFeedback() {
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(state.feedback));
  } catch {
    // Ignore storage quota errors
  }
  updateFeedbackBadge();
}

function updateFeedbackBadge() {
  $("flagged-count-badge").textContent = state.feedback.length;
}

function openFlagModalForCurrentCard() {
  if (!state.currentCard) return;
  pauseRound(false);
  $("flag-phrase-preview").textContent = state.currentCard.text;
  openModal("modal-flag");
}

function recordPhraseFeedback(reason) {
  if (!state.currentCard) return;
  state.feedback.unshift({
    text: state.currentCard.text,
    pack: state.currentCard.packName,
    reason,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  });
  saveFeedback();
  closeModal("modal-flag");
  showToast(`Tagged: ${reason}`);
  resumeRound();
}

function openFeedbackDrawer() {
  const container = $("feedback-items-container");
  container.innerHTML = "";
  if (state.feedback.length === 0) {
    container.innerHTML = `<p class="modal__text" style="text-align:center;padding:10px 0;">No flagged phrases yet. Tap 🚩 while playing to tag any phrase.</p>`;
  } else {
    state.feedback.forEach((item) => {
      const row = document.createElement("div");
      row.className = "feedback-item";
      row.innerHTML = `
        <span class="feedback-item__phrase arabic-text" dir="rtl">${item.text}</span>
        <span class="feedback-item__reason">${item.reason}</span>
      `;
      container.appendChild(row);
    });
  }
  openModal("modal-feedback-list");
}

// ================= EVENTS WIRING =================
function wireEvents() {
  // Setup controls
  $("btn-how-to-play").addEventListener("click", () => openModal("modal-rules"));
  $("btn-sound-toggle").addEventListener("click", toggleSound);
  $("btn-ready-sound").addEventListener("click", toggleSound);
  $("btn-feedback-drawer").addEventListener("click", openFeedbackDrawer);

  $("btn-open-sound-lab").addEventListener("click", () => {
    renderSoundLab();
    openModal("modal-sound-lab");
  });
  $("btn-preview-combo").addEventListener("click", () => {
    sound.previewFullArc();
  });

  $("btn-randomize-teams").addEventListener("click", () => {
    if (state.teamNamePool.length < 2) return;
    const picked = shuffle(state.teamNamePool);
    $("input-team-a").value = picked[0];
    $("input-team-b").value = picked[1];
  });

  $("btn-toggle-all-packs").addEventListener("click", () => {
    if (state.selectedPackIds.size === state.packs.length) {
      state.selectedPackIds.clear();
    } else {
      state.selectedPackIds = new Set(state.packs.map((p) => p.id));
    }
    renderPacks();
  });

  // Segmented controls (targetScore & timerMode)
  document.querySelectorAll(".segmented").forEach((group) => {
    const setting = group.dataset.setting;
    group.querySelectorAll(".segmented__btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        group.querySelectorAll(".segmented__btn").forEach((b) =>
          b.classList.remove("segmented__btn--active")
        );
        btn.classList.add("segmented__btn--active");
        const val = btn.dataset.value;
        if (setting === "targetScore") state.targetScore = Number(val);
        if (setting === "timerMode") state.timerMode = val;
      });
    });
  });

  $("btn-start-game").addEventListener("click", startNewMatch);

  // Ready screen
  $("btn-ready-home").addEventListener("click", () => showScreen("setup"));
  $("btn-begin-round").addEventListener("click", beginRound);

  // Play screen
  $("btn-got-it").addEventListener("click", handleGotIt);
  $("btn-skip").addEventListener("click", handleSkip);
  $("btn-pause").addEventListener("click", () => pauseRound(true));
  $("btn-flag-phrase").addEventListener("click", openFlagModalForCurrentCard);

  $("btn-show-hint").addEventListener("click", () => {
    $("btn-show-hint").classList.add("hidden");
    $("card-hint").classList.remove("hidden");
  });

  // Pause modal
  $("btn-resume").addEventListener("click", resumeRound);
  $("btn-abort-round").addEventListener("click", abortRound);

  // Buzzer screen
  $("btn-award-a").addEventListener("click", () => awardPoint("A"));
  $("btn-award-b").addEventListener("click", () => awardPoint("B"));
  $("btn-award-none").addEventListener("click", () => awardPoint(null));

  // Victory screen
  $("btn-play-again").addEventListener("click", startNewMatch);
  $("btn-victory-home").addEventListener("click", () => showScreen("setup"));

  // Flag modal options
  document.querySelectorAll(".flag-opt").forEach((btn) => {
    btn.addEventListener("click", () => recordPhraseFeedback(btn.dataset.reason));
  });

  // Feedback drawer actions
  $("btn-copy-feedback").addEventListener("click", async () => {
    if (state.feedback.length === 0) {
      showToast("No notes to copy");
      return;
    }
    const text = state.feedback
      .map((f) => `- [${f.reason}] ${f.text} (${f.pack})`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied! Paste them in chat 📋");
    } catch {
      showToast("Select and copy from the list");
    }
  });

  $("btn-clear-feedback").addEventListener("click", () => {
    state.feedback = [];
    saveFeedback();
    openFeedbackDrawer();
    showToast("Cleared");
  });

  // Generic modal close triggers
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = el.dataset.close;
      closeModal(target);
      if (target === "modal-sound-lab") {
        sound.cancelPreview();
      }
      if (target === "modal-flag" && state.isPlaying && state.isPaused) {
        resumeRound();
      }
    });
  });

  // Desktop keyboard shortcuts for fast testing
  window.addEventListener("keydown", (e) => {
    if (!state.isPlaying) return;
    if (e.code === "Space" || e.code === "Enter") {
      if (!state.isPaused) {
        e.preventDefault();
        handleGotIt();
      }
    } else if (e.key === "s" || e.key === "S" || e.code === "ArrowLeft") {
      if (!state.isPaused) handleSkip();
    } else if (e.key === "p" || e.key === "P" || e.code === "Escape") {
      state.isPaused ? resumeRound() : pauseRound(true);
    }
  });

  // Auto-pause if user switches phone app/tab mid-round
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.isPlaying && !state.isPaused) {
      pauseRound(true);
    }
  });
}

// ================= INIT =================
loadFeedback();
wireEvents();
loadPacks();

if ("serviceWorker" in navigator && window.location.protocol === "https:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
