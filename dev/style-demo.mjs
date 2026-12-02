import '../src/styles/app.css';
import { interfaceThemes } from '../src/interface-appearance.mjs';
import { ICON_GENRES, ICON_GENRE_LABELS, uiIcon } from '../src/ui-icons.mjs';

const root = document.documentElement;
const theme = document.querySelector('[name=theme]');
const genre = document.querySelector('[name=genre]');
const emblem = document.querySelector('[data-demo-emblem]');
const choices = [...document.querySelectorAll('.ui-choice')];
const modal = document.querySelector('dialog');

for (const [id, label] of interfaceThemes) theme.add(new Option(label, id));
for (const id of ICON_GENRES) genre.add(new Option(ICON_GENRE_LABELS[id], id));

function paintAppearance() {
  root.dataset.interfaceTheme = theme.value;
  root.dataset.genre = genre.value;
  emblem.innerHTML = uiIcon('genre-' + genre.value, genre.value);
}

function choose(button) {
  for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
}

for (const field of [theme, genre]) field.addEventListener('change', paintAppearance);
for (const button of choices) button.addEventListener('click', () => choose(button));
document.querySelector('[data-demo-reset]').addEventListener('click', () => choose(choices[0]));
document.querySelector('[data-demo-open]').addEventListener('click', () => {
  modal.querySelector('[data-demo-value]').textContent = choices.find((button) => button.ariaPressed === 'true').textContent;
  modal.showModal();
});
document.querySelector('[data-demo-close]').addEventListener('click', () => modal.close('cancel'));
paintAppearance();
