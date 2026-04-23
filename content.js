const API_KEY = "1ab1f8e8-4936-4922-877e-30fe8b136d72";
const API_URL = `https://api.cricapi.com/v1/currentMatches?apikey=${API_KEY}&offset=0`;

let allMatches = [];
let selectedType = "ALL";
let floatBox = null;
let sidebarCollapsed = false;

// ================= UI =================
const sidebar = document.createElement("div");
sidebar.id = "cricket-sidebar";

sidebar.innerHTML = `
  <button id="toggle-btn">&#10094;</button>

  <div class="sidebar-content">
    <div class="header">🏏 LIVE Cricket Tracker</div>

    <div class="topbar">
      <select id="filter">
        <option value="ALL">All Live</option>
        <option value="IPL">IPL Live</option>
        <option value="INTL">International Live</option>
      </select>
      <input id="search" type="text" placeholder="Search match..." />
    </div>

    <div id="suggestions"></div>
    <div id="matchList">Loading live matches...</div>
  </div>
`;

document.body.appendChild(sidebar);

// ================= COLLAPSE TOGGLE =================
document.getElementById("toggle-btn").addEventListener("click", () => {
  sidebarCollapsed = !sidebarCollapsed;
  sidebar.classList.toggle("collapsed", sidebarCollapsed);
  document.getElementById("toggle-btn").innerHTML = sidebarCollapsed ? "&#10095;" : "&#10094;";
});

// ================= STORAGE =================
function getPinned() {
  return new Promise(res => {
    chrome.storage.local.get(["pinned"], r => res(r.pinned || null));
  });
}

function setPinned(match) {
  chrome.storage.local.set({ pinned: match }, () => {
    showPinned(match);
  });
}

function removePinned() {
  chrome.storage.local.remove("pinned", () => {
    if (floatBox) floatBox.remove();
    floatBox = null;
    sidebar.style.display = "block";
    render();
  });
}

// ================= FETCH =================
async function fetchMatches() {
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    allMatches = data.data || [];
    render();
  } catch (err) {
    console.log("API error", err);
  }
}

// ================= LIVE DETECTION =================
function isLiveMatch(m) {
  const status = (m.status || "").toLowerCase();
  return (
    m.matchStarted === true &&
    !m.matchEnded &&
    !status.includes("result") &&
    !status.includes("won") &&
    !status.includes("abandoned") &&
    !status.includes("postponed")
  );
}

// ================= IPL =================
function isIPL(m) {
  const t = ((m.name || "") + " " + (m.series || "")).toLowerCase();
  return (
    t.includes("ipl") ||
    t.includes("indian premier league") ||
    t.includes("chennai") ||
    t.includes("mumbai") ||
    t.includes("rcb") ||
    t.includes("kkr") ||
    t.includes("delhi") ||
    t.includes("sunrisers")
  );
}

// ================= INTERNATIONAL =================
function isIntl(m) {
  return !isIPL(m);
}

// ================= MAIN RENDER =================
async function render() {
  const list = document.getElementById("matchList");
  if (!list) return;
  list.innerHTML = "";

  let matches = allMatches.filter(isLiveMatch);

  if (selectedType === "IPL") matches = matches.filter(isIPL);
  if (selectedType === "INTL") matches = matches.filter(isIntl);

  if (matches.length === 0) {
    list.innerHTML = `
      <div class="no-matches">
        ⚠ No LIVE matches right now<br/>
        <small>(or API has no active games)</small>
      </div>
    `;
    return;
  }

  matches.forEach(m => {
    list.appendChild(createMatch(m));
  });
}

// ================= MATCH CARD =================
function createMatch(match) {
  const div = document.createElement("div");
  div.className = "match";

  const scoreHtml = match.score && match.score.length
    ? match.score.map(s => `<span>${s.inning}: <b>${s.r}/${s.w}</b> (${s.o} ov)</span>`).join("<br/>")
    : "<span>Score updating...</span>";

  div.innerHTML = `
    <div class="match-name">${match.name}</div>
    <div class="match-meta">
      <span class="live-badge">● LIVE</span>
    </div>
    <div class="match-score">${scoreHtml}</div>
    <div class="match-status">${match.status}</div>
    <button class="pin">📌 Pin Match</button>
  `;

  div.querySelector(".pin").onclick = () => {
    setPinned(match);
  };

  return div;
}

