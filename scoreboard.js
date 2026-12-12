const el = id => document.getElementById(id);
const preview = Boolean(document.querySelector('meta[name="sample-dashboard"]'));
const token = sessionStorage.getItem("pm-referral-session");
const money = cents => (cents / 100).toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0,
});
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
  for (const [id,active] of [["assets-tab", assets], ["board-tab", !assets]])
    active ? el(id).setAttribute("aria-current","page") : el(id).removeAttribute("aria-current");
}
function tag(type, className, text) {
  const node = document.createElement(type);
  node.className = className;
  node.textContent = text;
  return node;
}
function initials(name) {
  return name.split(/\s+/).map(part => part[0]).slice(0,2).join("");
}
function avatar(row) {
  const tone = Array.from(row.name).reduce((sum,c) => sum + c.charCodeAt(0), 0) % 5;
  const node = tag("span", "avatar tone-" + tone, initials(row.name));
  node.setAttribute("aria-hidden","true");
  return node;
}
const snapshotKey = "pm-january-standing";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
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
  const rank = seats && mine ? "#" + mine.rank : "—";
  el("standing-rank").textContent = rank;
  const update = el("standing-update");
  if (firstReferral) update.textContent = "Your first referred seat is confirmed.";
  else if (movedUp) {
    const suffix = new Intl.PluralRules("en", {type:"ordinal"}).select(mine.rank);
    update.textContent = "You moved into " + mine.rank + ({one:"st",two:"nd",few:"rd",other:"th"}[suffix]) + " place.";
  }
  else if (sameViewer && seats > previous.seats) {
    const added = seats - previous.seats;
    update.textContent = added + (added === 1 ? " new confirmed seat." : " new confirmed seats.");
  } else if (!lastStanding || !sameViewer || current.rank !== previous.rank || seats !== previous.seats || current.cents !== previous.cents || tied !== previous.tied) {
    update.textContent = seats ? seats + " confirmed " + (seats === 1 ? "seat" : "seats") + " · " +
      money(mine.cents) + " in referral sales" + (tied ? " · Tied on revenue" : "") :
      "Share your link to get your first referral.";
  }
  const goal = seats === 0 ? 1 : seats < 5 ? 5 : Math.floor(seats / 5) * 5 + 5;
  el("standing-goal").textContent = seats + " of " + goal + (goal === 1 ? " seat" : " seats") + " toward your next milestone";
  const progress = el("standing-progress");
  progress.max = goal;
  progress.value = seats;
  const weekly = board.weeklyGoal;
  const teamGoal = el("team-goal");
  teamGoal.hidden = !weekly;
  if (weekly) teamGoal.textContent = weekly.seats + " of " + weekly.goal +
    " referred seats this week" + (weekly.seats >= weekly.goal ? " · Goal reached" : "");
  lastStanding = current;
  if (board.viewerKey) {
    try { localStorage.setItem(snapshotKey, JSON.stringify(current)); } catch { /* Storage is optional. */ }
  }
  return movedUp;
}

