// Fictional fixture snapshots generated from the local scoreboard preview.
const reviewBoards = [{"registrations":51,"revenue":396000,"rows":[{"name":"Morgan L.","yours":false,"seats":12,"cents":118800,"rank":1},{"name":"Avery B.","yours":false,"seats":10,"cents":99000,"rank":2},{"name":"Riley W.","yours":false,"seats":7,"cents":69300,"rank":3},{"name":"Sam R.","yours":true,"seats":7,"cents":69300,"rank":3},{"name":"Cameron N.","yours":false,"seats":4,"cents":39600,"rank":5},{"name":"Jordan M.","yours":false,"seats":0,"cents":0,"rank":6}],"pendingSeats":false,"recent":[{"at":1797092228564,"name":"Sam R.","cents":9900,"seats":1},{"at":1797091868564,"name":"Avery B.","cents":9900,"seats":1},{"at":1797090848564,"name":"Morgan L.","cents":9900,"seats":1},{"at":1797089288564,"name":"Riley W.","cents":9900,"seats":1},{"at":1797085928564,"name":"Cameron N.","cents":9900,"seats":1},{"at":1797040028564,"name":"Morgan L.","cents":9900,"seats":1}],"days":[{"day":"2026-12-06","cents":9900},{"day":"2026-12-07","cents":29700},{"day":"2026-12-08","cents":59400},{"day":"2026-12-09","cents":79200},{"day":"2026-12-10","cents":99000},{"day":"2026-12-11","cents":69300},{"day":"2026-12-12","cents":49500}],"viewerKey":"cobalt-review-demo","weeklyGoal":{"seats":39,"goal":25},"folder":null},{"registrations":52,"revenue":405900,"rows":[{"name":"Morgan L.","yours":false,"seats":12,"cents":118800,"rank":1},{"name":"Avery B.","yours":false,"seats":10,"cents":99000,"rank":2},{"name":"Sam R.","yours":true,"seats":8,"cents":79200,"rank":3},{"name":"Riley W.","yours":false,"seats":7,"cents":69300,"rank":4},{"name":"Cameron N.","yours":false,"seats":4,"cents":39600,"rank":5},{"name":"Jordan M.","yours":false,"seats":0,"cents":0,"rank":6}],"pendingSeats":false,"recent":[{"at":1797092432806,"name":"Sam R.","cents":9900,"seats":1},{"at":1797092228564,"name":"Sam R.","cents":9900,"seats":1},{"at":1797091868564,"name":"Avery B.","cents":9900,"seats":1},{"at":1797090848564,"name":"Morgan L.","cents":9900,"seats":1},{"at":1797089288564,"name":"Riley W.","cents":9900,"seats":1},{"at":1797085928564,"name":"Cameron N.","cents":9900,"seats":1}],"days":[{"day":"2026-12-06","cents":9900},{"day":"2026-12-07","cents":29700},{"day":"2026-12-08","cents":59400},{"day":"2026-12-09","cents":79200},{"day":"2026-12-10","cents":99000},{"day":"2026-12-11","cents":69300},{"day":"2026-12-12","cents":59400}],"viewerKey":"cobalt-review-demo","weeklyGoal":{"seats":40,"goal":25},"folder":null}];
const openedAt = Date.now();
const capturedAt = reviewBoards[1].recent[0].at;
let saleAt = null;
window.fetch = async (path, options) => {
  if (options?.method !== "POST") return new Response(null, {status:405});
  if (path === "/preview/sale") {
    saleAt ??= Date.now();
    return new Response(null, {status:204});
  }
  if (path === "/api/referrals/january-board") {
    const board = structuredClone(reviewBoards[Number(saleAt !== null)]);
    board.recent.forEach(sale => { sale.at += openedAt - capturedAt; });
    if (saleAt !== null) board.recent[0].at = saleAt;
    return Response.json(board);
  }
  return new Response(null, {status:404});
};

const replay = document.createElement("button");
replay.type = "button";
replay.textContent = "Reset demo";
replay.hidden = true;
replay.onclick = () => location.reload();
document.querySelector(".preview-controls").append(replay);
document.addEventListener("preview-board", () => {
  const simulate = document.querySelector("#simulate");
  simulate.hidden = saleAt !== null;
  replay.hidden = saleAt === null;
});
