import { arrangeScore } from '../arrangement.mjs';
import { applyCompositionEdit, remapArrangementState } from '../composition-model.mjs';
import { builderToScore } from '../chord-builder-model.mjs';
import { finalizePartMaterialization } from '../materialization-context.mjs';

export function compositionBasis(state) {
  const original = arrangeScore(state.score, state.partId, { ...state.settings, mode: 'original' }),
    basis = structuredClone(state.score);
  const oldKey = basis.key;
  for (const part of basis.parts) if (part.id !== state.partId && part.key === undefined) part.key = oldKey;
  const active = basis.parts.find((p) => p.id === state.partId),
    composed = structuredClone(original.part);
  Object.assign(active, composed, { chords: structuredClone(state.edited.part.chords) });
  basis.measures = structuredClone(state.edited.score.measures);
  if (active.measures) active.measures = structuredClone(basis.measures);
  basis.key = state.edited.score.key;
  basis.tempo = state.edited.score.tempo;
  basis.tempoMap = structuredClone(state.edited.score.tempoMap || []);
  if (state.edited.score.performanceOrder) basis.performanceOrder = [...state.edited.score.performanceOrder];
  else delete basis.performanceOrder;
  return finalizePartMaterialization(state.score, basis, state.partId, state.edited.score);
}
export function composerMaterial(state, b, { settings = state.settings, defaults, defaultPractice }) {
  if (!b.fromWorkspace) {
    const score = builderToScore(b.model),
      partId = score.parts[0].id;
    return {
      score,
      partId,
      settings: {
        ...defaults(score, partId),
        mode: 'accompaniment',
        family: 'open',
        sheetStyle: 'acoustic',
        notation: 'both',
      },
      practice: { ...defaultPractice, bpm: score.tempo, lastMeasure: score.measures.length },
    };
  }
  const applied = applyCompositionEdit(b.basis, state.partId, b.model, { insertInAllParts: true });
  return appliedCompositionMaterial(state, applied, settings);
}

export function appliedCompositionMaterial(state, applied, settings = state.settings) {
  const part = applied.score.parts.find((row) => row.id === state.partId);
  const baseSettings = {
    ...settings,
    tempo: part.tempo ?? applied.score.tempo,
    targetKey: part.key ?? applied.score.key,
    tempoOverrides: [],
    noteOverrides: (settings.noteOverrides || []).filter((row) => !row.id.startsWith('source:')),
    chordSymbolOverrides: [],
    chordRootOverrides: [],
    measureOverrides: [],
    expressionOverrides: (settings.expressionOverrides || []).filter((row) => !row.id.startsWith('source:')),
  };
  const remapped = remapArrangementState({ settings: baseSettings, practice: state.practice }, applied.mapping).state;
  const partStates = { ...state.partStates };
  for (const [id, mapping] of applied.partMappings ?? [])
    if (id !== state.partId && partStates[id]) {
      const row = partStates[id];
      partStates[id] = {
        ...row,
        ...remapArrangementState({ settings: row.settings, practice: row.practice }, mapping).state,
      };
    }
  return {
    score: applied.score,
    partId: state.partId,
    settings: remapped.settings,
    practice: remapped.practice,
    partStates,
  };
}