function renderRace(rows) {
  const mine = rows.find(row => row.yours);
  el("match-pair").replaceChildren();
  el("match-rank").textContent = "";
  el("personal").textContent = "";
  if (!mine) {
    el("personal").textContent = "Your standing appears when you join the event.";
    return;
  }
  const index = rows.indexOf(mine);
  const rival = rows.slice(0,index).reverse().find(row => row.cents > mine.cents)
    ?? rows.find(row => row !== mine && row.cents === mine.cents)
    ?? rows[index + 1];
  const draw = mine.cents === rival?.cents;
  el("match-rank").textContent = (draw ? "Tied #" : "Rank #") + mine.rank;
  for (const row of [mine, rival].filter(Boolean)) {
    if (row === rival) el("match-pair").append(tag("span","vs","vs"));
    const person = tag("div","contender","");
    person.append(tag("b","","" + (row.yours ? "You" : row.name)),tag("strong","",money(row.cents)));
    el("match-pair").append(person);
  }
  el("personal").textContent = !rival ? "Waiting for another networker." : draw ?
    "Level on revenue. The next referral can break the tie." :
    mine.cents < rival.cents ? money(rival.cents - mine.cents) + " to catch " + rival.name :
    "You lead " + rival.name + " by " + money(mine.cents - rival.cents) + ".";
}
function renderWeek(days) {
  el("week-total").textContent = money(days.reduce((sum, day) => sum + day.cents, 0));
  const chart = el("chart");
  chart.replaceChildren();
  const max = Math.max(1,...days.map(day => day.cents));
  for (const day of days) {
    const date = new Date(day.day + "T12:00:00Z");
    const label = date.toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"});
    const column = tag("div","chart-column","");
    const graph = document.createElementNS("http://www.w3.org/2000/svg","svg");
    graph.setAttribute("viewBox","0 0 24 66");
    graph.setAttribute("aria-hidden","true");
    const bar = document.createElementNS(graph.namespaceURI,"rect");
    const height = Math.max(1, day.cents / max * 64);
    for (const [attr,value] of Object.entries({x:1,y:66-height,width:22,height,rx:2})) bar.setAttribute(attr,value);
    graph.append(bar);
    const info = day.day + " · " + money(day.cents);
    column.title = info; column.setAttribute("aria-label",info); column.setAttribute("role","img");
    column.append(graph,tag("span","",label.slice(0,1)));
    chart.append(column);
  }
}
function timeLabel(at) {
  const minutes = Math.floor((Date.now()-at)/60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes/60) + "h ago";
  return new Date(at).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"America/Chicago"});
}
let latestSeenAt = null;
let flashTimer;
function renderFeed(sales) {
  const feed = el("feed");
  feed.replaceChildren();
  el("feed-empty").hidden = Boolean(sales.length);
  for (const sale of sales) {
    const item = document.createElement("li");
    const details = tag("div","feed-detail","");
    const seats = sale.seats ? sale.seats + (sale.seats === 1 ? " seat" : " seats") : "Seats pending";
    details.append(tag("b","",sale.name), tag("small","",seats + " · " + timeLabel(sale.at)));
    item.append(avatar(sale),details,tag("strong","sale-amount","+" + money(sale.cents)));
    feed.append(item);
  }
  const latest = sales[0];
  el("headline").textContent = latest ? latest.name + " brought in " + money(latest.cents) + "  ·  " + timeLabel(latest.at) : "Waiting for the first referred sale";
  if (latest && latestSeenAt !== null && latest.at > latestSeenAt && location.hash !== "#assets") {
    feed.firstElementChild?.classList.add("new-sale");
    const flash = el("sale-flash");
    flash.replaceChildren(tag("span","","New referral sale"),tag("strong","","+" + money(latest.cents)),tag("b","",latest.name));
    flash.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash.hidden = true; }, 3800);
    if (!reducedMotion.matches) {
      flash.animate([{ transform:"translateY(12px)",opacity:0 },{ transform:"translateY(0)",opacity:1 }],{duration:220});

    }
  }
  latestSeenAt = latest?.at || 0;
}
function render(board) {
  el("revenue").textContent = money(board.revenue);
  el("registrations").textContent = board.registrations.toLocaleString("en-US");
  const referred = board.rows.reduce((sum,row)=>sum+row.seats,0);
  el("mix").value = board.registrations ? 100*referred/board.registrations : 0;
  el("mix-label").textContent = referred + " referred  ·  " + (board.registrations-referred) + " direct";
  const sellers = board.rows.filter(row => row.cents > 0).length;
  el("seller-count").textContent = sellers + (sellers === 1 ? " networker with sales" : " networkers with sales");
  el("field").textContent = board.rows.length + (board.rows.length === 1 ? " networker" : " networkers");
  const movedUp = renderStanding(board);
  renderRace(board.rows);
  renderWeek(board.days);
  renderFeed(board.recent);
  el("pending").hidden = !board.pendingSeats;
  el("empty").hidden = board.rows.length > 0;
  const body = document.querySelector("tbody");
  const from = body.querySelector(".mine")?.getBoundingClientRect().top;
  body.replaceChildren();
  for (const row of board.rows) {
    const tr = body.insertRow();
    const badge = tag("span","rank-badge",String(row.rank));
    if (row.rank <= 3 && row.cents > 0) badge.classList.add("medal-" + row.rank);
    tr.insertCell().append(badge);
    const name = document.createElement("th");
    name.scope = "row";
    const identity = tag("div","identity","");
    identity.append(avatar(row), tag("b","",row.name));
    if (row.yours) {
      tr.className = "mine";
      identity.append(tag("span","you","You"));
    }
    name.append(identity); tr.append(name);
    const relative = tr.insertCell();
    relative.className = "relative";
    const bar = document.createElement("progress");
    bar.max = Math.max(1,board.rows[0].cents);
    bar.value = row.cents;
    bar.setAttribute("aria-label",row.name + " relative to the leader");
    relative.append(bar);
    tr.insertCell().textContent = row.seats;
    tr.insertCell().textContent = money(row.cents);
  }
  if (movedUp && from !== undefined && !reducedMotion.matches) {
    const row = body.querySelector(".mine");
    if (row) row.animate([
      {transform: "translateY(" + (from - row.getBoundingClientRect().top) + "px)", backgroundColor: "#294d82"},
      {transform: "translateY(0)"}
    ], {duration: 460, easing: "ease-out"});
  }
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
  if (preview) document.dispatchEvent(new CustomEvent("preview-board", {detail: board}));
}
async function refresh() {
  try {
    render(await request("january-board"));
    el("source").textContent = preview ? "Sample data" : "Updated " + new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
    el("source").classList.toggle("demo",preview);
    el("referral-account").hidden = preview;
  } catch (error) {
    el("referral-account").hidden = true;
    el("workspace").hidden = true;
    el("access").hidden = false;
    const login = error.status === 401;
    if (login) sessionStorage.removeItem("pm-referral-session");
    el("signin").hidden = !login; el("retry").hidden = login;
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
  const button = el("copy"); button.disabled = true;
  el("manual").hidden = true;
  try {
    const link = preview ? "[your referral link]" : (await request("link")).link;
    const invitation = el("invitation").textContent + "\n\n" + link;
    try {
      await navigator.clipboard.writeText(invitation);
      el("copied").textContent = preview ? "Template copied. Add your referral link before sharing." : "Invitation and link copied.";
    } catch {
      el("manual").hidden = false; el("manual").value = invitation; el("manual").select();
      el("copied").textContent = "Select and copy the invitation.";
    }
  } catch { el("copied").textContent = "Couldn’t get your link. Check your referral account and try again."; }
  finally { button.disabled = false; }
};
if (preview) {
  el("copy").textContent = "Copy invitation template";
  el("simulate").hidden = false;
  el("simulate").onclick = async () => {
    el("simulate").disabled = true;
    try {
      const res = await fetch("/preview/sale",{method:"POST"});
      if (!res.ok) throw Error();
      await refresh();
    } catch { el("headline").textContent = "Sample sale unavailable. Try again."; }
    finally { el("simulate").disabled = false; }
  };
}
const fullButton = el("fullscreen");
function tvMode(active) {
  document.body.classList.toggle("tv",active);
  fullButton.setAttribute("aria-pressed",String(active));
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
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) tvMode(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !document.fullscreenElement) tvMode(false);
});
window.addEventListener("hashchange", navigate);
el("retry").onclick = refresh;
refresh();
setInterval(() => { if (!document.hidden && !el("workspace").hidden) refresh(); }, 60000);
