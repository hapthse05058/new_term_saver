// content.js – Injected into every page

(function () {
  "use strict";

  /* ─── State ─── */
  let tooltip;
  let reminderEl = null;
  let countdownInterval = null;
  let currentSettings = {
    bgColor: "#1a1a2e",
    textColor: "#e0e0ff",
    intervalMinutes: 30,
  };
  let countdownSec = 10;

  const BG_PRESETS = [
    "#0f0f23",
    "#1a1a2e",
    "#0d1117",
    "#1a0a0a",
    "#0a1a0a",
    "#1a0f2e",
    "#2a1a0a",
    "#0a1a2a",
    "#1a1a1a",
    "#2d1b69",
    "#0a2a1a",
    "#1f0a2a",
    "#2a0a1a",
    "#0a0a2a",
    "#1a2a0a",
    "#2a1a1a",
    "#0f1f2a",
    "#1a0f1a",
    "#2a2a0a",
    "#0a1f1a",
  ];

  const TEXT_PRESETS = [
    "#e0e0ff",
    "#ffffff",
    "#a8b4ff",
    "#ffd6a5",
    "#b5f5b5",
    "#ffa8b0",
    "#a8f5ff",
    "#ffe0a8",
    "#d0a8ff",
    "#a8ffd6",
    "#ffb8a8",
    "#b8c8ff",
    "#d4ff9f",
    "#ffcce0",
    "#9fffcc",
    "#ffa0c0",
    "#c0e0ff",
    "#fff0a0",
    "#e0c0ff",
    "#a0ffd0",
  ];

  /* ─── Utils ─── */
  function sendBg(type, payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type, ...payload }, resolve);
    });
  }

  function showToast(msg) {
    const t = document.createElement("div");
    t.className = "vs-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  /* ─── Tooltip on text selection ─── */
  document.addEventListener("mouseup", (e) => {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : "";
    removeTooltip();
    if (!text || text.length < 2) return;
    if (reminderEl && reminderEl.contains(e.target)) return;

    const range = sel.getRangeAt(0).getBoundingClientRect();
    createTooltip(text, range);
  });

  document.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (tooltip && tooltip.contains(e.target)) {
      const text = window.getSelection()
        ? window.getSelection().toString().trim()
        : "";
      console.log("Đang gọi saveVocab...");
      saveVocab(text);
    }
    // removeTooltip();
  });

  function createTooltip(text, rect) {
    tooltip = document.createElement("div");
    tooltip.id = "vs-save-tooltip";
    tooltip.innerHTML = `<span class="vs-tt-icon">📌</span> Lưu "${text.slice(0, 40)}${text.length > 40 ? "…" : ""}"?`;

    // Position tooltip above the selected text
    let top = rect.top + window.scrollY - 35; // 35px above the text
    let left = rect.left + window.scrollX + (rect.width - 300) / 2; // Center horizontally
    
    // Ensure tooltip doesn't go off-screen
    left = Math.max(8, Math.min(left, window.innerWidth - 320));
    if (top < 50) {
      top = rect.bottom + window.scrollY + 8; // Show below if not enough space above
    }
    
    tooltip.style.top = top + "px";
    tooltip.style.left = left + "px";
    document.body.appendChild(tooltip);
  }

  function removeTooltip() {
    if (tooltip) {
      tooltip.remove();
      tooltip = null;
    }
  }

  async function saveVocab(text) {
    debugger;
    await sendBg("SAVE_VOCAB", { text });
    showToast(
      `✅ Đã lưu: "${text.slice(0, 30)}${text.length > 30 ? "…" : ""}"`,
    );
    removeTooltip();
  }

  /* ─── Reminder Cycle Management ─── */
  async function setChuKyNhacLai(minutes) {
    await sendBg("UPDATE_SETTINGS", {
      settings: { ...currentSettings, intervalMinutes: minutes }
    });
    showToast(`⏱️ Chu kỳ nhắc lại được đặt thành ${formatMinutes(minutes)}`);
  }

  /* ─── Reminder UI ─── */
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "SHOW_REMINDER") {
      currentSettings = msg.settings || currentSettings;
      showReminder(msg.vocabs, currentSettings);
    }
  });

  function showReminder(vocabs, settings) {
    removeReminder();

    reminderEl = document.createElement("div");
    reminderEl.id = "vs-reminder-container";
    reminderEl.innerHTML = buildReminderHTML(vocabs, settings);
    document.body.appendChild(reminderEl);

    applyColors(settings.bgColor, settings.textColor);
    bindReminderEvents(vocabs, settings);
    startCountdown(10);
  }

  function buildReminderHTML(vocabs, settings) {
    const items = vocabs
      .map(
        (v, i) => `
      <div class="vs-item" data-id="${v.id}">
        <span class="vs-item-num">0${i + 1}</span>
        <span class="vs-item-text">${escHtml(v.text)}</span>
        <button class="vs-item-close" data-id="${v.id}" title="Không nhắc lại">✕</button>
      </div>
    `,
      )
      .join("");

    return `
      <div class="vs-bg-layer" id="vs-bg-layer"></div>
      <div class="vs-noise"></div>
      <div class="vs-inner">
        <div class="vs-header">
          <div class="vs-header-left">
            <span class="vs-logo">📚</span>
            <div>
              <div class="vs-title">Nhắc nhở từ vựng</div>
              <div class="vs-countdown" id="vs-countdown">Tự đóng sau 10s</div>
            </div>
          </div>
          <div class="vs-header-right">
            <button class="vs-icon-btn" id="vs-settings-btn" title="Cài đặt">⚙️</button>
            <button class="vs-icon-btn" id="vs-close-main" title="Đóng">✕</button>
          </div>
        </div>

        <div class="vs-list">${items}</div>

        <div class="vs-progress-wrap">
          <div class="vs-progress-bar" id="vs-prog" style="width:100%"></div>
        </div>

        <div class="vs-footer">
          <button class="vs-btn vs-btn-stop" id="vs-btn-stop">⏸ Dừng nhắc</button>
          <button class="vs-btn vs-btn-remind" id="vs-btn-remind">🔁 Nhắc lại</button>
        </div>
      </div>

      <!-- Settings Panel -->
      <div class="vs-settings-panel" id="vs-settings-panel" style="display:none;">
        <div class="vs-settings-bg" id="vs-settings-bg"></div>
        <div class="vs-settings-inner">
          <div class="vs-settings-header">
            <span class="vs-settings-title">⚙️ Cài đặt</span>
            <button class="vs-icon-btn" id="vs-settings-close">✕</button>
          </div>
          <div class="vs-settings-body">
            <div class="vs-settings-item" id="vs-menu-interval">
              <span class="vs-settings-item-icon">⏱️</span>
              <span>Thời gian nhắc lại</span>
            </div>
            <div class="vs-settings-item" id="vs-menu-bgcolor">
              <span class="vs-settings-item-icon">🎨</span>
              <span>Đổi màu nền</span>
            </div>
            <div class="vs-settings-item" id="vs-menu-textcolor">
              <span class="vs-settings-item-icon">✏️</span>
              <span>Đổi màu chữ</span>
            </div>
            <div class="vs-settings-item" id="vs-menu-about">
              <span class="vs-settings-item-icon">ℹ️</span>
              <span>Giới thiệu</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Sub panels injected dynamically -->
    `;
  }

  function bindReminderEvents(vocabs, settings) {
    const el = reminderEl;

    // Close main
    el.querySelector("#vs-close-main").onclick = () => removeReminder();

    // Dismiss item
    el.querySelectorAll(".vs-item-close").forEach((btn) => {
      btn.onclick = async (e) => {
        const id = parseInt(e.currentTarget.dataset.id);
        await sendBg("DISMISS_VOCAB", { id });
        const item = el.querySelector(`.vs-item[data-id="${id}"]`);
        if (item) {
          item.style.opacity = "0";
          item.style.transform = "translateX(10px)";
          setTimeout(() => item.remove(), 200);
        }
        showToast("🗑️ Đã xóa khỏi danh sách nhắc");
      };
    });

    // Stop
    el.querySelector("#vs-btn-stop").onclick = () => {
      sendBg("UPDATE_SETTINGS", {
        settings: { ...currentSettings, paused: true },
      });
      showToast("⏸ Đã dừng nhắc nhở");
      removeReminder();
    };

    // Remind again
    el.querySelector("#vs-btn-remind").onclick = () => {
      sendBg("UPDATE_SETTINGS", {
        settings: { ...currentSettings, paused: false },
      });
      sendBg("RESCHEDULE", {});
      showToast(
        `🔁 Sẽ nhắc lại sau ${formatMinutes(currentSettings.intervalMinutes)}`,
      );
      removeReminder();
    };

    // Settings open
    el.querySelector("#vs-settings-btn").onclick = () => {
      el.querySelector("#vs-settings-panel").style.display = "";
      syncSettingsBg();
    };

    el.querySelector("#vs-settings-close").onclick = () => {
      el.querySelector("#vs-settings-panel").style.display = "none";
    };

    // Settings menu items
    el.querySelector("#vs-menu-interval").onclick = () =>
      showSubPanel("interval");
    el.querySelector("#vs-menu-bgcolor").onclick = () =>
      showSubPanel("bgcolor");
    el.querySelector("#vs-menu-textcolor").onclick = () =>
      showSubPanel("textcolor");
    el.querySelector("#vs-menu-about").onclick = () => showSubPanel("about");
  }

  function syncSettingsBg() {
    const bg = reminderEl.querySelector("#vs-settings-bg");
    if (bg) bg.style.background = currentSettings.bgColor + "ee";
  }

  function showSubPanel(type) {
    removeSubPanel();
    const panel = document.createElement("div");
    panel.className = "vs-sub-panel";
    panel.id = "vs-sub-panel";

    let bodyHTML = "";
    let title = "";

    if (type === "interval") {
      title = "⏱️ Thời gian nhắc lại";
      const presets = [
        { label: "5 phút", min: 5 },
        { label: "10 phút", min: 10 },
        { label: "15 phút", min: 15 },
        { label: "20 phút", min: 20 },
        { label: "30 phút", min: 30 },
        { label: "45 phút", min: 45 },
        { label: "1 giờ", min: 60 },
        { label: "1g30p", min: 90 },
        { label: "2 giờ", min: 120 },
        { label: "3 giờ", min: 180 },
        { label: "4 giờ", min: 240 },
        { label: "6 giờ", min: 360 },
      ];
      const chips = presets
        .map(
          (p) =>
            `<button class="vs-time-chip${currentSettings.intervalMinutes === p.min ? " active" : ""}" data-min="${p.min}">${p.label}</button>`,
        )
        .join("");
      bodyHTML = `
        <div class="vs-time-grid">${chips}</div>
        <div class="vs-custom-time">
          <label>TÙY CHỈNH</label>
          <div class="vs-custom-row">
            <input class="vs-custom-input" id="vs-custom-min" type="number" min="1" max="1440" value="${currentSettings.intervalMinutes}" placeholder="30">
            <span class="vs-custom-unit">phút</span>
          </div>
          <button class="vs-save-time-btn" id="vs-save-time">💾 Lưu cài đặt</button>
        </div>
      `;
    } else if (type === "bgcolor") {
      title = "🎨 Màu nền";
      bodyHTML = buildColorPicker("bg");
    } else if (type === "textcolor") {
      title = "✏️ Màu chữ";
      bodyHTML = buildColorPicker("text");
    } else if (type === "about") {
      title = "ℹ️ Giới thiệu";
      bodyHTML = `
        <div class="vs-about-content">
          <span class="vs-about-logo">📚</span>
          <div class="vs-about-name">VocabSaver</div>
          <div class="vs-about-ver">Phiên bản 1.0.0</div>
          <p class="vs-about-desc">
            Extension giúp bạn lưu và ôn tập từ vựng, khái niệm từ bất kỳ trang web nào. Bôi đen văn bản và lưu lại để được nhắc nhở định kỳ theo lịch của bạn.
          </p>
          <div class="vs-about-stats" id="vs-stats-wrap">
            <div class="vs-stat"><div class="vs-stat-num" id="vs-stat-total">…</div><div class="vs-stat-label">Đã lưu</div></div>
            <div class="vs-stat"><div class="vs-stat-num" id="vs-stat-active">…</div><div class="vs-stat-label">Đang nhắc</div></div>
            <div class="vs-stat"><div class="vs-stat-num" id="vs-stat-interval">${formatMinutes(currentSettings.intervalMinutes)}</div><div class="vs-stat-label">Chu kỳ</div></div>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="vs-sub-bg" id="vs-sub-bg"></div>
      <div class="vs-sub-inner">
        <div class="vs-sub-header">
          <button class="vs-sub-back" id="vs-sub-back">←</button>
          <span class="vs-sub-title">${title}</span>
        </div>
        <div class="vs-sub-body">${bodyHTML}</div>
      </div>
    `;

    reminderEl.appendChild(panel);

    // Style sub bg
    const subBg = panel.querySelector("#vs-sub-bg");
    subBg.style.background = currentSettings.bgColor + "f5";

    panel
      .querySelectorAll(
        ".vs-title, .vs-item-text, .vs-settings-title, .vs-sub-title,\
      .vs-settings-item, .vs-countdown, .vs-btn, .vs-time-chip, .vs-custom-unit,\
      .vs-about-name, .vs-about-desc, .vs-stat-num, .vs-stat-label, .vs-about-ver,\
      .vs-custom-color label, .vs-color-label, .vs-custom-time label, .vs-item-num",
      )
      .forEach((el) => {
        el.style.color = currentSettings.textColor;
      });

    panel.querySelector("#vs-sub-back").onclick = () => removeSubPanel();

    // Interval events
    if (type === "interval") {
      panel.querySelectorAll(".vs-time-chip").forEach((chip) => {
        chip.onclick = () => {
          panel
            .querySelectorAll(".vs-time-chip")
            .forEach((c) => c.classList.remove("active"));
          chip.classList.add("active");
          panel.querySelector("#vs-custom-min").value = chip.dataset.min;
        };
      });

      panel.querySelector("#vs-save-time").onclick = async () => {
        const val = parseInt(panel.querySelector("#vs-custom-min").value);
        if (!val || val < 1) return;
        currentSettings.intervalMinutes = val;
        await sendBg("UPDATE_SETTINGS", { settings: currentSettings });
        showToast(`⏱️ Đã đặt nhắc lại sau ${formatMinutes(val)}`);
        removeSubPanel();
      };
    }

    // Color picker events
    if (type === "bgcolor" || type === "textcolor") {
      const target = type === "bgcolor" ? "bg" : "text";
      panel.querySelectorAll(".vs-color-swatch").forEach((sw) => {
        sw.onclick = () => {
          panel
            .querySelectorAll(".vs-color-swatch")
            .forEach((s) => s.classList.remove("selected"));
          sw.classList.add("selected");
          const color = sw.dataset.color;
          if (target === "bg") {
            currentSettings.bgColor = color;
            applyColors(color, currentSettings.textColor);
          } else {
            currentSettings.textColor = color;
            applyColors(currentSettings.bgColor, color);
          }
          sendBg("UPDATE_SETTINGS", { settings: currentSettings });
        };
      });

      const customInput = panel.querySelector(".vs-color-input");
      if (customInput) {
        customInput.oninput = () => {
          const color = customInput.value;
          if (target === "bg") {
            currentSettings.bgColor = color;
            applyColors(color, currentSettings.textColor);
          } else {
            currentSettings.textColor = color;
            applyColors(currentSettings.bgColor, color);
          }
          sendBg("UPDATE_SETTINGS", { settings: currentSettings });
        };
      }
    }

    // About stats
    if (type === "about") {
      sendBg("GET_VOCABS", {}).then((vocabs) => {
        if (!vocabs) return;
        const total = vocabs.length;
        const active = vocabs.filter((v) => !v.dismissed).length;
        panel.querySelector("#vs-stat-total").textContent = total;
        panel.querySelector("#vs-stat-active").textContent = active;
      });
    }
  }

  function buildColorPicker(target) {
    const presets = target === "bg" ? BG_PRESETS : TEXT_PRESETS;
    const currentColor =
      target === "bg" ? currentSettings.bgColor : currentSettings.textColor;
    const swatches = presets
      .map(
        (c) =>
          `<div class="vs-color-swatch${c === currentColor ? " selected" : ""}" data-color="${c}" style="background:${c};"></div>`,
      )
      .join("");
    return `
      <span class="vs-color-label">Chọn màu nhanh</span>
      <div class="vs-color-grid">${swatches}</div>
      <div class="vs-custom-color">
        <label>Màu tùy chỉnh:</label>
        <input type="color" class="vs-color-input" value="${currentColor}">
      </div>
    `;
  }

  function removeSubPanel() {
    const p = document.getElementById("vs-sub-panel");
    if (p) p.remove();
  }

  function applyColors(bg, text) {
    if (!reminderEl) return;
    currentSettings.bgColor = bg;
    currentSettings.textColor = text;

    const bgLayer = reminderEl.querySelector("#vs-bg-layer");
    if (bgLayer) bgLayer.style.backgroundColor = bg;

    const settingsBg = reminderEl.querySelector("#vs-settings-bg");
    if (settingsBg) settingsBg.style.background = bg + "ee";

    // Apply text color to all text elements
    reminderEl
      .querySelectorAll(
        ".vs-title, .vs-item-text, .vs-settings-title,\
      .vs-countdown, .vs-item-num, .vs-settings-item, .vs-icon-btn",
      )
      .forEach((el) => {
        el.style.color = text;
      });
  }

  function startCountdown(seconds) {
    countdownSec = seconds;
    clearInterval(countdownInterval);
    const cntEl = reminderEl?.querySelector("#vs-countdown");
    const progEl = reminderEl?.querySelector("#vs-prog");

    countdownInterval = setInterval(() => {
      countdownSec--;
      if (cntEl) cntEl.textContent = `Tự đóng sau ${countdownSec}s`;
      if (progEl) progEl.style.width = (countdownSec / seconds) * 100 + "%";
      if (countdownSec <= 0) {
        clearInterval(countdownInterval);
        removeReminder();
      }
    }, 1000);
  }

  function removeReminder() {
    clearInterval(countdownInterval);
    if (reminderEl) {
      reminderEl.remove();
      reminderEl = null;
    }
  }

  /* ─── Helpers ─── */
  function escHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function formatMinutes(m) {
    if (m < 60) return `${m} phút`;
    const h = Math.floor(m / 60),
      rem = m % 60;
    return rem ? `${h}g${rem}p` : `${h} giờ`;
  }
})();
