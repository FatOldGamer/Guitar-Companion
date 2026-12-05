import { NOTATION_INSTRUMENTS } from './instruments.mjs';

const plans = new Map([
  [
    'cornet-bb',
    {
      proposal:
        'Neem losse chromatische tonen van een Bes-kornet zonder demper op onder CC0 of CC BY 4.0. Het beschikbare CC BY-materiaal bevat slechts gedempte noten.',
      source: 'thatjeffcarter · Muted Cornet, CC BY 4.0',
      url: 'https://freesound.org/people/thatjeffcarter/packs/11705/',
    },
  ],
  [
    'mandolin',
    {
      proposal:
        'Neem losse noten en tremolo op een akoestische mandoline op onder CC0 of CC BY 4.0. De Philharmonia-opnamen zijn bedoeld voor muziekproductie.',
      source: 'Philharmonia · huidige voorwaarden',
      url: 'https://philharmonia.co.uk/resources/sound-samples/',
    },
  ],
  [
    'english-horn',
    {
      proposal:
        'Neem chromatische tonen van een althobo in F op bij drie dynamieken onder CC0 of CC BY 4.0. De Philharmonia sluit uitgave als samplerinstrument uit.',
      source: 'Philharmonia · huidige voorwaarden',
      url: 'https://philharmonia.co.uk/resources/sound-samples/',
    },
  ],
  [
    'gm:3',
    {
      proposal: 'Bouw een eigen bank uit de echte Francis Bacon-pianotonen van Piotr Barcz.',
      source: 'FreePats · Old Piano FB, CC0',
      url: 'https://freepats.zenvoid.org/Piano/honky-tonk-piano.html',
    },
  ],
  [
    'gm:8',
    {
      proposal:
        'Meet het bereik en de stemming van de afzonderlijke celestatonen. Controleer CC0 per bestand voordat de bank wordt verwerkt.',
      source: 'Macsat-Rd · Celesta, afzonderlijke CC0-opnamen',
      url: 'https://freesound.org/people/Macsat-Rd/packs/23781/',
    },
  ],
  [
    'gm:35',
    {
      proposal:
        'Gebruik de gedocumenteerde losse snaartonen als proef van de klank. Neem aanvullende gevingerde tonen op voor een volledige speelbare bank.',
      source: 'mrforfs · Fretless Bass, afzonderlijke CC0-opnamen',
      url: 'https://freesound.org/people/mrforfs/packs/23201/',
    },
  ],
  [
    'gm:105',
    {
      proposal: 'Controleer het toonbereik en de aanslagen van deze vijf-snarige bank als eigen keuze.',
      source: 'Clive Nelson · Windsor Banjo, gepubliceerd als publiek domein',
      url: 'https://www.polyphone.io/en/soundfonts/plucked-strings/444-windsor-banjo-c1920-1930',
    },
  ],
]);
plans.set('gm:69', plans.get('english-horn'));

for (const id of ['gm:16', 'gm:17', 'gm:18']) {
  plans.set(id, {
    proposal:
      'Bied de CC0-klank aan als expliciet gesynthetiseerde orgelklank. Een eigen opname vraagt een fysieke opname van de betreffende orgelvariant.',
    source: 'FreePats · Drawbar, Percussive en Rock Organ Emulation',
    url: 'https://freepats.zenvoid.org/Organ/electric-organ.html',
  });
}
for (const id of ['gm:52', 'gm:53']) {
  plans.set(id, {
    proposal:
      'Controleer de A- of O-klinkers van professionele zangers op de benodigde registers en maak per klinker een eigen koorbank met bronvermelding.',
    source: 'Wilkins e.a. · VocalSet v1.2, CC BY 4.0',
    url: 'https://zenodo.org/records/1442513',
  });
}

export function instrumentsWithoutRecording() {
  return NOTATION_INSTRUMENTS.filter(({ recorded }) => !recorded)
    .map(({ id, name, family, aliases }) => ({ id, name, family, aliases, ...plans.get(id) }))
    .sort((a, b) => a.family.localeCompare(b.family, 'nl') || a.name.localeCompare(b.name, 'nl'));
}
