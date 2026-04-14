// popup.js

let allVocabs = [];
let settings = {};
let currentFilter = "all";
let searchQuery = "";

const DEFAULT_SETTINGS = {
  intervalMinutes: 30,
  bgColor: "#1a1a2e",
  textColor: "#e0e0ff",
  paused: false
};

async function sendBg(type, payload = {}) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage({ type, ...payload }, resolve);
  });
}

function formatMinutes(m) {
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60), rem = m % 60;
  return rem ? `${h}g${rem}p` : `${h} giờ`;
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("vi-VN") + " " + d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

async function loadData() {
  allVocabs = await sendBg("GET_VOCABS") || [];
  settings = await sendBg("GET_SETTINGS") || DEFAULT_SETTINGS;
  renderList();
  renderSettings();
}

function getFilteredVocabs() {
  return allVocabs
    .filter(v => {
      if (currentFilter === "active") return !v.dismissed;
      if (currentFilter === "dismissed") return v.dismissed;
      return true;
    })
    .filter(v => !searchQuery || v.text.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => b.id - a.id);
}

function renderList() {
  const list = document.getElementById("vocab-list");
  const filtered = getFilteredVocabs();
  const total = allVocabs.length;

  document.getElementById("total-badge").textContent = `${total} từ`;

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">📭</span>${
      searchQuery ? "Không tìm thấy kết quả." : "Chưa có từ vựng nào.<br>Bôi đen văn bản trên trang web để lưu!"
    }</div>`;
    return;
  }

  list.innerHTML = filtered.map(v => `
    <div class="vocab-item${v.dismissed ? " dismissed" : ""}" data-id="${v.id}">
      <div style="flex:1">
        <div class="vocab-text">${escHtml(v.text)}</div>
        <div class="vocab-date">${formatDate(v.savedAt)}${v.dismissed ? " · 🚫 Đã dừng" : ""}</div>
      </div>
      <div style="display: flex; gap: 6px;">
        ${v.dismissed ? `<button class="vocab-enable" data-id="${v.id}" title="Bật lại">🔄</button>` : ""}
        <button class="vocab-del" data-id="${v.id}" title="Xóa">🗑</button>
      </div>
    </div>
  `).join("");

  list.querySelectorAll(".vocab-enable").forEach(btn => {
    btn.onclick = async () => {
      const id = parseInt(btn.dataset.id);
      await sendBg("ENABLE_VOCAB", { id });
      allVocabs = allVocabs.map(v => v.id === id ? { ...v, dismissed: false } : v);
      renderList();
      renderSettings();
    };
  });

  list.querySelectorAll(".vocab-del").forEach(btn => {
    btn.onclick = async () => {
      const id = parseInt(btn.dataset.id);
      await sendBg("DISMISS_VOCAB", { id });
      allVocabs = allVocabs.filter(v => v.id !== id);
      renderList();
      renderSettings();
    };
  });
}

function renderSettings() {
  document.getElementById("interval-display").textContent = `Mỗi ${formatMinutes(settings.intervalMinutes)}`;
  document.getElementById("bg-color-display").textContent = settings.bgColor;
  document.getElementById("text-color-display").textContent = settings.textColor;

  const total = allVocabs.length;
  const active = allVocabs.filter(v => !v.dismissed).length;
  document.getElementById("stat-total").textContent = total;
  document.getElementById("stat-active").textContent = active;

  const toggle = document.getElementById("toggle-pause");
  const dot = document.getElementById("status-dot");
  const statusText = document.getElementById("status-text");
  const settingStatusText = document.getElementById("setting-status-text");

  const isPaused = settings.paused;
  toggle.className = "toggle" + (isPaused ? "" : " on");
  dot.className = "status-dot" + (isPaused ? " paused" : "");
  statusText.textContent = isPaused ? "Nhắc nhở đang tạm dừng" : "Nhắc nhở đang hoạt động";
  settingStatusText.textContent = isPaused ? "Đang tạm dừng" : "Đang hoạt động";
}

function escHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Tabs ──
document.querySelectorAll(".tab").forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("tab-" + tab.dataset.tab).classList.add("active");
  };
});

// ── Filter chips ──
document.querySelectorAll(".filter-chip").forEach(chip => {
  chip.onclick = () => {
    document.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
    chip.classList.add("active");
    currentFilter = chip.dataset.filter;
    renderList();
  };
});

// ── Search ──
document.getElementById("search-input").oninput = (e) => {
  searchQuery = e.target.value;
  renderList();
};

// ── Toggle pause ──
document.getElementById("toggle-pause").onclick = async () => {
  settings.paused = !settings.paused;
  await sendBg("UPDATE_SETTINGS", { settings });
  if (!settings.paused) sendBg("RESCHEDULE", {});
  renderSettings();
};

// ── Interval setting click ──
const intervalRow = document.querySelector('[id="tab-settings"] .setting-row:nth-child(2)');
if (intervalRow) {
  intervalRow.style.cursor = 'pointer';
  intervalRow.onclick = async () => {
    // Open a dialog to change interval
    const presets = [
      { label: "5 phút", min: 5 },
      { label: "10 phút", min: 10 },
      { label: "15 phút", min: 15 },
      { label: "20 phút", min: 20 },
      { label: "30 phút", min: 30 },
      { label: "45 phút", min: 45 },
      { label: "1 giờ", min: 60 },
      { label: "2 giờ", min: 120 },
      { label: "3 giờ", min: 180 },
    ];
    
    let result = prompt(
      "Nhập chu kỳ nhắc lại (phút):\n" + presets.map(p => `${p.label} (${p.min})`).join("\n") + "\nHoặc nhập số phút tùy chỉnh:",
      settings.intervalMinutes.toString()
    );
    
    if (result && !isNaN(result)) {
      const minutes = parseInt(result);
      if (minutes > 0 && minutes <= 1440) {
        settings.intervalMinutes = minutes;
        await sendBg("UPDATE_SETTINGS", { settings });
        renderSettings();
      }
    }
  };
}

// ── Clear all ──
document.getElementById("clear-all-btn").onclick = async () => {
  if (!confirm("Bạn có chắc muốn xóa tất cả từ vựng không?")) return;
  chrome.storage.local.set({ vocabs: [] }, () => {
    allVocabs = [];
    renderList();
    renderSettings();
  });
};

loadData();
