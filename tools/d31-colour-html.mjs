import { themeNames, themes } from './d31-colour-roles.mjs';

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const codes = {
  'zelfde-waarde': 'Dezelfde waarde',
  'binnen-6': 'Tot ΔE 6',
  'beeld-6-tot-10': 'Voor- en nabeeld',
  'beeld-en-betekenis': 'Voorstel op basis van functie',
  'eigen-betekenis-met-beeld': 'Eigen betekenis · beeld nodig',
};
const coverageNames = {
  'in-beeld-gemeten': 'CSS-regel gebruikt',
  'niet-gezien-in-gemeten-routes': 'CSS-regel ongezien in de proeven',
  'dekking-onbekend': 'Dekking onbekend',
};

function swatch(hex) {
  const sample = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(hex) ? `<i style="--kleur:${hex}"></i>` : '';
  return `<span class="swatch">${sample}<code>${escape(hex)}</code></span>`;
}

function summary(model) {
  return `<section class="summary"><h2>Budget inclusief vaste kleuren</h2>
    <div class="metrics">${themes.map((theme) => {
      const { before, after, fixed } = model.summary[theme];
      return `<div><span>${themeNames[theme]}</span><strong>${after} / ${model.limits.perTheme}</strong>
        <small>${before} bronwaarden · ${fixed} vaste kleuren</small></div>`;
    }).join('')}<div><span>Unie van drie thema’s</span><strong>${model.union.length} / ${model.limits.union}</strong>
        <small>Unieke waarden in het voorstel</small></div></div>
    <p>Alle drie thema’s blijven binnen het bevestigde budget. De telling omvat de schaduwen, transparantie en de vaste themareferenties. Ze rekent geen verwijderingen uit de dekkingsproef mee.</p>
    <p>Gelijke waarden tellen één keer in het totaal. Een rand en een tekstkleur houden ook bij dezelfde waarde hun eigen rol.</p>
    <p>Als alle huidige groene en warme waarden bovenop het doelpalet blijven, telt de unie ${model.unionWithOldOwnerColours.length} waarden en tellen licht, donker en hoog contrast
      respectievelijk ${themes.map((theme) => model.summary[theme].withOldOwnerColours).join(', ')}.</p>
    <p>Dit is het doorgerekende voorstel voor het palet. Wijzigingen die beeldbewijs of een keuze van de eigenaar vragen, zijn als zodanig gemarkeerd.</p></section>`;
}

function fixedReport(model) {
  const history = themes.map((theme) => {
    const row = model.history[theme];
    return `<tr><th>${themeNames[theme]}</th><td>${row.lowerBound}</td><td>${row.fixed}</td><td>${row.ownerHeld}</td>
      <td>${row.independentLowerBound}</td></tr>`;
  }).join('');
  return `<section class="summary" id="ondergrens"><h2>D31.2 · De ondergrens zonder eigenaarsbesluit</h2>
    <table><thead><tr><th>Thema</th><th>Vorige ondergrens</th><th>Vaste waarden</th><th>Voorheen gereserveerd</th>
      <th>Onafhankelijke ondergrens</th></tr></thead><tbody>${history}</tbody></table>
    <p>De 55 gereserveerde kleuren zijn keuzes, geen vaste ondergrens. Elke gereserveerde toepassing heeft in dit voorstel ook een toewijzing.</p>
    ${themes.map((theme) => `<details><summary>${themeNames[theme]} · ${model.fixed[theme].length} vaste kleuren</summary>
    <table><thead><tr><th>Kleur</th><th>Waarom de waarde blijft</th><th>Herkomst in v0.6d.10</th></tr></thead><tbody>
      ${model.fixed[theme].map(({ value, reasons, sources }) => `<tr><td>${swatch(value)}</td><td>${escape(reasons.join(' '))}</td>
        <td>${sources.map((s) => `<small>${escape(s.file)}:${s.line} · ${escape(s.property)} · ${escape(s.rule)}</small>`).join('')}</td></tr>`
      ).join('')}</tbody></table></details>`).join('')}</section>`;
}

