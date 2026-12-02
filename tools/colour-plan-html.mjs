import { familyOf, proposedThemes, themeNames, themes } from './colour-plan-roles.mjs';

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const labels = {
  'samenvoegen': 'Samenvoegen in het plan',
  'beeld-per-venster': 'Voor- en nabeeld per venster nodig',
  'behouden': 'Behoud deze waarde bij de functie',
  'eigenaar': 'Wacht op de eigenaar',
  'gelijk': 'Dezelfde waarde',
};
const layerNames = { '--surface': 'Basis', '--panel': 'Paneel', '--elevated': 'Verhoogd', '--panel-hover': 'Hover' };
const importantRoles = [
  '--playhead-halo', '--theory-ink', '--theory-key', '--theory-secondary', '--theory-cadence',
  '--theory-line', '--warning-tint', '--selection-outline', '--selection-ink', '--accent-outline',
  '--accent-ink', '--focus', '--focus-ink', '--focus-surface',
  '--surface', '--panel', '--elevated', '--panel-hover', '--shadow-1', '--shadow-2', '--shadow-3',
  '--backdrop', '--scrim', '--shadow-tint',
];

function swatch(hex) {
  return /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(hex ?? '')
    ? `<span class="swatch" style="--colour:${hex}"></span><code>${hex}</code>` : '—';
}

function overview(model) {
  const rows = themes.map((theme) => {
    const t = model.totals[theme];
    return `<tr><th>${themeNames[theme]}</th><td>${t.onlySource} → ${t.onlySourceAfter6} → ${t.onlySourceAfter10}</td><td>${t.before}</td>
      <td>${t.after6}</td><td>${t.after10}</td><td>${t.lowerBound}</td><td>${t.ownerHeld}</td></tr>`;
  }).join('');
  const maximum = Math.max(...themes.map((theme) => model.totals[theme].after10));
  const lower = Math.min(...themes.map((theme) => model.totals[theme].lowerBound));
  const blockers = model.totals.light.blockers.slice(0, 5).map(({ role, after10 }) => `${role} (${after10})`).join(', ');
  const goal = lower > model.goal
    ? `De waarden die buiten deze opdracht vallen en de kleuren waarover de eigenaar beslist, vragen samen in ieder thema al meer dan ${model.goal} waarden.`
    : `De berekende routes blijven boven ${model.goal} waarden. ${maximum} is het hoogste totaal na beeldbewijs.`;
  return `<section class="summary"><h2>Doel van ${model.goal} kleurwaarden</h2><table>
    <thead><tr><th>Thema</th><th>Bronpalet vóór → 6 → 10</th><th>Vóór</th><th>Plan t/m ΔE 6</th>
      <th>Prognose t/m ΔE 10</th><th>Ondergrens met behouden kleuren</th><th>Wacht op eigenaar</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p>${escape(goal)} Grootste resterende rollen in licht: ${escape(blockers)}. De roltellingen kunnen dezelfde kleur delen. Het totaal telt iedere waarde maar één keer.</p>
    <p>Unieke waarden over alle drie thema’s samen: ${model.global.before} vóór, ${model.global.after6} t/m ΔE 6, ${model.global.after10} in de prognose met beeldbewijs.</p>
    <p>Vóór telt het versiepalet plus bestaande niet-paletwaarden. Het plan telt ook de zeven gevraagde themarollen en de voorgestelde schaduwwerking. Andere referentiekleuren tellen mee zodra een toepassing ze overneemt. De telling dekt de CSS, inclusief de zes genrevarianten en toepasselijke scherm- en afdrukregels.</p>
  </section>`;
}

function shadowPreview(plan) {
  return `<section class="summary"><h2>Voorstel voor schaduw en afdekking</h2>
    <p>De drie niveaus, scrim en binnentint gebruiken dezelfde kleurbasis ${swatch(plan.tint)}. De dekking en vorm verschillen per toepassing.</p>
    <div class="shadow-preview">${plan.levels.map(({ role, use, shape, color }) =>
      `<article style="box-shadow:${shape} ${color}"><strong>${escape(use)}</strong><small>${role}</small><code>${shape} ${color}</code></article>`
    ).join('')}<article style="box-shadow:inset 0 0 16px ${plan.inset}"><strong>Binnentint</strong><small>--shadow-tint</small>${swatch(plan.inset)}</article>
    <article style="background:${plan.scrim};color:white"><strong>Bedekking achter dialoog</strong><small style="color:inherit">--scrim</small>${swatch(plan.scrim)}</article></div>
    <p>De kaart ligt op het achtergronddoek. Bij een verandering van dekking geldt een apart beeldvoorstel. CIE76 is alleen vergelijkbaar bij gelijke dekking.</p></section>`;
}

