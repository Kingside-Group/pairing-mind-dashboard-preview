const picker = document.querySelector('#preview-font');
picker.addEventListener('change', () => {
  document.body.dataset.previewFont = picker.value;
});

const layoutPicker = document.querySelector('#preview-layout');
const standings = document.querySelector('#standings');
const standing = standings.querySelector('.your-standing');
const content = standing.querySelector('.standing-content');
const feed = standings.querySelector('.feed');
const side = feed.parentElement;
const metrics = standings.querySelector('.metrics');
const ticker = standings.querySelector('#announcement');
const simulate = ticker.querySelector('#simulate');
const controls = document.querySelector('.preview-controls');
const teamGoal = document.querySelector('#team-goal');

const overview = document.createElement('div');
overview.className = 'cobalt-overview';
overview.hidden = true;
ticker.after(overview);

const summary = document.createElement('p');
summary.className = 'cobalt-summary';
summary.setAttribute('aria-hidden', 'true');
document.querySelector('#standing-update').after(summary);

const milestone = document.createElement('p');
milestone.className = 'cobalt-milestone';
milestone.setAttribute('aria-hidden', 'true');
document.querySelector('#standing-goal').after(milestone);

const more = document.createElement('button');
more.type = 'button';
more.className = 'cobalt-feed-more';
more.textContent = 'Show more sales';
more.setAttribute('aria-controls', 'feed');
more.setAttribute('aria-expanded', 'false');
feed.append(more);
more.onclick = () => {
  const expanded = feed.classList.toggle('expanded');
  more.textContent = expanded ? 'Show fewer sales' : 'Show more sales';
  more.setAttribute('aria-expanded', String(expanded));
};

let latestBoard;
function updateOverview() {
  if (!latestBoard) return;
  const mine = latestBoard.rows.find(row => row.yours);
  const change = document.querySelector('#standing-update').textContent;
  const tied = mine && latestBoard.rows.some(row => row !== mine && row.rank === mine.rank);
  summary.textContent = /^(You moved|Your first|\d+ new)/.test(change)
    ? change : !mine?.seats ? 'First referral' : tied ? 'Tied on revenue' : 'Next milestone';
  const progress = document.querySelector('#standing-progress');
  milestone.textContent = progress.value + ' / ' + progress.max + (progress.max === 1 ? ' seat' : ' seats');
  const weekly = latestBoard.weeklyGoal;
  teamGoal.classList.toggle('goal-reached', !!weekly && weekly.seats >= weekly.goal);
  more.hidden = latestBoard.recent.length <= 3;
}

function applyLayout() {
  const cobalt = layoutPicker.value === 'cobalt';
  document.body.dataset.previewLayout = layoutPicker.value;
  overview.hidden = !cobalt;
  if (cobalt) {
    overview.append(standing, feed);
    metrics.after(teamGoal);
    controls.append(simulate);
  } else {
    overview.after(standing);
    side.append(feed);
    content.append(teamGoal);
    ticker.append(simulate);
  }
  updateOverview();
}
document.addEventListener('preview-board', event => {
  latestBoard = event.detail;
  updateOverview();
});
layoutPicker.addEventListener('change', applyLayout);
applyLayout();
