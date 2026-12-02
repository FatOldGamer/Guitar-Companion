export const themes = ['light', 'dark', 'contrast'];
export const themeNames = { light: 'Licht', dark: 'Donker', contrast: 'Hoog contrast' };

// Each line starts from a function, with a finite set of choices per theme.
const triple = (light, dark, contrast) => ({ light, dark, contrast });
const one = (light, dark = light, contrast = dark) => triple([light], [dark], [contrast]);
const text = one('#182b3e', '#f0f5ff', '#ffffff');
const muted = one('#4b6176', '#bacce1', '#edf3fa');
const link = one('#2b609b', '#b6dcff', '#a9eaff');
const surface = one('#edf2f7', '#172335', '#080d15');
const panel = one('#ffffff', '#202f43', '#101923');
const elevated = one('#f6f9fc', '#293d54', '#1b2b3c');
const hover = one('#edf4fa', '#344c65', '#2b4157');
const border = one('#bdcbd9', '#6684a1', '#b8c5d5');
const controlEdge = one('#7d92aa', '#7897b5', '#b8c5d5');
const focus = one('#2966ac', '#a6d7ff', '#ffe083');
const blue = one('#265d96', '#1d5b9d', '#174e85');
const selection = one('#e2edf8', '#2c4462', '#20364e');
const onBlue = one('#ffffff');
const scoreLine = one('#202323');
const disabled = one('#4b6176', '#bacce1', '#edf3fa');
const warningSurface = one('#f4eee1', '#3c3020', '#302312');
const warningInk = one('#604414', '#f6d69d', '#ffe3ac');
const danger = one('#a73947', '#ffabb7', '#ffc0ca');
const useful = one('#246746', '#a3e4bd', '#b5f9cd');
const keyInk = one('#4a2d68', '#dfcef8', '#f4eaff');
const cadenceInk = one('#244e35', '#a9dbc0', '#c6ffdd');
const tonic = one('#286f9f', '#91c9f8');
const subdominant = one('#6a4fa3', '#cfb3f4');
const dominant = one('#a64b0f', '#f3a974', '#ffc98f');
const amber = one('#f2b85f', '#f3a974', '#ffc98f');
const shadowBase = '#182b3e';

function item(role, group, facet, name, hues, budget = 1) {
  return { role, group, facet, name, hues, budget };
}
const ui = 'Tekst en leesvolgorde';
const planes = 'Vlaklagen';
const controls = 'Bediening';
const feedback = 'Status en controle';
const score = 'Muziek en theorie';
const audio = 'Afspelen';
const depth = 'Schaduw en bedekking';

