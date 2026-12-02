export function applyToLabel(target) {
  return `Toepassen op ${target}`;
}

export function applyCountLabel(result, target) {
  return result ? `Toepassen: ${result} · ${target}` : applyToLabel(target);
}