// ================= PIN MODE =================
function showPinned(match) {
  sidebar.style.display = "none";

  if (floatBox) floatBox.remove();

  floatBox = document.createElement("div");
  floatBox.id = "floating-box";

  floatBox.innerHTML = `
    <div class="float-header">
      <span class="live-badge">● LIVE</span>
      <button id="unpin">✕</button>
    </div>
    <div class="float-name">${match.name}</div>

    <div class="float-section">
      <div class="float-label">🏏 Score</div>
      <div class="float-value">${formatScore(match)}</div>
    </div>

    <div class="float-section">
      <div class="float-label">⚡ Batting</div>
      <div class="float-value">${formatBatsmen(match)}</div>
    </div>

    <div class="float-status">${match.status}</div>
  `;

  document.body.appendChild(floatBox);
  document.getElementById("unpin").onclick = removePinned;
  makeDraggable(floatBox);
}

// ================= REFRESH FLOAT BOX =================
function refreshFloatBox(match) {
  if (!floatBox) return;

  const values = floatBox.querySelectorAll(".float-value");
  const statusEl = floatBox.querySelector(".float-status");
  const nameEl = floatBox.querySelector(".float-name");

  if (nameEl) nameEl.innerHTML = match.name;
  if (values[0]) values[0].innerHTML = formatScore(match);
  if (values[1]) values[1].innerHTML = formatBatsmen(match);
  if (statusEl) statusEl.innerHTML = match.status;

  // Flash border pink to show update
  floatBox.style.borderColor = "#e91e63";
  setTimeout(() => {
    if (floatBox) floatBox.style.borderColor = "#2e2e2e";
  }, 600);
}

// ================= SCORE =================
function formatScore(match) {
  if (!match.score || !match.score.length) return "Score not available";
  return match.score.map(s =>
    `<div>${s.inning}: <b>${s.r}/${s.w}</b> (${s.o} ov)</div>`
  ).join("");
}

// ================= BATSMEN =================
function formatBatsmen(match) {
  const innings = match.scorecard || match.innings;

  if (!innings || !Array.isArray(innings)) {
    return "Not available";
  }

  let out = "";
  innings.forEach(i => {
    if (i.batting) {
      i.batting.slice(0, 2).forEach(b => {
        out += `<div>${b.batsman || b.name}: <b>${b.r || b.runs}</b> (${b.b || b.balls})</div>`;
      });
    }
  });

  return out || "Not available";
}

// ================= DRAG =================
function makeDraggable(el) {
  let isDown = false, x = 0, y = 0;

  el.onmousedown = (e) => {
    if (e.target.id === "unpin") return;
    isDown = true;
    x = e.clientX - el.offsetLeft;
    y = e.clientY - el.offsetTop;
  };

  document.onmouseup = () => isDown = false;

  document.onmousemove = (e) => {
    if (!isDown) return;
    el.style.left = (e.clientX - x) + "px";
    el.style.top = (e.clientY - y) + "px";
  };
}

// ================= EVENTS =================
document.addEventListener("change", (e) => {
  if (e.target.id === "filter") {
    selectedType = e.target.value;
    render();
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    const val = e.target.value.toLowerCase();
    const box = document.getElementById("suggestions");
    box.innerHTML = "";
    if (!val) return;

    allMatches
      .filter(m => m.name.toLowerCase().includes(val))
      .slice(0, 6)
      .forEach(m => {
        const div = document.createElement("div");
        div.className = "suggestion";
        div.innerText = m.name;
        div.onclick = () => {
          setPinned(m);
          box.innerHTML = "";
          document.getElementById("search").value = "";
        };
        box.appendChild(div);
      });
  }
});

// ================= INIT =================
fetchMatches();

setInterval(async () => {
  await fetchMatches();

  // Refresh pinned float box with latest data
  const pinned = await getPinned();
  if (pinned && floatBox) {
    const updated = allMatches.find(m => m.id === pinned.id);
    if (updated) {
      chrome.storage.local.set({ pinned: updated });
      refreshFloatBox(updated);
    }
  }
}, 10000);