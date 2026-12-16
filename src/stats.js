import { pets } from './pets.js';
import { modeNames } from './modes.js';
import { moves } from './moves.js';
import { artByName } from './arts.js';
import { arsenal, beam } from './arsenal.js';

const indexOf = id => pets.findIndex(p => p.id === id);
const number = n => Math.round(n).toLocaleString('en-US');
const percent = (n, total) => total ? Math.round(100 * n / total) + '%' : '—';
const battles = s => s.wins + s.losses;
const ratio = s => percent(s.wins, battles(s));
const clock = seconds => {
  const s = Math.round(seconds);
  const digits = n => String(n).padStart(2, '0');
  return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') +
    digits(Math.floor(s / 60) % 60) + ':' + digits(s % 60);
};

// Only look up names from the game. An old record can mention a retired
// move or pet, and browser storage is never a trusted source of markup.
const moveNames = new Map(Object.entries({
  jab: 'Jab', cross: 'Cross', slap: 'Slap', heavy: 'Heavy', sweep: 'Sweep',
  upper: 'Uppercut', air: 'Air strike', dive: 'Dive', honk: 'Whisper Honk',
  loud: 'Honk', flurry: 'Flurry', breaker: 'Breaker',
}));
for (const pet of pets) moveNames.set(pet.kind, pet.move);
for (const move of [beam, ...moves.flatMap(Object.values), ...arsenal.map(k => k.range)])
  if (move?.label) moveNames.set(move.name, move.label);

export function highlights(s, petId) {
  const top = Object.entries(s.moves).sort((a, b) => b[1] - a[1])[0];
  const move = top?.[0];
  const kit = arsenal[indexOf(petId)];
  const name = ['upper', 'air', 'dive'].includes(move) && kit
    ? kit[move] : artByName.get(move)?.label ?? moveNames.get(move);
  return {
    apm: s.seconds ? number(s.actions * 60 / s.seconds) : '—',
    accuracy: percent(s.hits, s.attacks),
    unique: Object.keys(s.moves).length,
    favorite: name ? name + ' ×' + number(top[1]) : '—',
    fastest: s.fastest ? clock(s.fastest) : '—',
  };
}
function portrait(id, photo) {
  const index = indexOf(id);
  return index < 0 ? '' : `<i class="stat-photo" aria-hidden="true" style="${photo(index)}"></i>`;
}
function petName(id) {
  return pets[indexOf(id)]?.name ?? 'Fighter';
}
function topPets(record) {
  return pets.filter(p => record.pets[p.id] && battles(record.pets[p.id]))
    .sort((a, b) => record.pets[b.id].wins - record.pets[a.id].wins ||
      record.pets[a.id].losses - record.pets[b.id].losses);
}
function blank(title, detail) {
  return `<div class="stat-blank"><div><h2>${title}</h2><p>${detail}</p></div></div>`;
}
function league(record, photo) {
  const list = topPets(record);
  if (!list.length) return blank('No fighters ranked', 'Complete a solo battle or a tower floor to put a fighter on the board.');
  return `<div class="stat-league"><small>Career standings · Ranked by wins</small>
    <table><thead><tr><th>Fighter</th><th>W</th><th>L</th><th>Win %</th><th>Streak</th><th>Combo</th><th>Damage</th><th>Hit %</th></tr></thead>
    <tbody>${list.map(({id, name}, i) => {
      const s = record.pets[id];
      return `<tr><th scope="row"><span><b>${i + 1}</b>${portrait(id, photo)}${name}</span></th>
        <td>${number(s.wins)}</td><td>${number(s.losses)}</td><td>${ratio(s)}</td>
        <td>${s.bestStreak}</td><td>${s.bestCombo}</td><td>${number(s.damage)}</td>
        <td>${percent(s.hits, s.attacks)}</td></tr>`;
    }).join('')}</tbody></table>
    <p>Solo and tournament battles. Streak and combo show personal bests. Fewer losses break ties.</p></div>`;
}

