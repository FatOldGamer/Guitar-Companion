import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {RECORDING_BANKS,RECORDING_CATEGORIES,recordingLicenseList} from '../src/recording-library.mjs';
import {instrumentsWithoutRecording} from '../src/recording-coverage.mjs';

const root=path.resolve(import.meta.dirname,'..');
const sections=Map.groupBy(RECORDING_BANKS,bank=>bank.category);
const manifests=await Promise.all(RECORDING_BANKS.map(bank=>readFile(
  path.join(root,'public/soundfonts',bank.file.replace(/\.sf3$/,'.sources.json')),'utf8').then(JSON.parse)));
const distinctSources=new Set(manifests.flatMap(bank=>bank.samples.map(take=>take.sha256)));
const note=midi=>`${['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12]}${Math.floor(midi/12)-1}`;
const text=value=>String(value??'').replaceAll('|','\\|').replace(/[\r\n]+/g,' ');
const lines=[
  '# Instrumentenbibliotheek',
  '',
  `Deze generatie bevat **${RECORDING_BANKS.length} klankbanken** op basis van **${distinctSources.size.toLocaleString('nl-NL')} met controlesommen vastgelegde bronbestanden**. Een bank kan één standaardinstrument zijn of een afzonderlijk opgenomen speelwijze van dat instrument.`,
  '',
  'Kies in de mixer achtereenvolgens een categorie, instrument en opname. De instrumenttekening toont het model en waar mogelijk de speelwijze. **Speelwijze en opname** toont hoe de klank ontstaat en welk klinkend bereik de opnamebank ondersteunt. Bij slagwerk gelden de geregistreerde MIDI-toetsen. Een partij buiten het opnamebereik krijgt een melding. Iedere bank blijft aan dezelfde fysieke bron gebonden.',
  '',
  'De instrumentkeuze bij een nieuw blad toont welke eigen opname bij de partij hoort. Gebruik het filter **Geen eigen opname** om de ontbrekende instrumentkeuzes te vinden. Een partij zonder eigen opname kan worden geschreven en geëxporteerd. De mixer meldt welke partij geen opname heeft. De andere partijen en de metronoom blijven spelen. Via **MS Basic · algemene klanken** kun je een algemene MIDI-klank instellen.',
  '',
  'Open **Bronnen → Licenties van opnamebanken** voor de bron en licentie per bank. De installatie bevat de licentieteksten en een machineleesbare lijst in `resources/licenses/Recording-Licenses.json`.',
  '',
  'Geef een nieuw instrumenttype een eigen silhouet in `src/recording-symbols-melodic.mjs` of `src/recording-symbols-percussion.mjs`. Gebruik voor een opname het silhouet van het model en voeg zichtbare verschillen toe, bijvoorbeeld ventielen, kastvorm of strijkstok. Techniekvarianten kunnen de tekening van hun basisopname erven via `techniqueOf`. Tekeningen met dezelfde vorm en speelwijze krijgen in de opnamekolom een volgnummer.',
  '',
  '## Klankopbouw',
  '',
  '- Bij fluiten, rietblazers en koper bepalen adem, aanspraak en resonantie de kleur. De banken gebruiken opgenomen dynamiek en, waar beschikbaar, een afzonderlijke vibrato- of staccato-opname. De tenortrombone maakt binnen dezelfde boventoon korte schuifbewegingen. Een wissel naar een andere boventoon zet snel in. [Trombone Legato](https://paws.wcu.edu/dcherry/files/Trombone%20Legato.pdf)',
  '- Bij strijkers zijn aanhoudende streken en pizzicato afzonderlijk bemonsterd. Gemarkeerde noten schakelen op hun eigen tel naar de passende opname waar die beschikbaar is. De houten klankkast en aanslag zijn ook hoorbaar in getokkelde instrumenten. De nylongitaar heeft aparte vinger- en plectrumopnamen. [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound)',
  '- Bij akoestische toetsen bepaalt het mechaniek de aanspraak, bijvoorbeeld een vilten hamer bij een piano, een plectrum bij een klavecimbel en lucht door een pijp bij een kerkorgel. Elektrische toetsen houden onderscheid tussen aangeslagen of getokkelde elementen en FM-synthese. [Versilian Community Sample Library](https://versilian-studios.com/vcsl/)',
  '- Gestemd slagwerk gebruikt de werkelijk klinkende toonhoogte. Houten en metalen instrumenten behouden hun eigen aanslag en uitdoving. In het jazzdrumstel zijn bijvoorbeeld open hi-hat, dichte hi-hat en pedaal afzonderlijke aanslagen. Het sluiten dempt de nog klinkende hi-hat. [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums)',
  '',
  'De vijf hoofdfamilies zijn ontleend aan de Hornbostel–Sachs-classificatie van MIMO. De catalogus groepeert versterkte basgitaren ook bij de snaarinstrumenten omdat de elementen de trilling van de snaren opnemen. [ICOM muziekinstrumentenclassificatie](https://icom-music.mini.icom.museum/resources/classification-of-musical-instruments/)',
  '',
  '## Bronnen voor ontbrekende varianten',
  '',
  '- **Engelse hoorn in F.** Philharmonia levert afzonderlijke noten en sluit herverpakking van de audio als samplebibliotheek uit. De Alpine Project-bewerking van Eddie’s English Horn heeft een licentie zonder afgeleide werken. De oorspronkelijke opnamesessie en licentie van Eddie’s bron zijn niet vastgelegd in de geraadpleegde bronvermeldingen. [Philharmonia](https://philharmonia.co.uk/resources/sound-samples/) · [The Alpine Project](https://alpineproject.wixsite.com/main) · [Sonatina-bronvermelding](https://github.com/peastman/sso/blob/master/README.md)',
  '- **Bassaxofoon in Bes.** Vienna Symphonic Library documenteert echte solo-opnamen per toon. Voor deze commerciële bron is geen toestemming om de samples als eigen klankbank mee te leveren aangetroffen. [Vienna Symphonic Library](https://odl.vsl.co.at/cms-vsl/legacy-manuals/single/ww/vi-dl_full_basssax_patch-matrix-preset_v1.pdf)',
  '- **Sopraan- en baritonukulele.** Het CC0-pakket van Simone Piervergili noemt Mahalo Hano, een serie met zowel sopraan-, concert- als tenormodellen, zonder de exacte maat te vermelden. Het echte Serenader-baritoninstrument bij Pianobook valt onder voorwaarden die herverpakking als sampler uitsluiten. [Mahalo Hano](https://mahaloukuleles.com/ukulele-series/hano-series/) · [Simone Piervergili](https://github.com/NeoSoundFonts/SimonePiervergili-Ukulele) · [Pianobook](https://www.pianobook.co.uk/terms-conditions/)',
  '',
  '## Reproduceerbare bronselectie',
  '',
  'De Conn-baritonsaxofoon gebruikt de opgenomen zachte en luide solonoten uit Bear Sax. De Kala-concertukulele gebruikt per toon één opname van François W. Nel, met voorrang voor de laagste fretpositie. Bouw deze varianten met `node scripts/build-open-variants.mjs baritone-sax-eb ukulele-concert-kala`.',
  '',
  'De vier Fender FSBS-klanken komen van één elektrische gitaar. De schone, jazz- en twee distortionklanken behouden hun versterkerketen. Bij de doedelzak in G staan de twee bourdonpijpen op eigen MIDI-toetsen. Bouw deze vijf banken met `node scripts/build-freepats-library.mjs`. De zessnarige SX-gitaarbanjo heeft zijn eigen opnamebank en wordt gebouwd met `node scripts/build-guitar-banjo.mjs`.',
  '',
  'Voor de C-trompet gebruikt de builder de originele, ongedempte IRCAM-noten uit TinySOL v1. Plaats `TinySOL.zip` en `TinySOL_metadata.csv` uit [de gepinde publicatie](https://zenodo.org/records/3632193) onder `.local/tinysol/`. Voer `node scripts/build-tinysol-trumpet.mjs` uit. De builder controleert de gepubliceerde archief- en metadatacontrolesommen en slaat uitsluitend de geselecteerde originele noten in de opnamebank op.',
  '',
];
for(const [category,heading] of Object.entries(RECORDING_CATEGORIES)){
  const banks=(sections.get(category)??[]).toSorted((a,b)=>a.name.localeCompare(b.name,'nl'));
  lines.push(`## ${heading} · ${banks.length}`,'','| Instrument of speelwijze | Klinkend opnamebereik | Opname en klankvorming |',
    '| --- | --- | --- |');
  for(const bank of banks){
    const range=bank.pitch==='unpitched'?`${bank.keys?.length??1} slagwerktoets(en)`:bank.range.map(note).join('–');
    lines.push(`| ${text(bank.name)} | ${range} | ${text(bank.excitation)} [${text(bank.source.name)}](${bank.source.url}) |`);
  }
  lines.push('');
}
lines.push(
  '## Licenties van alle meegeleverde klankbanken', '',
  'De voorwaarden gelden voor de meegeleverde bestanden. Iowa verleent via de eigen bronpagina onbeperkte toestemming voor projectgebruik, waaronder softwareprojecten. Die toestemming dekt de verwerking en opname in deze app. Herdistributie van de ruwe bestanden als losse download wordt in de verklaring niet apart genoemd.',
  '',
  '| Klankbank | Oorspronkelijke bron | Licentie | Herdistributie toegestaan | Vereiste vermelding |',
  '| --- | --- | --- | --- | --- |',
);
for(const {name,source,license} of recordingLicenseList()){
  lines.push(`| ${text(name)} | [${text(source.name)}](${source.url}) | [${text(license.label)}](${license.termsUrl}) | ${text(license.redistribution)} | ${text(license.credit)} |`);
}

const gaps=instrumentsWithoutRecording();
lines.push('', '## Instrumentkeuzes zonder eigen opname', '',
  `**${gaps.length} instrumentkeuzes** tonen **Geen eigen opname**. De lijst bevat ook General MIDI-effecten en synthesizerklanken die een aparte bank vereisen. Een naam kan voorkomen als General MIDI-keuze en als specifiek notatietype.`,
  '',
  '| Categorie | Keuzes in de instrumentzoeker |',
  '| --- | --- |',
);
for(const [family,types] of Map.groupBy(gaps,row=>row.family)){
  lines.push(`| ${text(family)} | ${types.map(({name,id})=>`${text(name)} (\`${id}\`)`).join(', ')} |`);
}
lines.push('', '## Voorstellen voor ontbrekende banken', '',
  '| Instrument | Voorstel | Bron |',
  '| --- | --- | --- |',
);
const proposed=new Set();
for(const {name,proposal,source,url} of gaps){
  if(!proposal||proposed.has(name))continue;
  proposed.add(name);
  lines.push(`| ${text(name)} | ${text(proposal)} | [${text(source)}](${url}) |`);
}
await writeFile(path.join(root,'docs/instrumentenbibliotheek.md'),lines.join('\n').trimEnd()+'\n');
