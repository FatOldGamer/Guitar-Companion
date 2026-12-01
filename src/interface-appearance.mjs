const preferenceKey = 'guitarist:interface-appearance:v1';
export const interfaceScales = [100, 110, 125, 150];
export const interfaceThemes = [['light', 'Licht'], ['dark', 'Donker'], ['contrast', 'Hoog contrast']];

export function normalizeInterfaceAppearance({scale, theme} = {}) {
  return {
    scale: interfaceScales.includes(Number(scale)) ? Number(scale) : 100,
    theme: interfaceThemes.some(([key]) => key === theme) ? theme : 'light',
  };
}

export function readInterfaceAppearance() {
  try {
    return normalizeInterfaceAppearance(JSON.parse(localStorage.getItem(preferenceKey)) ?? {});
  } catch {
    return normalizeInterfaceAppearance();
  }
}

export function applyInterfaceAppearance(preference) {
  const {scale, theme} = normalizeInterfaceAppearance(preference);
  document.documentElement.dataset.interfaceTheme = theme;
  document.documentElement.style.setProperty('--interface-scale', String(scale / 100));
}

export function saveInterfaceAppearance(changes) {
  const preference = normalizeInterfaceAppearance({...readInterfaceAppearance(), ...changes});
  try { localStorage.setItem(preferenceKey, JSON.stringify(preference)); } catch {}
  applyInterfaceAppearance(preference);
  return preference;
}

export function bindInterfaceAppearance() {
  applyInterfaceAppearance(readInterfaceAppearance());
  window.addEventListener('storage', event => {
    if (event.key === preferenceKey) applyInterfaceAppearance(readInterfaceAppearance());
  });
}