function report(tab, record, summary, photo) {
  if (tab === 'fighters') return league(record, photo);
  const run = tab === 'last' ? summary : null;
  if (tab === 'last' && !run) return blank('No sessions yet', 'Finish a battle or practice a move, then return to the roster.');
  const local = tab === 'local' || run?.mode === 'local';
  const practice = tab === 'training' || run?.mode === 'training';
  const first = run?.primary ?? 0;
  const s = run ? run.sides[first] : practice ? record.practice : local ? record.local1 : record.career;
  const opponent = run && !practice ? run.sides[1 - first] : local ? record.local2 : null;
  if (!s.sessions) {
    if (practice) return blank('No practice yet', 'Try a move in Training. Choose Pause → Roster to save your session. Demos don’t count.');
    if (local) return blank('No local battles yet', 'Finish a Local versus battle to start keeping score for both seats.');
    return blank('Your record starts here', 'Finish a solo battle or a tournament floor to see wins, streaks and your strongest combos.');
  }
  const pet = run?.fighters[first];
  // A Next Rival chain can include several opponents. Never put all their
  // actions under the first pet's name or portrait.
  const rival = run && (local || battles(s) === 1) ? run.fighters[1 - first] : null;
  const hero = pet || (tab === 'career' && s.wins > 0 && topPets(record)[0]?.id);
  const title = run ? modeNames[run.mode] : practice ? 'Training' : local ? 'Local versus' : 'Solo + tournament';
  const headline = pet ? petName(pet) : local ? 'P1 vs P2' : practice ? 'Practice' : 'Career';
  const info = highlights(s, pet);
  const left = local ? 'P1' : run ? 'You' : 'Total';
  const right = local ? 'P2' : rival ? petName(rival) : 'Rivals';
  const line = (key, value) => `<div><dt>${key}</dt><dd>${value}</dd></div>`;
  const score = practice ? `${s.completions} <em>${s.completions === 1 ? 'clear' : 'clears'}</em>` :
    local ? `<em>P1</em> ${s.wins} <em>–</em> ${s.losses} <em>P2</em>` :
      `${s.wins}<em> W</em> ${s.losses}<em> L</em>`;
  const columns = opponent ? [[s, info], [opponent, highlights(opponent, rival)]] : [[s, info]];
  function metric(label, render) {
    const value = (data, detail) => typeof render === 'function' ? render(data, detail) : number(data[render]);
    return `<tr><th scope="row">${label}</th>${columns.map(([data, detail]) =>
      `<td>${value(data, detail)}</td>`).join('')}</tr>`;
  }
  const section = name => `<tr class="stat-band"><th colspan="${1 + columns.length}">${name}</th></tr>`;
  const show = key => (_, info) => info[key];
  // Each started attack ends up in just one segment, even on a four-pulse beam.
  const width = count => Math.min(100, count * 100 / Math.max(1, s.attacks));
  return `<article class="stat-report">
    <aside>
      <div class="stat-head">${hero ? portrait(hero, photo) : ''}
        <div><small>${title}</small><h2>${headline}</h2>
        ${tab === 'career' && hero ? `<span>Most wins · ${petName(hero)}</span>` :
          local && rival ? `<span>vs ${petName(rival)}</span>` : ''}
        </div>
      </div>
      <div class="stat-score">${score}</div>
      <dl>${practice ? line('Unique drills', s.drills.length) : line(local ? 'P1 win rate' : 'Win rate', ratio(s))}
       ${!practice && !local ? line('Best win streak', s.bestStreak) : ''}
       ${!run ? line('Sessions', number(s.sessions)) : ''}
       ${line('Active time', clock(s.seconds))}</dl>
      <div class="stat-aim">
        <small>${local ? 'P1 ' : ''}Accuracy</small><strong>${info.accuracy}</strong>
        <div class="stat-meter" aria-hidden="true"><i style="width:${width(s.hits)}%"></i><i style="width:${width(s.blocked)}%"></i><i style="width:${width(s.misses)}%"></i></div>
        <div class="stat-legend"><span>${number(s.hits)} hit</span><span>${number(s.blocked)} blocked</span><span>${number(s.misses)} missed</span></div>
      </div>
    </aside>
    <div class="stat-detail">
    <table><thead><tr><th scope="col">${practice ? 'Practice' : 'Battle stats'}</th>
      <th scope="col">${left}</th>${opponent ? `<th scope="col">${right}</th>` : ''}</tr></thead>
    <tbody>
      ${!practice ? metric('Rounds won', 'roundWins') : ''}
      ${metric('Damage dealt', 'damage')}${metric('Best combo', d => d.bestCombo + (d.bestCombo === 1 ? ' hit' : ' hits'))}
      ${metric('Combo damage record', 'bestDamage')}${metric('Actions / min', show('apm'))}
      ${section('Offense')}${metric('Attacks', 'attacks')}${metric('Unique moves', show('unique'))}
      ${metric('Specials', 'specials')}${metric('Hits', 'hits')}${metric('Blocked by rival', 'blocked')}
      ${metric('Misses', 'misses')}${metric('Accuracy', show('accuracy'))}
      ${metric('Most used', show('favorite'))}
      ${section('Defense')}${metric('Damage taken', 'taken')}${metric('Blocks', 'blocks')}
      ${metric('Perfect guards', 'parries')}${metric('Reflections', 'reflects')}
      ${!practice ? metric('Food collected', 'pickups') + section('Records') +
        metric('Knockouts', 'knockouts') + metric('Fastest win', show('fastest')) +
        metric('Best win streak', 'bestStreak') + metric('Flawless wins', 'flawless') +
        (tab === 'career' || run?.mode === 'tower' ? metric('Towers cleared', 'towers') : '') : ''}
    </tbody></table>
    <p>Actions include attacks, jumps, dashes and guard starts. A move that lands several hits counts once for accuracy.</p>
    </div>
  </article>`;
}

