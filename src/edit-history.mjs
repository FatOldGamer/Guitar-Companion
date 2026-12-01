/** Settings history is kept in memory. Saved projects need no history fields. */
export function createEditHistory(initial, {limit = 30, immutableScore = false} = {}) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('De herstelgeschiedenis moet minstens één stap bewaren.');
  const scores = new WeakMap();
  function capture(value) {
    if (!immutableScore || !value?.score || typeof value.score !== 'object') {
      const snapshot = structuredClone(value);
      return {snapshot, fingerprint:{settings:JSON.stringify(snapshot)}};
    }
    const {score,...state} = value;
    let shared = scores.get(score);
    if (!shared) {
      const snapshot = structuredClone(score);
      shared = {snapshot, json:JSON.stringify(snapshot)};
      scores.set(score,shared);
    }
    const snapshot = structuredClone(state);
    return {snapshot:{...snapshot,score:shared.snapshot}, fingerprint:{score:shared.json,settings:JSON.stringify(snapshot)}};
  }
  const same = (a,b) => a.score===b.score && a.settings===b.settings;
  let {snapshot:current,fingerprint} = capture(initial);
  const backwards = [],forwards = [];
  let activeEntry = null,activeKey;

  function endCoalescing() {
    activeEntry = null;
    activeKey = undefined;
  }

  function commit(next, {label = 'Bewerking',coalesceKey} = {}) {
    const {snapshot,fingerprint:nextFingerprint} = capture(next);
    const merge = coalesceKey !== undefined && coalesceKey !== null &&
      activeKey === coalesceKey && activeEntry === backwards.at(-1);
    if (!merge) endCoalescing();
    if (same(nextFingerprint,fingerprint)) return false;
    const description = typeof label === 'string' && label.trim() ? label.trim() : 'Bewerking';
    forwards.length = 0;
    if (merge) {
      activeEntry.after = snapshot;
      activeEntry.afterFingerprint = nextFingerprint;
      activeEntry.label = description;
      if (same(activeEntry.beforeFingerprint,nextFingerprint)) {
        backwards.pop();
        endCoalescing();
      }
    } else {
      const entry = {before:current,after:snapshot,beforeFingerprint:fingerprint,afterFingerprint:nextFingerprint,label:description};
      backwards.push(entry);
      if (backwards.length > limit) backwards.shift();
      if (coalesceKey !== undefined && coalesceKey !== null) {
        activeEntry = entry;
        activeKey = coalesceKey;
      }
    }
    current = snapshot;
    fingerprint = nextFingerprint;
    return true;
  }

  function undo(steps=1) {
    if(!Number.isInteger(steps)||steps<1||steps>backwards.length)return null;
    endCoalescing();
    for(let step=0;step<steps;step++){
      const entry=backwards.pop();
      forwards.push(entry);
      current=entry.before;
      fingerprint=entry.beforeFingerprint;
    }
    return structuredClone(current);
  }

  function redo() {
    endCoalescing();
    const entry = forwards.pop();
    if (!entry) return null;
    backwards.push(entry);
    current = entry.after;
    fingerprint = entry.afterFingerprint;
    return structuredClone(current);
  }

  function reset(next) {
    ({snapshot:current,fingerprint} = capture(next));
    backwards.length = 0;
    forwards.length = 0;
    endCoalescing();
  }

  return {
    commit,undo,redo,reset,endCoalescing,
    get current() { return structuredClone(current); },
    get canUndo() { return backwards.length > 0; },
    get canRedo() { return forwards.length > 0; },
    get undoLabel() { return backwards.at(-1)?.label ?? ''; },
    get undoLabels() { return backwards.slice(-10).reverse().map(entry=>entry.label); },
    get redoLabel() { return forwards.at(-1)?.label ?? ''; },
  };
}