function shadowPreview(model) {
  const { shadow, roles } = model;
  const ref = (role) => roles.find((item) => item.role === role)?.hues.light[0];
  return `<section class="summary"><h2>Schaduw en bedekking</h2><p>De drie niveaus gebruiken één tint ${swatch(shadow.tint)}. Ook het achtergronddoek, de scrim en de binnentint tellen mee.</p>
    <div class="shadow-demo">${Object.entries(shadow.levels).map(([role, shape]) =>
      `<article style="box-shadow:${shape} ${ref(role)}"><code>${role}</code><small>${shape} ${ref(role)}</small></article>`
    ).join('')}<article style="box-shadow:inset 0 0 16px ${ref(shadow.detail)}"><code>${shadow.detail}</code><small>${ref(shadow.detail)}</small></article>
    <article style="background:${ref(shadow.scrim)};color:#fff"><code>${shadow.scrim}</code><small style="color:inherit">${ref(shadow.scrim)}</small></article></div></section>`;
}

function budgetTable(model) {
  return `<section class="summary" id="rollen"><h2>Rol × eigenschap × thema</h2>
    <table><thead><tr><th>Functie en rol</th><th>Eigenschap</th><th>Budget</th>
      ${themes.map((theme) => `<th>${themeNames[theme]}<small>Bron → voorstel</small></th>`).join('')}</tr></thead><tbody>
    ${model.roles.map((role, index) => `<tr><th><a href="#rol-${index}"><code>${role.role}</code></a><small>${escape(role.name)}</small></th>
      <td>${role.facet}</td><td>${role.budget}</td>${themes.map((theme) => {
        const row = model.summary[theme].table[index];
        return `<td><small>${row.before.length} → ${row.after.length}</small>${row.after.map(swatch).join('')}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></section>`;
}

function assignment(row) {
  const point = `${row.file}:${row.line}:${row.column}`;
  return `<tr data-theme="${row.theme}" data-coverage="${row.coverage.state}"><td>${themeNames[row.theme]}</td>
  <td>${swatch(row.colour)} → ${swatch(row.to)}<small>${row.delta === null ? 'Geen vlakke bronkleur meetbaar' :
    `ΔE ${row.delta.toLocaleString('nl-NL')} · ${escape(row.method)}`}${row.matte ? ` · ondergrond ${row.matte}` : ''}</small></td>
  <td>${escape(codes[row.status])}<small>${escape(row.owner ?? '')}${row.roleFrom && row.roleFrom !== row.role ?
    ` · van ${escape(row.roleFrom)} naar ${escape(row.role)}` : ''}</small><small>${escape(row.meaning)}</small></td>
  <td>${escape(coverageNames[row.coverage.state])}
    ${row.coverage.windows.length ? `<small>${escape(row.coverage.windows.join(', '))}</small>` : ''}
    ${row.coverage.surfaces.length ? `<small>${row.coverage.surfaces.length} toestanden in de meting${row.coverage.themeConfirmed ? '' : ' · thema onbevestigd'}</small>` : ''}</td>
  <td><details><summary>${escape(point)} · <code>${escape(row.property)}</code></summary>
    <code class="literal">${escape(row.selector)}</code><code class="literal">${escape(row.value)}</code>
    ${row.historicalIds.length ? `<small>Herkomst vorige inventaris ${row.historicalIds.join(', ')}</small>` : ''}</details></td></tr>`;
}

function assignments(model) {
  const keys = Map.groupBy(model.applications, ({ role, facet }) => role + '/' + facet);
  return `<section class="summary" id="toepassingen"><h2>Toewijzingen in de bron</h2>
    <div class="filters"><label>Thema <select name="theme"><option value="">Alle thema’s</option>
      ${themes.map((theme) => `<option value="${theme}">${themeNames[theme]}</option>`).join('')}</select></label>
      <label>Dekking <select name="coverage"><option value="">Alles</option><option value="in-beeld-gemeten">Gebruikt</option>
        <option value="niet-gezien-in-gemeten-routes">Ongezien in proeven</option><option value="dekking-onbekend">Onbekend</option></select></label></div>
    ${model.roles.map(({ role, facet }, index) => {
      const uses = keys.get(role + '/' + facet) ?? [];
      return `<details data-use id="rol-${index}"><summary><code>${role}</code> · ${facet} · ${uses.length} toepassingen</summary>
        <table><thead><tr><th>Thema</th><th>Bron → voorstel</th><th>Besluit en functie</th>
        <th>Vensters</th><th>CSS-declaratie</th></tr></thead><tbody>${uses.map(assignment).join('')}</tbody></table></details>`;
    }).join('')}</section>`;
}

export function colourPlanHtml(model) {
  const used = model.applications.filter(({ coverage }) => coverage.state === 'in-beeld-gemeten').length;
  const unseen = model.applications.filter(({ coverage }) => coverage.state === 'niet-gezien-in-gemeten-routes').length;
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Guitarist Companion · kleurplan op functie</title><style>
  *{box-sizing:border-box}body{margin:0;background:#e8eff4;color:#172635;font:14px/1.45 system-ui,sans-serif}
  main{max-width:1450px;margin:auto;padding:28px}h1,h2,p{margin:0}h1{font-size:30px}
  header p,.summary p{margin:7px 0}.summary{background:#fff;margin-top:12px;padding:12px;border:1px solid #becbd6;border-radius:6px}
  h2{font-size:18px}.metrics,.shadow-demo{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:9px 0}
  .metrics>div,.shadow-demo>article{background:#edf2f7;padding:10px;border-radius:6px}.metrics strong{display:block;font-size:25px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0}th,td{text-align:left;vertical-align:top;padding:4px 7px;border:1px solid #dfe7ed}
  th{background:#f5f8fa}small,.literal{display:block;color:#4b6176}.literal{overflow-wrap:anywhere}
  details{margin:5px 0}details>summary{cursor:pointer;padding:4px}.swatch{display:inline-flex;align-items:center;margin-right:5px;white-space:nowrap}
  .swatch i{width:18px;height:13px;border:1px solid #879daf;background:var(--kleur);margin-right:4px}
  .shadow-demo{background:#edf2f7;padding:14px}.shadow-demo article{background:#fff}
  a{color:#265d96}.filters{display:flex;flex-wrap:wrap;gap:12px;padding:8px 0}select{font:inherit}
  [hidden]{display:none}@media(max-width:700px){main{padding:10px}.summary{overflow:auto}table{min-width:620px}}
  </style><main><header><h1>Kleurplan op functie</h1>
    <p>Guitarist Companion · vergelijking vanuit 0.6d.11-opmaak met een afgebakend doelpalet per rol en eigenschap.</p>
    <p>${escape(model.formula)}. Rand, tekst, vlak, lijn, pictogram en schaduw behouden hun eigen functie.</p>
    <p><a href="#rollen">Rolbudget</a> · <a href="#toepassingen">Toewijzingen en vensters</a> · <a href="#ondergrens">Vaste kleuren</a></p>
  </header>${summary(model)}${fixedReport(model)}${shadowPreview(model)}${budgetTable(model)}
  <section class="summary"><h2>Dekking en beeldbewijs</h2>
    <p>${model.coverageSummary.routes} van ${model.coverageSummary.expected || 'de geplande'} routes gekoppeld, met ${model.coverageSummary.states} momentopnamen en overgangen.</p>
    <p>${model.applications.length} combinaties van kleurlocatie en thema getraceerd. ${used} horen bij CSS-regels die de browser gebruikte. ${unseen} zijn ongezien in de gemeten routes.</p>
    <p>Regelgebruik spreekt zich uit over CSS-dekking. Een vóór- en nabeeld beoordeelt het zichtbare verschil.</p>
    <p>De JSON vermeldt voor elk voorstel de declaratie, het venster, de nieuwe kleur en ΔE. Onbekende dekking blijft zichtbaar. De 14 oude groene en 104 oude warme toepassingen zijn in het bestand gekoppeld aan hun huidige declaraties.</p>
    <p>${model.proposedRemovals.length} waarden zijn kandidaten voor verwijdering omdat hun geregistreerde toepassingen uitsluitend ongezien zijn. Controleer ook vensters of afdruktoestanden die buiten de meting vallen.</p>
  </section>${assignments(model)}<script>
  const filters = [...document.querySelectorAll('.filters select')];
  for (const select of filters) select.addEventListener('change', () => {
    const [theme, coverage] = filters.map((field) => field.value);
    for (const panel of document.querySelectorAll('[data-use]')) {
      const rows = [...panel.querySelectorAll('[data-theme]')];
      for (const row of rows) row.hidden = (theme && row.dataset.theme !== theme) || (coverage && row.dataset.coverage !== coverage);
      panel.hidden = rows.length > 0 && rows.every((row) => row.hidden);
    }
  });
  </script></main></html>\n`;
}