export function statsPanel({ overlay, store, photo, summary, again, close }) {
  let data = store.read();
  let current = summary ? 'last' : 'career';
  const tabs = [['last', summary ? 'This run' : 'Last run'], ['career', 'Career'],
    ['fighters', 'Fighters'], ['local', 'Local'], ['training', 'Training']];
  let confirming = false;
  overlay.className = 'stats';
  overlay.innerHTML = `<section role="dialog" aria-modal="true" aria-label="Stats" class="stat-sheet">
    <div class="stat-top"><strong>Stats</strong>
    <div role="tablist" aria-label="Records">${tabs.map(([id, label]) =>
      `<button id="stats-${id}" role="tab" aria-controls="stat-body" data-tab="${id}">${label}</button>`).join('')}</div></div>
    <div id="stat-body" role="tabpanel"></div>
    <div class="stat-bottom"><button id="stat-reset">Reset all</button>
      <span role="status"></span><button data-stat-close>${again ? 'Continue' : summary ? 'Fighter select' : 'Close'}</button>
    </div>
    <div id="stat-erase" hidden role="alertdialog" aria-modal="true" aria-labelledby="stat-erase-title">
      <div><h2 id="stat-erase-title">Erase all stats?</h2><p>Forget the last run, all fighter records, local scores and training on this browser. Settings stay the same.</p>
      <button id="stat-cancel">Cancel</button><button id="stat-confirm">Erase stats</button></div>
    </div></section>`;
  overlay.hidden = false;
  const sheet = overlay.firstElementChild;
  const find = sel => sheet.querySelector(sel);
  const body = find('#stat-body'), exit = find('[data-stat-close]'), reset = find('#stat-reset');
  const warn = find('#stat-erase'), cancel = find('#stat-cancel'), erase = find('#stat-confirm');
  const buttons = [...sheet.querySelectorAll('[data-tab]')];
  const focus = element => element.focus({ preventScroll: true });
  const notify = text => { find('[role=status]').textContent = text; };
  const select = (tab, moveFocus = false) => {
    current = tab;
    const active = find('#stats-' + tab);
    buttons.forEach(b => {
      b.setAttribute('aria-selected', b === active);
      b.tabIndex = b === active ? 0 : -1;
    });
    body.setAttribute('aria-labelledby', active.id);
    body.innerHTML = report(tab, data, summary ?? data.last, photo);
    body.scrollTop = 0;
    if (moveFocus) focus(active);
  };
  const confirm = value => {
    confirming = value;
    warn.hidden = !value;
    for (const el of sheet.children) if (el !== warn) el.inert = value;
    focus(value ? cancel : reset);
  };
  exit.onclick = close;
  reset.onclick = () => confirm(true);
  cancel.onclick = () => confirm(false);
  function forget(cleared) {
    data = store.read();
    summary = null;
    buttons[0].textContent = 'Last run';
    select('career');
    confirm(false);
    focus(exit);
    notify(cleared ? 'Stats erased' : 'Cleared this tab. Saved records may remain.');
  }
  erase.onclick = () => forget(store.reset());
  buttons.forEach(button => { button.onclick = () => select(button.dataset.tab, true); });
  function cycle(items, step) {
    const pos = items.indexOf(document.activeElement);
    focus(items[(pos + step + items.length) % items.length]);
  }
  function cycleFocus(step) {
    cycle(confirming ? [cancel, erase] : [exit, find('[aria-selected="true"]'), reset], step);
  }
  // Menu controls normally bind Tab to seat swapping. Within the sheet it
  // cycles the visible controls, including Cancel before a destructive reset.
  sheet.onkeydown = event => {
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      cycleFocus(event.shiftKey ? -1 : 1);
    }
  };
  select(current);
  notify(store.persistent ? 'Saved in this browser' : 'This tab only · Storage unavailable');
  focus(exit);
  return {
    forget,
    press(action) {
      if (['stats', 'back', 'pause', 'help', 'settings'].includes(action))
        return confirming ? cancel.click() : close();
      if (action === 'confirm') {
        const target = document.activeElement;
        if (confirming) return (target === erase ? erase : cancel).click();
        return (target === reset ? reset : exit).click();
      }
      const step = ['left', 'stagePrev', 'up'].includes(action) ? -1 : 1;
      if (action === 'target' || (confirming && ['left', 'right', 'up', 'down'].includes(action)))
        return cycleFocus(step);
      if (confirming) return;
      if (['left', 'right', 'stagePrev', 'stageNext'].includes(action)) {
        const i = tabs.findIndex(([id]) => id === current);
        select(tabs[(i + step + tabs.length) % tabs.length][0], true);
      } else if (['up', 'down'].includes(action)) {
        body.scrollBy(0, step * Math.min(190, body.clientHeight * 0.65));
      }
    },
  };
}
