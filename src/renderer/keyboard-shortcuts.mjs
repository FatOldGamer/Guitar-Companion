import { getCompositionTool } from '../composition-tools.mjs';

const fieldSelector = 'input, textarea, select, [role="combobox"], [role="textbox"], [role="spinbutton"]';
const nativeActivation = 'button, summary, a[href], [role="button"], [role="tab"]';

/** Callers supply only the scopes appropriate for the active pane or modal. */
export function isShortcutField(target) {
  if (target?.isContentEditable || target?.closest?.(fieldSelector)) return true;
  const editor = target?.closest?.('[contenteditable]');
  return Boolean(editor && editor.getAttribute('contenteditable')?.toLowerCase() !== 'false');
}

function command(number, scope, action, keys, label, icon, options = {}) {
  const { aliases = [], note = '', repeat = false, wheel = false, preserveActivation = false } = options;
  return Object.freeze({
    number,
    scope,
    action,
    label,
    icon,
    keys: Object.freeze(keys ? keys.split(' ') : []),
    aliases: Object.freeze(aliases),
    note,
    repeat,
    wheel,
    preserveActivation,
  });
}

function tool(number, id, keys, options = {}) {
  const entry = getCompositionTool(id);
  return command(number, 'selection', entry.action, keys, entry.label, entry.icon, options);
}

const score = (number, action, keys, label, icon, options) =>
  command(number, 'score', action, keys, label, icon, options);
const selection = (number, action, keys, label, icon, options) =>
  command(number, 'selection', action, keys, label, icon, options);
const global = (number, action, keys, label, icon, options) =>
  command(number, 'global', action, keys, label, icon, options);
const gallery = (number, action, keys, label, icon) => command(number, 'gallery', action, keys, label, icon);
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => String(first + index));

