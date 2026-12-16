// Pairs match the in-game captures. The pet link opens the same CPU matchup.
const pairs = [
  ['spring', 'barkleigh', 'rumi'],
  ['treasure-island', 'enzo', 'kabosu'],
  ['neon-heights', 'emmy', 'bender'],
  ['spring', 'micky', 'winstony'],
  ['sakura-steps', 'kitty', 'grumpy'],
  ['moonlit-cove', 'oatmeal', 'pesto'],
  ['desert', 'badger', 'moo'],
  ['zoo', 'harambe', 'punch'],
];
const names = {
  barkleigh: 'Barkleigh', rumi: 'Rumi', micky: 'Micky', enzo: 'Enzo',
  kabosu: 'Kabosu', emmy: 'Emmy', bender: 'Bender', winstony: 'Winstony',
  grumpy: 'Grumpy Cat', kitty: 'Kitty Cat', oatmeal: 'Pop Cat', pesto: 'Pesto',
  badger: 'Honey Badger', moo: 'Moo Deng', harambe: 'Harambe', punch: 'Punch',
};
const groups = {
  dog: ['barkleigh', 'rumi', 'enzo', 'kabosu', 'emmy'],
  cat: ['micky', 'bender', 'winstony', 'grumpy', 'kitty', 'oatmeal'],
};
const group = id => Object.keys(groups).find(key => groups[key].includes(id)) || 'wild';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const compare = $('select');
const roster = $('#roster');
const cards = new Map();
let active;
let pushed = false;
function watch(a, id) {
  const [arena,p1,p2] = pairs.find(pair => pair.includes(id));
  const query = new URLSearchParams({m: 'screensaver',p1,p2,arena,graphics: 'max'});
  a.href = 'https://bhbmaster.github.io/awenimals/realism/?' + query;
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label', 'Watch ' + names[p1] + ' vs ' + names[p2] + ' on Max');
}
function slider(id, from = 'original', detail = false) {
  const frame = $('#panel').content.firstElementChild.cloneNode(true);
  const input = frame.querySelector('input');
  const [right,left] = frame.querySelectorAll('img');
  if (detail) left.loading = right.loading = 'eager';
  const cat = group(id) === 'cat';
  const coatComparison = cat && from === 'previous';
  const label = coatComparison ? 'Long coat' : from === 'previous' ? 'Previous' : 'Original';
  const updated = coatComparison ? 'Short coat' : 'Realism';
  frame.querySelector('.right').textContent = updated;
  frame.querySelector('.left').textContent = label;
  left.alt = names[id] + ' · ' + label;
  right.alt = names[id] + ' · ' + updated;
  const version = cat ? '?v=short-coat' : '';
  left.src = 'frames/' + id + '-' + from + '.webp' + (from === 'previous' ? version : '');
  right.src = 'frames/' + id + '-realism.webp' + version;
  input.setAttribute('aria-label', names[id] + ' comparison');
  function split() {
    const pos = +input.value;
    frame.style.setProperty('--split', pos + '%');
    input.setAttribute('aria-valuetext', pos + '% ' + label + ', ' + (100-pos) + '% ' + updated);
    frame.querySelector('.left').style.visibility = pos < 26 ? 'hidden' : '';
    frame.querySelector('.right').style.visibility = pos > 74 ? 'hidden' : '';
  }
  input.addEventListener('input', split);
  input.addEventListener('dblclick', () => { input.value = 50; split(); });
  split();
  return frame;
}
function focusPet(id, previous, push) {
  if (!cards.has(id)) return;
  active = id;
  const canCompare = group(id) !== 'wild';
  compare.parentElement.hidden = !canCompare;
  compare.value = previous && canCompare ? 'previous' : 'original';
  $('#focusTitle').textContent = names[id];
  $('#detail').replaceChildren(slider(id, compare.value, true));
  watch(dialog.querySelector('a'), id);
  const url = new URL(location.href);
  url.searchParams.set('pet', id);
  if (compare.value === 'previous') url.searchParams.set('from', 'previous');
  else url.searchParams.delete('from');
  if (url.protocol === 'file:') {
    if (!dialog.open) dialog.showModal();
    return;
  }
  if (push) {
    history.pushState({detail: true},'',url);
    pushed = true;
  } else history.replaceState(history.state,'',url);
  if (!dialog.open) dialog.showModal();
}
function closePet() {
  dialog.close();
  if (location.protocol === 'file:') return;
  if (pushed) {
    pushed = false;
    history.back();
  } else {
    const url = new URL(location.href);
    url.searchParams.delete('pet');
    url.searchParams.delete('from');
    history.replaceState(null,'',url);
  }
}
function move(step) {
  const ids = [...cards].filter(([,card]) => !card.hidden).map(([id]) => id);
  const index = (ids.indexOf(active) + step + ids.length) % ids.length;
  focusPet(ids[index], compare.value === 'previous', false);
}
for (const [id,name] of Object.entries(names)) {
  const card = $('#card').content.firstElementChild.cloneNode(true);
  card.dataset.pet = id;
  card.querySelector('.name').textContent = name;
  const expand = card.querySelector('.expand');
  expand.setAttribute('aria-label','Expand ' + name);
  expand.addEventListener('click', () => focusPet(id, false, true));
  watch(card.querySelector('a'), id);
  card.prepend(slider(id));
  roster.append(card);
  cards.set(id, card);
}
const filters = document.querySelectorAll('.filters button');
for (const button of filters) button.addEventListener('click', () => {
  for (const other of filters) other.setAttribute('aria-pressed', other === button);
  const g = button.dataset.group;
  for (const [id,card] of cards) card.hidden = g !== 'all' && group(id) !== g;
});
dialog.querySelector('.close').onclick = closePet;
dialog.querySelector('.prev').onclick = () => move(-1);
dialog.querySelector('.next').onclick = () => move(1);
dialog.addEventListener('cancel', event => { event.preventDefault(); closePet(); });
dialog.addEventListener('click', event => {
  if (event.target === dialog) {
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) closePet();
  }
});
compare.onchange = () => focusPet(active, compare.value === 'previous', false);
function openLink() {
  const params = new URLSearchParams(location.search);
  const id = params.get('pet');
  pushed = !!history.state?.detail;
  if (cards.has(id)) focusPet(id, params.get('from') === 'previous', false);
  else if (dialog.open) dialog.close();
}
window.addEventListener('popstate', openLink);
openLink();
