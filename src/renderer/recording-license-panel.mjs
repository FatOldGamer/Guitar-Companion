import { instrumentsWithoutRecording } from '../recording-coverage.mjs';
import { recordingLicenseList } from '../recording-library.mjs';

const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );
const searchKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('nl')
    .trim();

export const recordingLicensePanel = `<details class="d5-source-details d5-recording-licenses" data-recording-license-panel>
  <summary>Licenties van opnamebanken</summary>
  <div class="d5-recording-license-fields">
    <label class="field"><span>Zoek opname of instrument</span><input type="search" data-recording-license-search autocomplete="off"></label>
    <label><input type="checkbox" data-recording-license-missing> Geen eigen opname</label>
    <label class="field"><span>Naam</span><select data-recording-license-choice></select></label>
    <p role="status" data-recording-license-count></p>
    <div data-recording-license-results></div>
  </div>
</details>`;

function urlField(label, url) {
  return `<label class="field"><span>${label}</span><input type="url" readonly value="${escape(url)}"></label>`;
}

function recordingDetails({ name, source, license }) {
  return `<dl><dt>Opnamebank</dt><dd>${escape(name)}</dd>
    <dt>Bron</dt><dd>${escape(source.name)}</dd>
    <dt>Licentie</dt><dd>${escape(license.label)}</dd>
    <dt>Herdistributie toegestaan</dt><dd>${escape(license.redistribution)}</dd>
    <dt>Vereiste vermelding</dt><dd>${escape(license.credit)}</dd></dl>
    ${urlField('Bronadres', source.url)}${urlField('Licentieadres', license.termsUrl)}`;
}

function gapDetails({ name, proposal, source, url }) {
  return `<h3>${escape(name)}</h3><p>Geen eigen opname.</p>${
    proposal ? `<p>${escape(proposal)}</p><p>${escape(source)}</p>${urlField('Adres van de bron', url)}` : ''
  }`;
}

const bound = new WeakSet();
export function mountRecordingLicensePanel(root) {
  const panel = root.querySelector('[data-recording-license-panel]');
  if (!panel || bound.has(panel)) return;
  bound.add(panel);
  const search = panel.querySelector('[data-recording-license-search]');
  const missing = panel.querySelector('[data-recording-license-missing]');
  const select = panel.querySelector('[data-recording-license-choice]');
  const count = panel.querySelector('[data-recording-license-count]');
  const detail = panel.querySelector('[data-recording-license-results]');
  let rows = [];
  function showDetails() {
    const row = rows.find(({ id }) => id === select.value);
    detail.innerHTML = row ? (row.license ? recordingDetails(row) : gapDetails(row)) : '';
  }
  function filter() {
    if (!panel.open) return;
    const query = searchKey(search.value);
    const selected = select.value;
    const candidates = missing.checked ? instrumentsWithoutRecording() : recordingLicenseList();
    rows = candidates.filter((row) =>
      searchKey([row.name, row.source?.name, row.license?.label, ...(row.aliases ?? [])].join(' ')).includes(query),
    );
    select.innerHTML = rows.map(({ id, name }) => `<option value="${escape(id)}">${escape(name)}</option>`).join('');
    if (rows.some(({ id }) => id === selected)) select.value = selected;
    select.disabled = !rows.length;
    const [singular, plural] = missing.checked
      ? ['instrumentkeuze', 'instrumentkeuzes']
      : ['opnamebank', 'opnamebanken'];
    count.textContent = rows.length ? `${rows.length} ${rows.length === 1 ? singular : plural}` : 'Geen resultaten';
    showDetails();
  }
  panel.addEventListener('toggle', filter);
  search.addEventListener('input', filter);
  missing.addEventListener('change', filter);
  select.addEventListener('change', showDetails);
  filter();
}
