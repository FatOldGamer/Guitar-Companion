const EPS = 1e-8;

export const DEFAULT_TEMPO_LADDER = Object.freeze({ enabled: false, step: 5, every: 4, limit: 100 });

const integerBetween = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function isTempoLadder(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof value.enabled === 'boolean' &&
      integerBetween(value.step, 1, 25) &&
      integerBetween(value.every, 1, 32) &&
      integerBetween(value.limit, 20, 200),
  );
}

export function tempoLadderSettings(value) {
  return isTempoLadder(value) ? value : DEFAULT_TEMPO_LADDER;
}

export function ladderPercent(initial, ladder, round) {
  if (!ladder.enabled || round <= 0 || initial >= ladder.limit) return initial;
  return Math.min(ladder.limit, initial + Math.floor(round / ladder.every) * ladder.step);
}

/** Times are measured on the shared playback clock. Each stage contains at
 * most the chosen number of rounds, and the final one can repeat forever. */
export function createPracticeRoundClock(plan) {
  const cycle = plan.cycleDuration ?? plan.duration;
  const ladder = tempoLadderSettings(plan.tempoLadder);
  const start = plan.tempoPercent ?? 100;
  const stages = [{ round: 0, time: 0, duration: cycle, scale: 1, percent: start }];
  if (plan.cycleDuration && ladder.enabled) {
    for (let round = ladder.every; round < (plan.loops ?? Infinity); round += ladder.every) {
      const previous = stages.at(-1),
        percent = ladderPercent(start, ladder, round);
      if (percent === previous.percent) break;
      const scale = start / percent,
        time = previous.time + (round - previous.round) * previous.duration;
      stages.push({ round, time, duration: cycle * scale, scale, percent });
    }
  }
  const stageForRound = (round) => stages.findLast((stage) => stage.round <= round) ?? stages[0];
  function timeForRound(round, time = 0) {
    if (round === Infinity) return Infinity;
    const stage = stageForRound(round);
    return stage.time + (round - stage.round) * stage.duration + time * stage.scale;
  }
  function position(time) {
    if (time < 0 || !plan.cycleDuration) return { round: 0, localTime: time, scale: 1, percent: start };
    const stage = stages.findLast((stage) => stage.time <= time + EPS) ?? stages[0];
    const round = stage.round + Math.floor(Math.max(0, time - stage.time + EPS) / stage.duration);
    const localTime = Math.max(0, (time - timeForRound(round)) / stage.scale);
    return { round, localTime, scale: stage.scale, percent: stage.percent };
  }
  return { timeForRound, position, scaleForRound: (round) => stageForRound(round).scale };
}

export function applyTempoLadder(plan, value) {
  const tempoLadder = tempoLadderSettings(value);
  if (
    !plan.cycleDuration ||
    !tempoLadder.enabled ||
    ladderPercent(plan.tempoPercent, tempoLadder, tempoLadder.every) === plan.tempoPercent
  )
    return plan;
  const configured = { ...plan, tempoLadder };
  return { ...configured, duration: createPracticeRoundClock(configured).timeForRound(plan.loops ?? Infinity) };
}
