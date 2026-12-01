export const sheetSizeGroups = [
  ['notation','Balken, noten en TAB',[
    ['staffHeight','Hoogte van de notenbalk'],
    ['tabHeight','Hoogte van de TAB-balk'],
    ['noteSize','Noten en rusten',150],
    ['tabNumberSize','Fretcijfers'],
  ]],
  ['headings','Titel en bladinformatie',[
    ['titleSize','Titel op de eerste pagina'],
    ['subtitleSize','Ondertitel'],
    ['headingSize','Titel op volgende pagina’s'],
    ['creditSize','Artiest, tempo en bladinformatie'],
    ['formSize','Vormschema, bijvoorbeeld AABA'],
  ]],
  ['harmony','Akkoorden en grepen',[
    ['chordSize','Akkoordnamen'],
    ['gripSize','Grepen bij de akkoorden'],
    ['legendGripSize','Grepen in het overzicht'],
    ['legendTitleSize','Kop van het grepenoverzicht'],
  ]],
  ['markings','Maatteksten en markeringen',[
    ['annotationSize','Maatteksten, breaks en tempoaanwijzingen'],
    ['sectionLetterSize','Sectieletters'],
    ['sectionSize','Sectienamen'],
    ['variationSize','Alternatieve eindes'],
    ['measureNumberSize','Maatnummers'],
    ['techniqueSize','Speeltechnieken'],
  ]],
  ['footer','Onderaan de pagina',[
    ['pageNumberSize','Paginanummer'],
    ['sourceTextSize','Bronvermelding'],
  ]],
  ['base','Basisgrootte en horizontale ruimte',[
    ['textSize','Basisgrootte voor alle teksten',160],
    ['staffWidth','Horizontale ruimte voor muziekregels',100],
  ]],
];

export const sheetSizes = sheetSizeGroups.flatMap(([group,,entries])=>
  entries.map(([name,label,max=200])=>({
    name,label,min:10,max,group,step:['noteSize','textSize','staffWidth'].includes(name) ? 1 : .1,
  })));

const sizeByName = new Map(sheetSizes.map(size=>[size.name,size]));

export function sheetSizeRatio(name,value) {
  const {min,max} = sizeByName.get(name);
  return Math.max(min,Math.min(max,Number(value)||100))/100;
}

export function sheetSizeSettings(saved = {}) {
  const values = Object.fromEntries(sheetSizes.map(({name})=>[name,saved[name] ?? 100]));
  // Earlier projects scaled the staves and fret numbers with the notes.
  for (const name of ['staffHeight','tabHeight','tabNumberSize']) {
    values[name] = saved[name] ?? saved.noteSize ?? 100;
  }
  if (!Object.hasOwn(saved,'gripSize') && Object.hasOwn(saved,'textSize')) {
    values.gripSize = Math.max(42,Math.min(90,60*saved.textSize/100))/60*100;
  }
  return values;
}
