import assert from 'node:assert/strict';
import {buildOpenInstruments} from './build-versilian-library.mjs';
import {readSfz} from './lib/versilian-sfz.mjs';

const electrophones={
  name:'Greg Sullivan · kinwie',author:'Greg Sullivan',
  repository:'sfzinstruments/GregSullivan.E-Pianos',revision:'8c3e581acda3594b553948ff0222d4f84a698376',
  license:'CC-BY-3.0',licenseMatch:/Attribution 3\.0 Unported/i,
  licenseFile:'recordings/Greg-Sullivan-E-Pianos-CC-BY-3.txt',licensePath:'LICENSE',
  attribution:'E-Pianos by Greg Sullivan, SFZ mapping by kinwie. CC BY 3.0 Unported, https://creativecommons.org/licenses/by/3.0/. Guitarist Companion adapted attack alignment, levels and SF3 encoding.',
};
const accordion={
  name:'Jeff Stauffer · FreePats',author:'Jeff Stauffer',
  repository:'freepats/button-accordion-HN',revision:'d70d16456fd99305d1c24c612b205ab38846eb0f',
  url:'https://freepats.zenvoid.org/Organ/accordion.html',
  licenseFile:'recordings/FreePats-Hohner-Accordion-CC0.txt',licensePath:'LICENSE.txt',
  recording:'Opgenomen door Jeff Stauffer, november 2023; voorbereid door michael02022.',
};
const steelPan={
  name:'Jeff Learman · jSteelDrum',author:'Jeff Learman',
  repository:'sfzinstruments/jlearman.SteelDrum',revision:'dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e',
  license:'Unlicense',licenseMatch:/free and unencumbered software released into the public domain/i,
  licenseFile:'recordings/Jeff-Learman-SteelPan-Unlicense.txt',licensePath:'LICENSE',
  recording:'Eén handgemaakte chromatische C-tenorpan, 24 halve tonen, vijf dynamieklagen in de bron.',
};
const baritoneSax={
  name:'Karoryfer Samples · Bear Sax',author:'Karoryfer Samples',
  repository:'sfzinstruments/karoryfer.bear-sax',revision:'7abb3c652525a15dfac80e1b5dfbba9964ee568f',
  url:'https://shop.karoryfer.com/pages/free-bear-sax',
  licenseFile:'recordings/Karoryfer-Bear-Sax-CC0.txt',licensePath:'LICENSE',
  recording:'Eén Conn-baritonsaxofoon uit 1926, twee opgenomen dynamieken uit de originele solopartij.',
};
const concertUkulele={
  name:'François W. Nel · Ukulele',author:'François W. Nel',
  repository:'francoiswnel/Ukulele',revision:'96afd02638d803b992069cd7c7dc16767e80f4c8',
  url:'https://github.com/francoiswnel/Ukulele',
  licenseFile:'recordings/Francois-W-Nel-Kala-CC0.txt',licensePath:'README.md',
  licenseMatch:/samples are released under \[CC0\]/i,
  recording:'Eén Kala KA-CE concertukulele. Afzonderlijke getokkelde tonen, met in de bron aangegeven snaar en toonhoogte.',
};

function baritoneSoloMap(text){
  const layers=readSfz(text);
  assert.ok(layers.length>0 && layers.length%2===0,'De Conn-solomap moet twee opnamen per opgenomen toon hebben');
  return layers.map(row=>{
    assert.match(row.sample,/^\.\.\/Samples\/[a-z0-9]+_looped_[pf]\.wav$/);
    const soft=row.sample.endsWith('_p.wav');
    const velocity=soft?'lovel=1 hivel=69':'lovel=70 hivel=127';
    const root = row.pitch_keycenter ?? row.lokey;
    return `<region> sample=../${row.sample} lokey=${row.lokey} hikey=${row.hikey} pitch_keycenter=${root} ${velocity}`;
  }).join('\n');
}

function concertUkuleleMap(text){
  assert.match(text,/samples were recorded using a Kala KA-CE concert scale ukulele/i);
  const names=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const openStrings=[[3,60],[2,64],[4,67],[1,69]];
  return Array.from({length:28},(_,index)=>{
    const key=60+index;
    const [string]=openStrings.findLast(([,openPitch])=>openPitch<=key);
    const note=`${names[key%12]}${Math.floor(key/12)-1}`;
    return `<region> sample=Ukulele/Samples/${string}-${note}.wav key=${key}`;
  }).join('\n');
}

