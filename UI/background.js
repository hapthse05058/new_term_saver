// background.js – Service Worker

const DEFAULT_SETTINGS = {
  intervalMinutes: 30,
  bgColor: "#1a1a2e",
  textColor: "#e0e0ff",
  paused: false
};

// Initialize alarm on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["settings"], (res) => {
    const settings = res.settings || DEFAULT_SETTINGS;
    if (!res.settings) {
      chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
    }
    scheduleAlarm(settings.intervalMinutes);
  });
});

function scheduleAlarm(minutes) {
  chrome.alarms.clearAll(() => {
    chrome.alarms.create("vocabReminder", {
      delayInMinutes: minutes,
      periodInMinutes: minutes
    });
  });
}

// Listen for alarm
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "vocabReminder") return;

  chrome.storage.local.get(["settings", "vocabs"], (res) => {
    const settings = res.settings || DEFAULT_SETTINGS;
    if (settings.paused) return;

    const vocabs = res.vocabs || [];
    const active = vocabs.filter(v => !v.dismissed);
    if (active.length === 0) return;

    // Pick up to 5 random vocabs
    const shuffled = active.sort(() => Math.random() - 0.5).slice(0, 5);

    // Send to active tab
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: "SHOW_REMINDER",
          vocabs: shuffled,
          settings
        }).catch(() => {});
      }
    });
  });
});

// Listen for messages from content/popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "UPDATE_SETTINGS") {
    chrome.storage.local.set({ settings: msg.settings });
    scheduleAlarm(msg.settings.intervalMinutes);
    sendResponse({ ok: true });
  }

  if (msg.type === "GET_SETTINGS") {
    chrome.storage.local.get(["settings"], (res) => {
      sendResponse(res.settings || DEFAULT_SETTINGS);
    });
    return true;
  }

  if (msg.type === "SAVE_VOCAB") {
    chrome.storage.local.get(["vocabs"], (res) => {
      const vocabs = res.vocabs || [];
      vocabs.push({
        id: Date.now(),
        text: msg.text,
        savedAt: new Date().toISOString(),
        dismissed: false
      });
      chrome.storage.local.set({ vocabs }, () => sendResponse({ ok: true }));
    });
    return true;
  }

  if (msg.type === "DISMISS_VOCAB") {
    chrome.storage.local.get(["vocabs"], (res) => {
      const vocabs = (res.vocabs || []).map(v =>
        v.id === msg.id ? { ...v, dismissed: true } : v
      );
      chrome.storage.local.set({ vocabs }, () => sendResponse({ ok: true }));
    });
    return true;
  }

  if (msg.type === "ENABLE_VOCAB") {
    chrome.storage.local.get(["vocabs"], (res) => {
      const vocabs = (res.vocabs || []).map(v =>
        v.id === msg.id ? { ...v, dismissed: false } : v
      );
      chrome.storage.local.set({ vocabs }, () => sendResponse({ ok: true }));
    });
    return true;
  }

  if (msg.type === "GET_VOCABS") {
    chrome.storage.local.get(["vocabs"], (res) => {
      sendResponse(res.vocabs || []);
    });
    return true;
  }

  if (msg.type === "RESCHEDULE") {
    chrome.storage.local.get(["settings"], (res) => {
      const s = res.settings || DEFAULT_SETTINGS;
      scheduleAlarm(s.intervalMinutes);
      sendResponse({ ok: true });
    });
    return true;
  }
});