export const SHORTCUTS = Object.freeze([
  selection(1, 'keyboard-rest', 'R', 'Rust plaatsen', 'rest', {
    aliases: ['composition-tool:delete-notes', 'entry-rest'],
  }),
  tool(2, 'duration-double', 'Plus ='),
  tool(3, 'duration-halve', '-'),
  tool(4, 'dot', '.'),
  tool(5, 'triplet', 'Control+3'),
  ...range(0, 9).map((digit) => command(6, 'tab', `keyboard-fret:${digit}`, digit, `Fret ${digit} invoeren`, 'tab')),
  command(7, 'staff', 'entry-add', '1', 'Noot invoegen', 'note-add'),
  selection(8, 'keyboard-step-up', 'ArrowUp', 'Een stap hoger of vorige snaar', 'diatonic-up', {
    aliases: ['composition-tool:diatonic-up'],
    repeat: true,
  }),
  selection(8, 'keyboard-step-down', 'ArrowDown', 'Een stap lager of volgende snaar', 'diatonic-down', {
    aliases: ['composition-tool:diatonic-down'],
    repeat: true,
  }),
  tool(9, 'semitone-up', 'Shift+ArrowUp', { repeat: true }),
  tool(9, 'semitone-down', 'Shift+ArrowDown', { repeat: true }),
  tool(10, 'octave-up', 'Control+ArrowUp', { repeat: true }),
  tool(10, 'octave-down', 'Control+ArrowDown', { repeat: true }),
  tool(11, 'cycle-spelling', 'Control+J'),
  tool(12, 'vibrato', 'V'),
  tool(13, 'wide-vibrato', 'Shift+V'),
  tool(14, 'palm-mute', 'X', { note: 'In Guitar Pro demp je met P.' }),
  tool(15, 'dead-note', 'Shift+X', { note: 'In Guitar Pro gebruik je X voor een dode noot.' }),
  tool(16, 'let-ring', 'L'),
  tool(17, 'hammer-on', 'H'),
  tool(18, 'pull-off', 'Shift+H'),
  tool(19, 'legato-slide', 'S'),
  tool(20, 'shift-slide', 'Shift+S'),
  tool(21, 'bend', 'B'),
  tool(22, 'release', 'Shift+B'),
  tool(23, 'natural-harmonic', 'F'),
  tool(24, 'artificial-harmonic', 'Shift+F'),
  tool(25, 'pick-down', 'D'),
  tool(26, 'pick-up', 'U'),
  tool(27, 'tie', 'T'),
  tool(28, 'slur', 'Shift+T'),
  tool(29, 'crescendo', '<'),
  tool(30, 'diminuendo', '>'),
  tool(31, 'articulation-accent', 'A'),
  tool(32, 'articulation-marcato', 'Shift+A'),
  tool(33, 'articulation-staccato', 'K'),
  tool(34, 'articulation-staccatissimo', 'Shift+K'),
  selection(35, 'keyboard-position-previous', 'ArrowLeft', 'Vorige positie', 'back', { repeat: true }),
  selection(35, 'keyboard-position-next', 'ArrowRight', 'Volgende positie', 'next', { repeat: true }),
  selection(36, 'keyboard-measure-previous', 'Control+ArrowLeft', 'Vorige maat', 'back', { repeat: true }),
  selection(36, 'keyboard-measure-next', 'Control+ArrowRight', 'Volgende maat', 'next', { repeat: true }),
  selection(37, 'keyboard-measure-start', 'Home', 'Begin van de maat', 'back'),
  selection(37, 'keyboard-measure-end', 'End', 'Einde van de maat', 'next'),
  selection(38, 'keyboard-extend-left', 'Shift+ArrowLeft', 'Selectie naar links uitbreiden', 'select', {
    repeat: true,
  }),
  selection(38, 'keyboard-extend-right', 'Shift+ArrowRight', 'Selectie naar rechts uitbreiden', 'select', {
    repeat: true,
  }),
  score(39, 'composition-select-all-notes', 'Control+A', 'Alle noten selecteren', 'selection-all', {
    aliases: ['composition-tool:select-all'],
  }),
  selection(40, 'keyboard-clear', 'Escape', 'Selectie of cursor opheffen', 'selection-clear', {
    aliases: ['clear-selection', 'composition-tool:clear-selection'],
  }),
  global(41, 'undo', 'Control+Z', 'Ongedaan maken', 'undo'),
  global(41, 'redo', 'Control+Y Control+Shift+Z', 'Opnieuw uitvoeren', 'redo'),
  selection(42, 'keyboard-delete', 'Delete Backspace', 'Noot in rust veranderen of selectie verwijderen', 'nt-delete', {
    aliases: ['entry-delete'],
  }),
  score(43, 'keyboard-copy', 'Control+C', 'Muziek kopiëren', 'copy'),
  selection(43, 'keyboard-cut', 'Control+X', 'Noten knippen', 'cut'),
  selection(43, 'keyboard-paste', 'Control+V', 'Muziek plakken', 'paste'),
  selection(43, 'keyboard-paste-between', 'Control+Shift+V', 'Muziek ervoor of ertussen plakken', 'paste'),
  tool(44, 'duplicate-notes', 'Control+D'),
  tool(45, 'insert-measure', 'Control+B', { aliases: ['compose-add-measure'] }),
  tool(45, 'insert-measure-before', 'Control+Shift+B', { aliases: ['compose-add-measure-before'] }),
  tool(46, 'delete-measures', 'Control+Delete', { aliases: ['compose-delete-measures'] }),
  tool(46, 'clear-measure-content', 'Shift+Delete', { aliases: ['compose-clear-measure-content'] }),
  global(47, 'keyboard-play-pause', 'Space', 'Afspelen of pauzeren', 'play', {
    aliases: ['transport-play', 'practice-pause'],
    preserveActivation: true,
  }),
  global(48, 'keyboard-play-start', 'Control+Space', 'Afspelen vanaf het begin', 'play'),
  global(49, 'tempo-click', 'M', 'Metronoom aan of uit', 'metronome', { aliases: ['composition-tool:metronome'] }),
  selection(50, 'progression:cards', 'Control+G', 'Akkoordkaarten openen', 'chords', {
    aliases: ['composition-tool:cards', 'chord-workbench'],
  }),
  selection(51, 'progression:all-grips', 'Control+Shift+G', 'Grepen voor de hele partij', 'harmony-grip', {
    aliases: ['context:all-grips'],
  }),
  ...range(1, 9).map((digit) => gallery(52, `gallery:choose-${digit}`, digit, `Greep ${digit} kiezen`, 'harmony-grip')),
  gallery(53, 'gallery:confirm', 'Enter', 'Greep bevestigen en doorgaan', 'check'),
  gallery(54, 'gallery:previous', 'ArrowLeft', 'Vorig akkoord', 'back'),
  gallery(54, 'gallery:next', 'ArrowRight', 'Volgend akkoord', 'next-chord'),
  gallery(55, 'gallery:apply', 'Control+Enter', 'Gekozen grepen toepassen', 'check'),
  gallery(41, 'gallery:undo', 'Control+Z', 'Greepkeuze ongedaan maken', 'undo'),
  gallery(41, 'gallery:redo', 'Control+Y Control+Shift+Z', 'Greepkeuze opnieuw uitvoeren', 'redo'),
  score(56, 'zoom-wheel', '', 'In- of uitzoomen op de muispositie', 'zoom-in', { wheel: true }),
  score(57, 'zoom-in', 'Control+= Control+Plus', 'Inzoomen', 'zoom-in'),
  score(57, 'zoom-out', 'Control+-', 'Uitzoomen', 'zoom-out'),
  score(58, 'zoom-fit', 'Control+0', 'Passend op de breedte', 'zoom-fit'),
  global(59, 'c-search-all', 'Control+K Control+Shift+K', 'Zoek een opdracht', 'search'),
  global(60, 'save-project', 'Control+S', 'Opslaan', 'save'),
  global(60, 'save-project-as', 'Control+Shift+S', 'Opslaan als', 'save-as'),
  global(60, 'open-project', 'Control+O', 'Bestand openen', 'open', { aliases: ['open'] }),
  global(61, 'c-keyboard-help', 'F1', 'Hulp en sneltoetsen', 'info'),
]);