const initiatives=[
  {source:accordion,items:[{
    id:'button-accordion-hohner',name:'Knopaccordeon · Hohner HN',patch:'PRESET Button Accordion HN tuned.sfz',
    category:'aerophone',family:'Vrije-rietblazers',program:21,patchProgram:101,defaultFor:21,sustain:true,
    limitToRecordedRange:true,onsetToleranceMs:60,tail:6,
    excitation:'De balg stuurt lucht langs de vrije rieten. De knoppen kiezen welk riet klinkt; de continue luchtstroom draagt de toon.',
    aliases:['accordeon','button accordion','Hohner'],techniques:['Aangehouden toon met balg'],
  }]},
  {source:steelPan,items:[{
    id:'steelpan-c-tenor',name:'Steelpan · C-tenor',patch:'jSteelDrum-noxfade.sfz',
    category:'idiophone',family:'Gestemd slagwerk',program:114,patchProgram:102,defaultFor:114,
    limitToRecordedRange:true,oneShot:true,tail:5,
    excitation:'Twee stokken met rubberkoppen slaan de afzonderlijk gestemde velden van een stalen pan aan. Elk veld laat een eigen grondtoon en gekoppelde metaalmodi resoneren.',
    aliases:['steel drum','steelpan','tenor pan'],techniques:['Enkele malletaanslag'],
  }]},
  {source:baritoneSax,items:[{
    id:'baritone-sax-eb',name:'Baritonsaxofoon in Es · Conn 1926',patch:'Programs/poly/dynfade_map.sfz',
    category:'aerophone',family:'Houtblazers',program:67,patchProgram:106,defaultFor:67,sustain:true,
    limitToRecordedRange:true,onsetToleranceMs:65,tail:7,mapSfz:baritoneSoloMap,
    excitation:'Een enkel riet trilt tegen het mondstuk. De lange conische buis is bovenaan extra omgebogen en loopt onderaan via een ruime bocht uit op een wijde beker.',
    aliases:['baritonsax','baritone sax','baryton','Eb baritone sax','Conn'],techniques:['Aangehouden solotoon, zacht en luid'],
    processing:'44.1 kHz mono Vorbis. Separate recorded soft and loud solo layers, selected by velocity. Preserves original note mapping and usable source loops. Noise, layering and other articulations are excluded.',
  }]},
  {source:concertUkulele,items:[{
    id:'ukulele-concert-kala',name:'Concertukulele · Kala KA-CE',patch:'README.md',
    category:'chordophone',family:'Tokkelinstrumenten',program:24,patchProgram:108,
    limitToRecordedRange:true,mapSfz:concertUkuleleMap,tail:5,
    excitation:'De vingers tokkelen vier snaren. Het concertformaat heeft een mensuur tussen sopraan en tenor. De gebruikelijke hoge G-snaar geeft een gelaagde samenklank wanneer meerdere snaren samen klinken.',
    aliases:['concertukulele','concert ukulele','Kala KA-CE'],techniques:['Getokkelde noten in de eerste beschikbare snaarpositie'],
    processing:'44.1 kHz mono Vorbis. One original take per chromatic pitch, selected from the Kala recording with the nearest lower open string in the original reentrant tuning. No layers or recorded strokes are mixed.',
  }]},
  {source:electrophones,items:[
    {id:'yamaha-cp80',name:'Elektrische vleugel · Yamaha CP80',patch:'CP80/CP80.sfz',
      category:'electrophone',family:'Elektromechanische toetsen',program:2,patchProgram:103,defaultFor:2,tail:8,
      limitToRecordedRange:true,
      excitation:'Vilten hamers slaan echte pianosnaren aan. Piëzo-elementen nemen de trillingen van de snaren bij de brug op en sturen ze naar de versterker.',
      aliases:['CP80','electric grand','elektrische vleugel']},
    {id:'hohner-pianet-t',name:'Elektrische piano · Hohner Pianet T',patch:'Pianet T/Pianet T.sfz',
      category:'electrophone',family:'Elektromechanische toetsen',program:4,patchProgram:104,tail:7,limitToRecordedRange:true,
      excitation:'Kleefkussentjes trekken elk een metalen tong omhoog. Wanneer die loskomt, zet de trillende tong via een elektromagnetische pickup zijn klank om in een elektrisch signaal.',
      aliases:['Pianet','plucked reed']},
    {id:'wurlitzer-ep200',name:'Elektrische piano · Wurlitzer EP200',patch:'Wurlitzer EP200/Wurlitzer EP200.sfz',
      category:'electrophone',family:'Elektromechanische toetsen',program:4,patchProgram:105,defaultFor:4,tail:7,
      limitToRecordedRange:true,
      excitation:'Een hamer slaat een metalen riet aan. Een capacitieve pickup zet het trillen van het riet om in de kenmerkende elektrische klank.',
      aliases:['Wurlitzer','Wurlie','reed electric piano']},
  ]},
];

const selection=new Set(process.argv.slice(2));
const all=selection.size===0;
for(const {source,items} of initiatives){
  const selected=all?items:items.filter(item=>selection.delete(item.id));
  if(selected.length)await buildOpenInstruments(selected,source);
}
assert.deepEqual([...selection],[],'Onbekende instrumenten');
