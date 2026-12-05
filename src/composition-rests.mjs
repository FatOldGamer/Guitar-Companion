import { restForId, writtenMeasureRests } from './measure-rhythm.mjs';
import { verifyScore } from './project.mjs';

const EPS = 1e-7;
export const restOperationTypes = new Set(['insert-rest', 'set-rest-duration', 'delete-rests']);
const sameLane = (a, b) => (a.staff ?? 1) === (b.staff ?? 1) && String(a.voice ?? '1') === String(b.voice ?? '1');
const intersects = (a, b) => a.beat < b.beat + b.duration - EPS && b.beat < a.beat + a.duration - EPS;

function editedRest(part, grid, index, input, id) {
  const bar = grid[index], { beat, duration, staff = 1 } = input, voice = String(input.voice ?? '1');
  if (!bar || !Number.isFinite(beat) || !Number.isFinite(duration) || duration < 1 / 1024 ||
    beat < bar.start - EPS || beat + duration > bar.start + bar.length + EPS ||
    !Number.isInteger(staff) || staff < 1 || staff > 8 || !voice || voice.length > 32) {
    throw Error('Kies een plek en een rustduur die binnen de maat passen.');
  }
  const spans = writtenMeasureRests(bar, part.id, index).filter(rest => rest.id !== id);
  const result = { beat, duration, staff, voice };
  if ([...part.notes, ...spans].some(event => sameLane(event, result) && intersects(event, result))) {
    throw Error('Op deze plek staat al een noot of rust in dezelfde stem.');
  }
  return { offset: Number((beat - bar.start).toFixed(9)), duration, partId: part.id,
    ...(staff !== 1 ? { staff } : {}), ...(voice !== '1' ? { voice } : {}) };
}

function markRhythm(bar, partId) {
  bar.rhythmDraftParts = [...new Set([...(bar.rhythmDraftParts ?? []), partId])];
}

export function editCompositionRests(score, partId, operation) {
  verifyScore(score);
  const scoreAfter = structuredClone(score), part = scoreAfter.parts.find(row => row.id === partId);
  if (!part) throw Error('Kies een bestaande partij.');
  const grid = part.measures ?? scoreAfter.measures;
  const restIds = [], measureIndices = new Set();
  if (operation.type === 'insert-rest') {
    const index = grid.findIndex(bar => operation.beat >= bar.start - EPS && operation.beat < bar.start + bar.length - EPS);
    const rest = editedRest(part, grid, index, operation);
    const rows = grid[index].rhythmRests ??= [];
    restIds.push(`rest:${index}:rhythmRests:${rows.length}`);
    rows.push(rest);
    measureIndices.add(index);
  } else {
    const targets = operation.type === 'delete-rests' ? [...new Set(operation.restIds ?? [])] : [operation.restId];
    const choices = targets.map(id => restForId(scoreAfter, partId, id));
    if (!choices.length || choices.some(rest => !rest)) throw Error('Selecteer eerst één of meer rusten op het blad.');
    for (const rest of choices.toSorted((a, b) => b.slot - a.slot)) {
      const { id, measureIndex, field, slot } = rest;
      measureIndices.add(measureIndex);
      if (operation.type === 'delete-rests') grid[measureIndex][field].splice(slot, 1);
      else {
        const updated = editedRest(part, grid, measureIndex, { ...rest, duration: operation.duration }, id);
        grid[measureIndex][field][slot] = updated;
        restIds.push(id);
      }
    }
  }
  for (const index of measureIndices) markRhythm(grid[index], partId);
  verifyScore(scoreAfter);
  const labels = { 'insert-rest': 'Rust geplaatst', 'delete-rests': 'Rust verwijderd', 'set-rest-duration': 'Rustduur gewijzigd' };
  return { score: scoreAfter, partId, changed: JSON.stringify(score) !== JSON.stringify(scoreAfter), label: labels[operation.type],
    measureIndices: [...measureIndices], restIds, noteIds: [], noteIndices: [] };
}