export const roles = [
  item('--text', ui, 'tekst', 'Leesvolgorde van hoofdtekst, bijschrift, link en tekst op gevulde actie',
    triple([...text.light, ...muted.light, ...link.light, '#ffffff'],
      [...text.dark, ...muted.dark, ...link.dark, '#ffffff'], [...text.contrast, ...muted.contrast, ...link.contrast]), 4),
  item('--heading', ui, 'tekst', 'Titel van venster en kop van een werkgebied', text),
  item('--heading-on-light-surface', ui, 'tekst', 'Kaartkop op een vaste lichte ondergrond', scoreLine),
  item('--text-muted', ui, 'tekst', 'Bijschrift of secundaire tekst', muted),
  item('--link', ui, 'tekst', 'Verwijzing naar bron, document of toelichting', link),
  item('--on-accent', ui, 'tekst', 'Tekst op een gevulde actie', onBlue),
  item('--icon-ink', ui, 'pictogram', 'Herkenbaar pictogram', text),
  item('--icon-muted', ui, 'pictogram', 'Uitgeschakeld of ondergeschikt pictogram', disabled),
  item('--surface', planes, 'vlak', 'Doorgaande basis van de werkruimte', surface),
  item('--panel', planes, 'vlak', 'Paneel, venster of bovenbalk', panel),
  item('--elevated', planes, 'vlak', 'Kaart, keuze of hoger gelegen bedieningsvlak', elevated),
  item('--panel-hover', planes, 'vlak', 'Bediening onder de aanwijzer', hover),
  item('--border', controls, 'rand', 'Subtiele grens, gewone rand en rand van interactieve bediening',
    triple([...border.light, '#d6e2eb', ...controlEdge.light], [...border.dark, '#49647f', ...controlEdge.dark], border.contrast), 3),
  item('--control-border', controls, 'rand', 'Herkenbare rand van invoer en knoppen', controlEdge),
  item('--separator', controls, 'lijn', 'Scheidingslijn tussen gebieden', border),
  item('--accent', controls, 'vlak', 'Vlak van de primaire actie', blue),
  item('--accent-outline', controls, 'rand', 'Rand van een geaccentueerde actie', controlEdge),
  item('--accent-tint', controls, 'vlak', 'Subtiele selectie op scherm en in kaarten', selection),
  item('--selection-outline', controls, 'rand', 'Rand van de gekozen waarde of noot', focus),
  item('--selection-ink', controls, 'tekst', 'Tekst of akkoordnaam in de geselecteerde keuze', text),
  item('--selection-line', controls, 'lijn', 'Lijn die de begrenzing van een selectie toont', focus),
  item('--focus', controls, 'rand', 'Toetsenbordfocus, afzonderlijk van selectie', focus),
  item('--focus-line', controls, 'lijn', 'Toetsenbordfocus in een lijnfiguur', focus),
  item('--focus-ink', controls, 'tekst', 'Tekst van de gefocuste actie', text),
  item('--focus-surface', controls, 'vlak', 'Vulling van de gefocuste keuze', selection),
  item('--nav-active', controls, 'lijn', 'Actief onderdeel in de navigatiebalk', one('#e89556')),
  item('--nav-surface', controls, 'vlak', 'Achtergrond van een werkbalkkeuze', panel),
  item('--amber', controls, 'vlak', 'Amber accent voor herkenbare handelingen', amber),
  item('--warning', feedback, 'rand', 'Rand bij twijfel of waarschuwing', one('#c59031', '#f3a974', '#ffc98f')),
  item('--warning-ink', feedback, 'tekst', 'Waarschuwing lezen op een bijbehorend vlak', warningInk),
  item('--warning-tint', feedback, 'vlak', 'Ondergrond bij waarschuwing', warningSurface),
  item('--danger', feedback, 'tekst', 'Fouttekst bij ongeldige invoer, afspelen of herkenning', danger),
  item('--danger-border', feedback, 'rand', 'Rand bij ongeldige invoer', danger),
  item('--danger-tint', feedback, 'vlak', 'Ongeldige invoer of foutmelding', one('#ffeff1', '#402332', '#351b29')),
  item('--success', feedback, 'tekst', 'Gelukt, geldig of gecontroleerd', useful),
  item('--success-border', feedback, 'rand', 'Rand van een gevalideerd resultaat', useful),
  item('--success-tint', feedback, 'vlak', 'Achtergrond in een gevalideerd resultaat', one('#e4eee7', '#22392c', '#162e20')),
  item('--progress-track', feedback, 'vlak', 'Lege voortgangsmeter', selection),
  item('--progress-fill', feedback, 'vlak', 'Gevulde voortgangsmeter', focus),
  item('--sheet-white', score, 'vlak', 'Papier en afdrukvoorbeeld', one('#ffffff')),
  item('--paper-ink', score, 'tekst', 'Leesinkt op altijd licht papier', scoreLine),
  item('--paper-line', score, 'lijn', 'Lijnen op altijd licht papier', scoreLine),
  item('--paper-edge', score, 'rand', 'Rand rondom papier en afdrukvoorbeeld', border),
  item('--paper-tint', score, 'vlak', 'Markering op licht muziekpapier', one('#e2edf8')),
  item('--theory-ink', score, 'tekst', 'Hoofd- en bijschrifttekst in muziektheorie', text),
  item('--theory-line', score, 'lijn', 'Hals, posities, verbindingen en figuurlijnen', muted),
  item('--theory-border', score, 'rand', 'Rand van analyseveld of tooncategorie', controlEdge),
  item('--theory-surface', score, 'vlak', 'Vlak van hals, toonfiguur en notenfamilie', elevated),
  item('--theory-key', score, 'tekst', 'Toonsoort in de analyse', keyInk),
  item('--theory-key-border', score, 'rand', 'Toonsoortmarkering', one('#ac9fca', '#9d8bbd', '#cfb3f4')),
  item('--theory-key-surface', score, 'vlak', 'Achtergrond bij toonsoortanalyse', one('#e9f3fb', '#2d2540', '#251a37')),
  item('--theory-secondary', score, 'tekst', 'Tussendominant', warningInk),
  item('--theory-secondary-border', score, 'rand', 'Rand bij tussendominant', one('#a88a47', '#bd9e64', '#ffd48e')),
  item('--theory-secondary-surface', score, 'vlak', 'Achtergrond bij tussendominant', warningSurface),
  item('--theory-cadence', score, 'tekst', 'Slotbeweging', cadenceInk),
  item('--theory-cadence-border', score, 'rand', 'Rand bij een slotbeweging', one('#81a78b', '#81a78b', '#a9dbc0')),
  item('--theory-cadence-surface', score, 'vlak', 'Achtergrond bij een slotbeweging', one('#e4eee7', '#22392c', '#162e20')),
  ...[['tonic', tonic, 'Tonica'], ['subdominant', subdominant, 'Subdominant'], ['dominant', dominant, 'Dominant']]
    .flatMap(([name, hue, label]) => ['tekst', 'lijn', 'vlak', 'rand'].map((facet) =>
      item('--theory-' + name, score, facet, label, hue))),
  item('--theory-root', score, 'vlak', 'Markering van de grondtoon', tonic),
  item('--transport', audio, 'vlak', 'Oranje afspeelactie', one('#a64b0f')),
  item('--transport-edge', audio, 'rand', 'Rand van afspelen', one('#a64b0f')),
  item('--tempo-mark', audio, 'vlak', 'Metronoom, tellen en tempotrack', useful),
  item('--tempo-line', audio, 'lijn', 'Lijn in metronoomfiguur of tempotrack', useful),
  item('--playhead', audio, 'lijn', 'Speellijn in het muziekblad', one('#1565b7')),
  item('--playhead-halo', audio, 'schaduw', 'Contour die de speellijn vrijhoudt', one('#ffffff99')),
  item('--backdrop', depth, 'vlak', 'Achtergronddoek rond een afdrukvoorvertoning', surface),
  item('--scrim', depth, 'vlak', 'Bedekking achter een modaal venster', one(shadowBase + '94')),
  item('--shadow-1', depth, 'schaduw', 'Lichte kaartschaduw', one(shadowBase + '22')),
  item('--shadow-2', depth, 'schaduw', 'Zwevend keuzemenu', one(shadowBase + '33')),
  item('--shadow-3', depth, 'schaduw', 'Schaduw onder een modaal venster', one(shadowBase + '55')),
  item('--shadow-tint', depth, 'schaduw', 'Inwendige licht- of schaduwlaag', one(shadowBase + '22')),
];

export const shadow = {
  tint: shadowBase,
  levels: { '--shadow-1': '0 1px 5px', '--shadow-2': '0 4px 12px', '--shadow-3': '0 12px 30px' },
  backdrop: '--backdrop',
  scrim: '--scrim',
  detail: '--shadow-tint',
};