const byScope = new Map();
const byAction = new Map();
for (const shortcut of SHORTCUTS) {
  if (!byScope.has(shortcut.scope)) byScope.set(shortcut.scope, new Map());
  const keys = byScope.get(shortcut.scope);
  for (const key of shortcut.keys) keys.set(key, shortcut);
  for (const id of [shortcut.action, ...shortcut.aliases]) byAction.set(id, shortcut);
}

const displayTokens = Object.freeze({
  Control: 'Ctrl',
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'Spatie',
  Plus: '+',
  '-': '−',
});

export function shortcutForAction(action) {
  const shortcut = byAction.get(action);
  if (!shortcut) return null;
  const label = shortcut.wheel
    ? 'Ctrl+scrollen'
    : shortcut.keys
        .map((key) =>
          key
            .split('+')
            .map((token) => displayTokens[token] ?? token)
            .join('+'),
        )
        .join(' / ');
  return { label, aria: shortcut.keys.join(' '), note: shortcut.note };
}

function keyboardCombination(event) {
  const key =
    event.key === ' ' || event.key === 'Spacebar'
      ? 'Space'
      : event.key === '+'
        ? 'Plus'
        : event.key === '−'
          ? '-'
          : event.key;
  if (!key || key === 'Dead' || key === 'Unidentified') return '';
  const modifiers = [];
  if (event.ctrlKey || event.metaKey) modifiers.push('Control');
  // The key value already describes the produced symbol. Dutch and other
  // layouts may need Shift for <, >, +, = or − on different physical keys.
  const symbol = ['Plus', '=', '-', '<', '>', '.'].includes(key);
  if (event.shiftKey && !symbol) modifiers.push('Shift');
  return [...modifiers, key.length === 1 ? key.toUpperCase() : key].join('+');
}

function eligible(event) {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.altKey &&
    !event.getModifierState?.('AltGraph') &&
    !isShortcutField(event.target)
  );
}

export function resolveShortcut(event, scopes) {
  if (!eligible(event)) return null;
  const combination = keyboardCombination(event);
  for (const scope of scopes) {
    const binding = byScope.get(scope)?.get(combination);
    if (!binding) continue;
    if ((event.repeat && !binding.repeat) || (binding.preserveActivation && event.target?.closest?.(nativeActivation)))
      return null;
    return binding;
  }
  return null;
}

export function resolveWheelShortcut(event, scopes) {
  if (!scopes.includes('score') || !eligible(event) || !(event.ctrlKey || event.metaKey) || !event.deltaY) return null;
  return byAction.get('zoom-wheel');
}