function referenceTable(model) {
  return `<section class="summary"><h2>Themawaarden voor ontbrekende en bijzondere rollen</h2>
    <table><thead><tr><th>Functie</th><th>Rol</th><th>Licht</th><th>Donker</th><th>Hoog contrast</th><th>Herkomst</th></tr></thead>
    <tbody>${importantRoles.map((role) => `<tr><td>${escape(familyOf(role))}</td><th><code>${role}</code></th>
      ${themes.map((theme) => `<td>${swatch(model.roleReferences[role]?.[theme])}</td>`).join('')}
      <td>${proposedThemes[role] ? 'Voorstel op dit blad' : 'Bestaande rol'}</td></tr>`).join('')}</tbody></table>
    <p>Schaduwen krijgen drie niveaus met één onderliggende tint. Achtergronddoek, scrim en binnentint hebben ieder een eigen taak. Opaciteit en schaduwgeometrie blijven per voorbeeld zichtbaar in het register.</p>
  </section>`;
}

function countsByTheme(model, role) {
  return `<table class="counts"><thead><tr><th>Thema</th><th>Vóór</th><th>T/m ΔE 6</th><th>Na beeld, t/m ΔE 10</th></tr></thead>
  <tbody>${themes.map((theme) => {
    const found = model.totals[theme].byRole.find((item) => item.role === role);
    return `<tr><th>${themeNames[theme]}</th><td>${found?.before ?? 0}</td><td>${found?.after6 ?? 0}</td><td>${found?.after10 ?? 0}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function resultCell(row, theme) {
  const step = row.plans[theme];
  if (!step) return '<td>—</td>';
  const { after6, after10 } = step;
  const measure = after6.delta === null ? '' : `<small>ΔE ${after6.delta.toLocaleString('nl-NL')} · ${escape(after6.method)}</small>`;
  const later = after6.value === after10.value ? '' : `<small>Prognose ${swatch(after10.value)}
    ${after10.delta === null ? '' : `· ΔE ${after10.delta.toLocaleString('nl-NL')} · ${escape(after10.method)}`}
    ${after10.status === 'beeld-per-venster' ? '· beeld vereist' : ''}</small>`;
  return `<td>${swatch(after6.value)} <small>${escape(labels[after6.status])}</small>
    ${after6.roleVariant ? `<small><code>${escape(after6.roleVariant)}</code></small>` : ''}${measure}${later}</td>`;
}

function application(row) {
  const location = `${row.file}:${row.line}:${row.column}`;
  return `<tr id="gebruik-${row.id}" data-facet="${escape(row.facet)}"><td>${swatch(row.hex)}<small>${escape(row.token)}</small></td>
  <td><strong>${escape(row.facet)}</strong>${row.layer ? ` <small>${layerNames[row.layer]}</small>` : ''}
    ${row.owner ? `<small>${escape(row.owner)}</small>` : ''}</td>
  ${themes.map((theme) => resultCell(row, theme)).join('')}
  <td><details><summary>${escape(location)} · <code>${escape(row.property)}</code></summary>
    <code class="source">${escape(row.selectors?.join(', ') || row.selector)}</code><code class="source">${escape(row.value)}</code>
    ${row.consumers?.map(({ file, line, property }) => `<small>Doorgifte ${escape(file)}:${line} · ${escape(property)}</small>`).join('') ?? ''}
  </details></td></tr>`;
}

function familySections(model) {
  const families = Map.groupBy(model.applications, ({ family }) => family);
  return [...families].sort(([first], [second]) =>
    first === 'Besluit eigenaar' ? 1 : second === 'Besluit eigenaar' ? -1 : first.localeCompare(second, 'nl'))
    .map(([family, rows]) => `<section class="family" data-family><h2>${escape(family)} <small>${rows.length} toepassingen</small></h2>
    ${[...Map.groupBy(rows, ({ role }) => role)].sort(([a], [b]) => a.localeCompare(b)).map(([role, uses]) =>
      `<details data-role><summary><code>${escape(role)}</code> · ${uses.length} toepassingen</summary>
      ${countsByTheme(model, role)}<table class="detail"><thead><tr><th>Vóór</th><th>Eigenschap</th>
      <th>Licht</th><th>Donker</th><th>Hoog contrast</th><th>CSS-declaratie</th></tr></thead><tbody>
      ${uses.map(application).join('')}</tbody></table></details>`).join('')}</section>`).join('');
}

export function colourPlanHtml(model) {
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Guitarist Companion · kleurplan per functie</title><style>
  *{box-sizing:border-box}body{margin:0;background:#e8eff4;color:#172635;font:14px/1.45 system-ui,sans-serif}
  main{max-width:1460px;margin:auto;padding:28px}h1,h2,p{margin:0}h1{font-size:30px}
  header p,.summary p{margin:7px 0}.summary,.family{background:#fff;margin-top:12px;padding:12px;border:1px solid #becbd6;border-radius:6px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0}th,td{text-align:left;vertical-align:top;padding:4px 7px;border:1px solid #dfe7ed}
  th{background:#f5f8fa}.counts{width:auto}.detail{font-size:11px}h2{font-size:17px}
  details[data-role]{border:1px solid #becbd6;border-radius:4px;margin:5px 0;padding:5px}
  summary{cursor:pointer}small,.source{display:block;color:#4b6176}.source{overflow-wrap:anywhere}
  h2 small{display:inline;margin-left:10px;font-weight:400}.swatch{width:25px;height:13px;border:1px solid #879daf;background:
  linear-gradient(var(--colour),var(--colour)),repeating-conic-gradient(#d5dce1 0 25%,#fff 0 50%) 0/8px 8px;display:inline-block;margin-right:5px;vertical-align:-2px}
  .registry{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:4px}.registry li{list-style:none;padding:7px;background:#f5f8fa}
  .shadow-preview{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:16px;background:#edf2f7;padding:20px;margin-top:8px}
  .shadow-preview article{background:#fff;border-radius:4px;padding:12px}
  a{color:#265d96}select{font:inherit;margin-left:5px}.controls{margin-top:13px;display:flex;flex-wrap:wrap;gap:14px}
  [hidden]{display:none}@media(max-width:700px){main{padding:10px}.family,.summary{overflow:auto}table{min-width:620px}}
  </style><main><header><h1>Kleurplan per functie</h1>
    <p>${model.historicalValues.length} paletwaarden en ${model.applications.length} toepassingen uit 0.6d.10. Elke toepassing heeft een rolnaam of een expliciet besluitpunt.</p>
    <p>${escape(model.method)}. Samenvoegen gebeurt alleen binnen dezelfde rol en eigenschap. De prognose boven ΔE 6 vraagt beeld per venster. Dit blad toont het voorstel en verandert de app niet.</p>
  </header>${overview(model)}${referenceTable(model)}${shadowPreview(model.shadowPlan)}
  <p>Alle ${model.initialUnassignedPlanes} vlakken uit de eerdere restcategorie hebben nu een laag. De 14 groene koppen en 104 warme aardetinten blijven zichtbaar bij ‘Besluit eigenaar’.</p>
  <div class="controls"><label>Eigenschap<select id="facet"><option value="">Alles</option>
    ${[...new Set(model.applications.map(({ facet }) => facet))].sort().map((facet) => `<option value="${escape(facet)}">${escape(facet)}</option>`).join('')}
    </select></label><button type="button" id="expand-all">Alle functies openen</button>
    <a href="#register">Naar het oorspronkelijke palet</a></div>
  ${familySections(model)}
  <section class="summary" id="register"><h2>Alle oorspronkelijke waarden</h2><ul class="registry">
    ${model.historicalValues.map(({ token, hex }) => `<li data-token="${token}">${swatch(hex)}<small>${token}</small></li>`).join('')}
  </ul></section><script>
  const facet = document.getElementById('facet');
  facet.addEventListener('change', () => {
    for (const role of document.querySelectorAll('[data-role]')) {
      const rows = [...role.querySelectorAll('[data-facet]')];
      for (const row of rows) row.hidden = Boolean(facet.value && row.dataset.facet !== facet.value);
      role.hidden = rows.every((row) => row.hidden);
      if (facet.value && !role.hidden) role.open = true;
    }
    for (const area of document.querySelectorAll('[data-family]'))
      area.hidden = [...area.querySelectorAll('[data-role]')].every((role) => role.hidden);
  });
  document.getElementById('expand-all').addEventListener('click', (event) => {
    const visible = [...document.querySelectorAll('[data-role]:not([hidden])')];
    const expand = visible.some((role) => !role.open);
    for (const role of visible) role.open = expand;
    event.target.textContent = expand ? 'Alle functies sluiten' : 'Alle functies openen';
  });
  </script></main></html>\n`;
}
