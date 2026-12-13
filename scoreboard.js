const el = id => document.getElementById(id);
const preview = Boolean(document.querySelector('meta[name="sample-dashboard"]'));
const token = sessionStorage.getItem("pm-referral-session");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const SVG = "http://www.w3.org/2000/svg";
const money = cents => (cents / 100).toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2,
});
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const ordinal = n => n + ({one:"st",two:"nd",few:"rd",other:"th"}[new Intl.PluralRules("en",{type:"ordinal"}).select(n)]);

async function request(action) {
  const response = await fetch("/api/referrals/" + action, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, event: "january-sprint-2027" }), cache: "no-store",
  });
  if (!response.ok) {
    const error = new Error("Dashboard request failed");
    error.status = response.status;
    throw error;
  }
  return response.json();
}
function navigate() {
  const assets = location.hash === "#assets";
  el("standings").hidden = assets;
  el("assets").hidden = !assets;
  for (const [id, active] of [["assets-tab", assets], ["board-tab", !assets]])
    active ? el(id).setAttribute("aria-current", "page") : el(id).removeAttribute("aria-current");
}
function tag(type, className, text) {
  const node = document.createElement(type);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function svg(type, attrs) {
  const node = document.createElementNS(SVG, type);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
const initials = name => name.split(/\s+/).map(part => part[0]).slice(0, 2).join("");
function avatar(row) {
  const tone = Array.from(row.name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5;
  const ring = row.rank <= 3 && row.cents > 0 ? " ring-" + row.rank : "";
  const node = tag("span", "avatar tone-" + tone + ring, initials(row.name));
  node.setAttribute("aria-hidden", "true");
  return node;
}

// Numbers roll up to their new value instead of snapping.
const shown = new Map();
function countTo(id, value, format = n => Math.round(n).toLocaleString("en-US")) {
  const node = el(id);
  const from = shown.get(id);
  shown.set(id, value);
  if (from === undefined || from === value || reducedMotion.matches) { node.textContent = format(value); return; }
  const start = performance.now();
  const wholeDollars = Number.isInteger(from) && Number.isInteger(value) && from % 100 === 0 && value % 100 === 0;
  const step = now => {
    const t = Math.min(1, (now - start) / 900);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = from + (value - from) * eased;
    node.textContent = format(t === 1 ? value : wholeDollars ? Math.round(current / 100) * 100 : Math.round(current));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const snapshotKey = "pm-january-standing";
let lastStanding;
function renderStanding(board) {
  const mine = board.rows.find(row => row.yours);
  const seats = mine?.seats ?? 0;
  const tied = Boolean(mine && board.rows.some(row => row !== mine && row.rank === mine.rank));
  const current = { viewer: board.viewerKey, rank: mine?.rank, cents: mine?.cents ?? 0, seats, tied };
  let previous = lastStanding;
  if (!previous) {
    try { previous = JSON.parse(localStorage.getItem(snapshotKey)); } catch { /* Storage is optional. */ }
  }
  const sameViewer = Boolean(board.viewerKey && previous?.viewer === board.viewerKey);
  const movedUp = sameViewer && seats > 0 && (current.rank < previous.rank ||
    (previous.tied && !tied && current.rank === previous.rank && seats > previous.seats));
  const firstReferral = sameViewer && previous.seats === 0 && seats > 0;
  el("standing-rank").textContent = seats && mine ? "#" + mine.rank : "—";
  const update = el("standing-update");
  let moment = "";
  if (firstReferral) moment = "Your first referral is in.";
  else if (movedUp) moment = (previous.tied && current.rank === previous.rank ? "You broke the tie for " : "You moved into ") + ordinal(mine.rank) + ".";
  update.classList.toggle("moment", Boolean(moment));
  el("standing-rank").closest("article").classList.toggle("rank-pop", Boolean(moment));
  if (moment) update.textContent = moment;
  else if (!sameViewer || !lastStanding || seats !== previous.seats || tied !== previous.tied || current.rank !== previous.rank) {
    update.textContent = !seats ? "Share your link to get on the board." :
      tied ? "Tied for " + ordinal(mine.rank) + " on revenue." :
      mine.rank === 1 ? "You lead the team." : ordinal(mine.rank) + " place · " + money(mine.cents);
  }
  const goal = seats === 0 ? 1 : seats < 5 ? 5 : Math.floor(seats / 5) * 5 + 5;
  el("standing-goal").textContent = seats + " / " + plural(goal, "seat", "seats") + " to next milestone";
  el("standing-bar").style.width = (100 * seats / goal) + "%";
  lastStanding = current;
  if (board.viewerKey) {
    try { localStorage.setItem(snapshotKey, JSON.stringify(current)); } catch { /* Storage is optional. */ }
  }
  return { movedUp, firstReferral, moment };
}

function renderRace(rows) {
  const mine = rows.find(row => row.yours);
  const text = el("personal");
  if (!mine) { text.textContent = "Your standing appears when you join the event."; return; }
  const index = rows.indexOf(mine);
  const rival = rows.slice(0, index).reverse().find(row => row.cents > mine.cents)
    ?? rows.find(row => row !== mine && row.cents === mine.cents)
    ?? rows[index + 1];
  text.textContent = !rival ? "Waiting for another networker." :
    mine.cents === rival.cents ? "Level with " + rival.name + ". One referral breaks it." :
    mine.cents < rival.cents ? money(rival.cents - mine.cents) + " behind " + rival.name + "." :
    money(mine.cents - rival.cents) + " ahead of " + rival.name + ".";
}

function renderKpis(board) {
  countTo("revenue", board.revenue, money);
  const sellers = board.rows.filter(row => row.cents > 0).length;
  const seats = board.rows.reduce((sum, row) => sum + row.seats, 0);
  el("seller-count").replaceChildren(tag("b", "", plural(sellers, "networker", "networkers")), " with sales · ", tag("b", "", plural(seats, "seat", "seats")));

  const split = el("rev-split");
  split.replaceChildren();
  for (const row of board.rows.filter(r => r.cents > 0)) {
    const seg = tag("i", row.yours ? "yours" : "");
    seg.style.flexGrow = row.cents;
    seg.title = row.name + " · " + money(row.cents);
    split.append(seg);
  }

  const weekly = board.weeklyGoal;
  const gauge = el("gauge");
  gauge.closest(".tile").hidden = !weekly;
  if (weekly) {
    const pct = Math.min(100, Math.round(100 * weekly.seats / Math.max(1, weekly.goal)));
    el("gauge-arc").style.strokeDasharray = pct + " 100";
    countTo("gauge-seats", weekly.seats);
    el("gauge-goal").textContent = "of " + weekly.goal + " seats";
    el("gauge-pct").textContent = weekly.seats >= weekly.goal ? "Goal reached" : pct + "%";
    gauge.classList.toggle("done", weekly.seats >= weekly.goal);
    gauge.setAttribute("aria-label", weekly.seats + " of " + weekly.goal + " referred seats this week");
  }
  // Without a weekly goal the other KPI tiles share the row.
  document.querySelectorAll(".kpi").forEach(tile => { tile.style.gridColumn = weekly ? "" : "span 4"; });

  countTo("registrations", board.registrations);
  const referred = Math.min(seats, board.registrations);
  el("reg-referred").textContent = referred;
  el("reg-direct").textContent = board.registrations - referred;
  const share = board.registrations ? 100 * referred / board.registrations : 0;
  el("donut-ref").style.strokeDasharray = share + " 100";
  el("donut").setAttribute("aria-label", referred + " referred and " + (board.registrations - referred) + " direct registrations");
}

let priorRows = null;
function rankMoves(rows) {
  const map = new Map();
  if (!priorRows) return map;
  rows.forEach((row, index) => {
    const prevIndex = priorRows.findIndex(item => item.name === row.name);
    if (prevIndex < 0) return;
    const prev = priorRows[prevIndex];
    let dir = 0, places = 0;
    if (row.rank < prev.rank) { dir = 1; places = prev.rank - row.rank; }
    else if (row.rank > prev.rank) { dir = -1; places = row.rank - prev.rank; }
    else if (index < prevIndex && row.cents > prev.cents) dir = 1;
    if (dir) map.set(row.name, { dir, places });
  });
  return map;
}
function deltaNode(move) {
  const node = tag("span", "delta" + (move ? (move.dir > 0 ? " up" : " down") : ""));
  if (!move) { node.setAttribute("aria-hidden", "true"); return node; }
  node.textContent = (move.dir > 0 ? "▲" : "▼") + (move.places > 1 ? " " + move.places : "");
  node.setAttribute("aria-label", move.dir > 0
    ? (move.places ? "Up " + move.places : "Broke the tie")
    : "Down " + move.places);
  return node;
}
function renderPodium(rows, moves) {
  const list = el("podium");
  list.replaceChildren();
  el("field").textContent = plural(rows.length, "networker", "networkers") + " in the race";
  for (let place = 1; place <= 3; place++) {
    const row = rows.filter(r => r.cents > 0)[place - 1];
    const move = row && moves.get(row.name);
    const item = tag("li", "p" + place + (row ? "" : " open") + (move?.dir > 0 ? " podium-enter" : ""));
    const medal = tag("div", "medal");
    medal.append(tag("span", "medal-face", row ? initials(row.name) : "?"), tag("span", "medal-num", row ? String(row.rank) : String(place)));
    const who = tag("div", "who", row ? row.name : "Open spot");
    if (row?.yours) { who.textContent = ""; who.append(tag("em", "", "You")); }
    item.append(medal, who, tag("div", "amt", row ? money(row.cents) : "—"), tag("div", "seats", row ? plural(row.seats, "seat", "seats") : "First sale takes it"));
    if (move) item.append(deltaNode(move));
    list.append(item);
  }
}

let lastDays;
new ResizeObserver(() => { if (lastDays) renderWeek(lastDays, true); }).observe(el("chart"));
function renderWeek(days, resized) {
  if (!resized) countTo("week-total", days.reduce((sum, day) => sum + day.cents, 0), money);
  const box = el("chart");
  lastDays = days;
  const W = Math.max(280, Math.round(box.clientWidth));
  const H = Math.max(96, Math.round(box.clientHeight));
  // Y-axis labels sit in the left gutter. The today callout stays on the last point, clear of that scale.
  const padL = 64, padR = 12, padT = 22, padB = 20;
  const max = Math.max(1, ...days.map(day => day.cents));
  const top = Math.ceil(max / 10000) * 10000 || 10000;
  const x = i => padL + i * (W - padL - padR) / Math.max(1, days.length - 1);
  const y = c => padT + (1 - c / top) * (H - padT - padB);
  const graph = svg("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  const defs = svg("defs", {});
  const grad = svg("linearGradient", { id: "fill", x1: 0, x2: 0, y1: 0, y2: 1 });
  grad.append(svg("stop", { offset: 0, "stop-color": "#367cff", "stop-opacity": ".55" }), svg("stop", { offset: 1, "stop-color": "#367cff", "stop-opacity": "0" }));
  defs.append(grad);
  graph.append(defs);
  for (const f of [0, .5, 1]) {
    const yy = y(top * f);
    graph.append(svg("line", { class: "grid", x1: padL, x2: W - padR, y1: yy, y2: yy }));
    const label = svg("text", { class: "axis", x: padL - 10, y: yy, "text-anchor": "end", "dominant-baseline": "middle" });
    label.textContent = money(Math.round(top * f));
    graph.append(label);
  }
  // Smooth curve through the daily points.
  const pts = days.map((day, i) => [x(i), y(day.cents)]);
  let d = "M" + pts[0][0] + " " + pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mid = (x0 + x1) / 2;
    d += ` C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
  }
  graph.append(svg("path", { d: d + ` L${pts.at(-1)[0]} ${H - padB} L${pts[0][0]} ${H - padB} Z`, fill: "url(#fill)" }));
  const line = svg("path", { class: "line", d, "vector-effect": "non-scaling-stroke" });
  graph.append(line);
  days.forEach((day, i) => {
    const anchor = i === 0 ? "start" : i === days.length - 1 ? "end" : "middle";
    const label = svg("text", { class: "axis", x: x(i), y: H - 5, "text-anchor": anchor });
    label.textContent = new Date(day.day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    graph.append(label);
  });
  const [lx, ly] = pts.at(-1);
  graph.append(svg("circle", { class: "today", cx: lx, cy: ly, r: 5 }));
  const today = svg("text", { class: "today-label", x: lx, y: Math.max(13, ly - 14), "text-anchor": "end" });
  today.textContent = "Today " + money(days.at(-1).cents);
  graph.append(today);
  box.replaceChildren(graph);
  box.setAttribute("aria-label", "Daily referral revenue, last seven days: " + days.map(day => money(day.cents)).join(", "));
}

function timeLabel(at) {
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h ago";
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
}

let latestSeenAt = null;
let flashTimer;
function renderFeed(board, standing) {
  const sales = board.recent;
  const mineName = board.rows.find(row => row.yours)?.name;
  const feed = el("feed");
  feed.replaceChildren();
  el("feed-empty").hidden = Boolean(sales.length);
  for (const sale of sales.slice(0, 9)) {
    const item = tag("li", sale.name === mineName ? "mine-sale" : "");
    const details = tag("div", "feed-detail");
    const seats = sale.seats ? plural(sale.seats, "seat", "seats") : "Seats pending";
    details.append(tag("b", "", sale.name === mineName ? "You" : sale.name), tag("small", "", seats + " · " + timeLabel(sale.at)));
    item.append(avatar(sale), details, tag("strong", "sale-amount", "+" + money(sale.cents)));
    feed.append(item);
  }
  const latest = sales[0];
  if (latest && latestSeenAt !== null && latest.at > latestSeenAt && location.hash !== "#assets") {
    feed.firstElementChild?.classList.add("new-sale");
    const yours = latest.name === mineName;
    el("flash-kicker").textContent = standing.firstReferral ? "First referral" : standing.movedUp ? "Rank change" : "New referral";
    const latestSeats = latest.seats ? plural(latest.seats, "seat", "seats") : "Seats pending";
    el("flash-name").textContent = latest.name;
    el("flash-amount").textContent = "+" + money(latest.cents);
    el("flash-note").textContent = yours ? standing.moment : latestSeats;
    const portrait = el("flash-avatar");
    portrait.replaceChildren(avatar(board.rows.find(row => row.name === latest.name) || latest));
    const flash = el("sale-flash");
    flash.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      if (reducedMotion.matches) { flash.hidden = true; return; }
      flash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).onfinish = () => { flash.hidden = true; };
    }, 4600);
  }
  latestSeenAt = latest?.at || 0;
}

function renderTable(board, moves) {
  const body = document.querySelector("tbody");
  const origins = new Map();
  for (const tr of body.querySelectorAll("tr")) {
    if (tr.dataset.name) origins.set(tr.dataset.name, tr.getBoundingClientRect().top);
  }
  body.replaceChildren();
  const lead = Math.max(1, board.rows[0]?.cents ?? 1);
  for (const row of board.rows) {
    const tr = body.insertRow();
    tr.dataset.name = row.name;
    const move = moves.get(row.name);
    if (move?.dir > 0) tr.classList.add("jumped-up");
    if (move?.dir < 0) tr.classList.add("jumped-down");
    const tied = board.rows.some(other => other !== row && other.rank === row.rank && row.cents > 0);
    const rank = tag("span", "rank-num" + (row.rank <= 3 && row.cents > 0 ? " m" + row.rank : ""), String(row.rank));
    const rankCell = tr.insertCell();
    rankCell.className = "rank-cell";
    rankCell.append(deltaNode(move), rank);
    const name = document.createElement("th");
    name.scope = "row";
    const identity = tag("div", "identity");
    identity.append(avatar(row), tag("b", "", row.name));
    if (row.yours) { tr.classList.add("mine"); identity.append(tag("span", "you-tag", "You")); }
    if (tied) identity.append(tag("span", "tie-tag", "Tied"));
    name.append(identity);
    tr.append(name);
    const relative = tr.insertCell();
    relative.className = "relative";
    const share = tag("div", "share");
    const fill = tag("i");
    const pct = Math.round(100 * row.cents / lead);
    const wrap = tag("div", "share-wrap");
    wrap.append(share, tag("span", "share-pct", pct + "%"));
    share.append(fill);
    wrap.setAttribute("aria-label", row.name + ": " + pct + "% of the leader's revenue");
    relative.append(wrap);
    requestAnimationFrame(() => { fill.style.width = pct + "%"; });
    const seats = tr.insertCell();
    seats.className = "num";
    seats.textContent = row.seats;
    const revenue = tr.insertCell();
    revenue.className = "num revenue";
    revenue.textContent = money(row.cents);
  }
  if (origins.size && !reducedMotion.matches) {
    requestAnimationFrame(() => {
      for (const tr of body.querySelectorAll("tr")) {
        const prevTop = origins.get(tr.dataset.name);
        if (prevTop === undefined) continue;
        const dy = prevTop - tr.getBoundingClientRect().top;
        if (Math.abs(dy) < 1) continue;
        tr.animate([
          { transform: "translateY(" + dy + "px)" },
          { transform: "translateY(0)" }
        ], { duration: 700, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    });
  }
  el("empty").hidden = board.rows.length > 0;
}

function render(board) {
  const standing = renderStanding(board);
  const moves = rankMoves(board.rows);
  renderRace(board.rows);
  renderKpis(board);
  renderPodium(board.rows, moves);
  renderWeek(board.days);
  renderFeed(board, standing);
  renderTable(board, moves);
  priorRows = board.rows.map(row => ({ name: row.name, rank: row.rank, cents: row.cents }));
  el("pending").hidden = !board.pendingSeats;
  if (board.folder && /^[\w-]{10,128}$/.test(board.folder)) {
    el("folder-link").href = "https://drive.google.com/drive/folders/" + board.folder;
    const frame = el("drive").querySelector("iframe");
    const src = "https://drive.google.com/embeddedfolderview?id=" + board.folder + "#grid";
    if (frame.src !== src) frame.src = src;
    el("drive").hidden = false;
  } else el("drive").hidden = true;
  el("workspace").hidden = false;
  el("access").hidden = true;
  navigate();
}

async function refresh() {
  try {
    render(await request("january-board"));
    el("source").textContent = preview ? "Sample data" : "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    el("source").classList.toggle("demo", preview);
    el("referral-account").hidden = preview;
  } catch (error) {
    el("referral-account").hidden = true;
    el("workspace").hidden = true;
    el("access").hidden = false;
    const login = error.status === 401;
    if (login) sessionStorage.removeItem("pm-referral-session");
    el("signin").hidden = !login;
    el("retry").hidden = login;
    el("error").textContent = login ? "Sign in to your referral account to see the team standings." : "The team dashboard is temporarily unavailable.";
    el("source").textContent = "";
  }
}

el("commissions").hidden = preview;
el("copy-referral").onclick = async () => {
  const button = el("copy-referral");
  const feedback = el("referral-feedback");
  const fallback = el("referral-copy-fallback");
  button.disabled = true;
  fallback.hidden = true;
  feedback.textContent = "";
  try {
    const link = preview ? "https://example.invalid/january-referral" : (await request("link")).link;
    try {
      await navigator.clipboard.writeText(link);
      feedback.textContent = preview ? "Sample link copied." : "Referral link copied.";
    } catch {
      fallback.value = link;
      fallback.hidden = false;
      fallback.select();
      feedback.textContent = "Copy the selected link.";
    }
  } catch {
    feedback.textContent = "Couldn’t get your link. Open your referral account and try again.";
  } finally {
    button.disabled = false;
  }
};
el("copy").onclick = async () => {
  const button = el("copy");
  button.disabled = true;
  el("manual").hidden = true;
  try {
    const link = preview ? "[your referral link]" : (await request("link")).link;
    const invitation = el("invitation").textContent + "\n\n" + link;
    try {
      await navigator.clipboard.writeText(invitation);
      el("copied").textContent = preview ? "Template copied. Add your referral link before sharing." : "Invitation and link copied.";
    } catch {
      el("manual").hidden = false;
      el("manual").value = invitation;
      el("manual").select();
      el("copied").textContent = "Select and copy the invitation.";
    }
  } catch { el("copied").textContent = "Couldn’t get your link. Check your referral account and try again."; }
  finally { button.disabled = false; }
};

if (preview) {
  el("copy").textContent = "Copy invitation template";
  el("simulate").hidden = false;
  el("reset").hidden = false;
  el("simulate").onclick = async () => {
    el("simulate").disabled = true;
    try {
      const res = await fetch("/preview/sale", { method: "POST" });
      if (!res.ok) throw Error();
      await refresh();
    } catch { el("source").textContent = "Sample sale unavailable"; }
    finally { el("simulate").disabled = false; }
  };
  el("reset").onclick = async () => {
    el("reset").disabled = true;
    try { localStorage.removeItem(snapshotKey); } catch { /* Storage is optional. */ }
    await fetch("/preview/reset", { method: "POST" }).catch(() => {});
    location.reload();
  };
}

const fullButton = el("fullscreen");
function tvMode(active) {
  document.body.classList.toggle("tv", active);
  fullButton.setAttribute("aria-pressed", String(active));
  fullButton.querySelector("span").textContent = active ? "Exit TV mode" : "TV mode";
}
fullButton.onclick = async () => {
  const active = !document.body.classList.contains("tv");
  tvMode(active);
  if (active) {
    location.hash = "#standings";
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen().catch(() => {});
  } else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
};
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) tvMode(false); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !document.fullscreenElement) tvMode(false); });
window.addEventListener("hashchange", navigate);
el("retry").onclick = refresh;
refresh();
setInterval(() => { if (!document.hidden && !el("workspace").hidden) refresh(); }, 60000);
