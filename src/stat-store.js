// Version the key so an older tab can't rewrite a newer build's record.
// Pages subdirectories share storage. A Lab reset must leave the live game's record intact.
export const statKey = 'awenimals.lab.stats.v1';
const counts = [
  'attacks', 'hits', 'misses', 'blocked', 'damage', 'taken', 'bestCombo', 'bestDamage',
  'parries', 'blocks', 'pickups', 'reflects', 'specials', 'actions', 'knockouts',
  'wins', 'losses', 'roundWins', 'roundLosses', 'streak', 'bestStreak', 'towers',
  'flawless', 'completions', 'sessions',
];
const zeroes = Object.fromEntries(counts.map(name => [name, 0]));

// Each counter set owns its collections. Practicing a new move must never
// add it to a career record, to the other seat or to the previous recap.
export function emptySide() {
  return { ...zeroes, seconds: 0, fastest: 0, moves: {}, drills: [] };
}

export function emptyRecord() {
  return {
    career: emptySide(), practice: emptySide(), local1: emptySide(), local2: emptySide(),
    pets: {}, last: null,
  };
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// Browser storage is mutable outside the game. Accept only game identifiers,
// including motion attacks (micky_DFJ) and pet-specific drills (micky:beam).
const id = name => typeof name === 'string' && /^[a-z0-9][a-z0-9_:-]{0,63}$/i.test(name)
  && !(name in Object.prototype) && name !== 'prototype';

function readSide(data) {
  const side = emptySide();
  if (!object(data)) return side;
  for (const name of counts) {
    if (Number.isSafeInteger(data[name]) && data[name] >= 0) side[name] = data[name];
  }
  // Preserve subsecond times so short drills and fastest rounds survive a reload.
  for (const name of ['seconds', 'fastest']) {
    const n = data[name];
    if (Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER) side[name] = n;
  }
  if (object(data.moves)) {
    for (const [name, n] of Object.entries(data.moves)) {
      if (id(name) && Number.isSafeInteger(n) && n > 0) side.moves[name] = n;
    }
  }
  if (Array.isArray(data.drills)) side.drills = [...new Set(data.drills.filter(id))];
  return side;
}

function readRecord(data) {
  const record = emptyRecord();
  if (!object(data)) return record;
  for (const group of ['career', 'practice', 'local1', 'local2']) record[group] = readSide(data[group]);
  if (object(data.pets)) {
    for (const [pet, side] of Object.entries(data.pets)) {
      if (id(pet) && object(side)) record.pets[pet] = readSide(side);
    }
  }
  const last = data.last;
  if (object(last) && ['solo', 'tower', 'training', 'local'].includes(last.mode)
    && (last.primary === 0 || last.primary === 1)
    && Array.isArray(last.sides) && last.sides.length === 2 && last.sides.every(object)
    && Array.isArray(last.fighters) && last.fighters.length === 2 && last.fighters.every(id)) {
    record.last = {
      mode: last.mode, primary: last.primary, fighters: [...last.fighters], sides: last.sides.map(readSide),
    };
  }
  return record;
}

export function createStatStore() {
  let storage;
  try {
    storage = globalThis.localStorage;
  } catch {
    // On some browsers even accessing the property throws for offline pages.
  }
  let persistent = !!storage;
  let snapshot = null;

  function read() {
    // Refresh before each merge. A second open tab may have just played a
    // match or reset its history. After a failed write the in-memory copy wins.
    if (persistent) {
      try {
        snapshot = storage.getItem(statKey);
      } catch {
        persistent = false;
      }
    }
    if (!snapshot) return emptyRecord();
    try {
      return readRecord(JSON.parse(snapshot));
    } catch {
      return emptyRecord();
    }
  }

  function write(value) {
    snapshot = value;
    // A full browser quota can prevent saving but still allow a reset.
    if (storage && (persistent || value === null)) {
      try {
        if (value === null) storage.removeItem(statKey);
        else storage.setItem(statKey, value);
        persistent = true;
      } catch {
        persistent = false;
      }
    }
    return persistent;
  }

  return {
    read,
    save: record => write(JSON.stringify(readRecord(record))),
    reset: () => write(null),
    get persistent() { return persistent; },
  };
}
