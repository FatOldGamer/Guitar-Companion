/** Musical tasks, independent of their window or ribbon presentation. */
const t=(id,label,icon,panel,requires='none',extra={})=>Object.freeze({id,label,icon:'harmony-'+icon,panel,requires,...extra});
const group=(id,label,tools)=>Object.freeze({id,label,tools:Object.freeze(tools)});
export const HARMONY_GROUPS=Object.freeze([
  group('build','Bouwen',[
    t('construct','Akkoord opbouwen','construct','construct','root',{quick:true}),
    t('identify','Geselecteerde klank onderzoeken','quality','identify','notes',{quick:true}),
    t('degrees','Akkoordtonen toevoegen of wijzigen','add','construct','chords',{quick:true}),
    t('root','Grondtoon en akkoordkwaliteit','root','construct','root'),
    t('bass','Een eigen bastoon kiezen','bass','construct','chords'),
    t('omit','Een akkoordtoon weglaten','omit','construct','chords'),
    t('alter','Een akkoordtoon verhogen of verlagen','alter','construct','chords'),
  ]),
  group('grips','Grepen',[
    t('family','Open, barré, power of shell','shell','voicings','chords',{quick:true}),
    t('position','Een halsgebied kiezen','position','voicings','chords',{quick:true}),
    t('inversions','De bas binnen hetzelfde akkoord verplaatsen','inversion','voicings','chords',{quick:true}),
    t('voicings','Andere liggingen vergelijken','voicing','voicings','chords'),
    t('drop2','Drop 2 uit een gesloten vierstemmige ligging','drop2','voicings','chords'),
    t('drop3','Drop 3 uit een gesloten vierstemmige ligging','drop3','voicings','chords'),
    t('refinger','Dezelfde klinkende tonen op andere snaren','refinger','voicings','notes'),
    t('manual','Zelf een greep opbouwen','grip','voicings','chords'),
  ]),
  group('connect','Verbinden',[
    t('voicelead','Grepen verbinden met minder beweging','voicelead','voicings','pair',{quick:true}),
    t('walkdown','Walkdown · dalende baslijn','walkdown','connections','passage',{quick:true}),
    t('walkup','Walkdown · stijgende variant','walkup','connections','passage',{quick:true}),
    t('line-cliche','Eén stem laten bewegen in een akkoord','line','connections','passage'),
    t('turnaround','Een terugkeer naar het begin maken','cadence','connections','passage'),
    t('target','Een doeltoon benaderen','target','connections','passage'),
  ]),
  group('material','Toonmateriaal',[
    t('scales','Toonladders op de hals onderzoeken','scale','scales','none',{quick:true}),
    t('modes','Modi afleiden en vergelijken','mode','scales','none',{quick:true}),
    t('arpeggios','De tonen van een akkoord na elkaar horen','arpeggio','scales','none',{quick:true}),
    t('parallel','Twee ladders vanaf dezelfde grondtoon vergelijken','compare','scales'),
    t('custom-scale','Een eigen stapcyclus onderzoeken','construct','scales'),
    t('ear','Tonen, akkoorden en karakteristieke verschillen horen','ear','scales'),
  ]),
  group('harmony','Harmonie',[
    t('diatonic','Akkoorden uit een toonladder afleiden','diatonic','harmony','none',{quick:true}),
    t('substitute','Alternatieve harmonieën onder dezelfde melodie','substitute','harmony','chords',{quick:true}),
    t('transpose','Een passage naar een andere toonhoogte','transpose','transpose','passage',{quick:true}),
    t('function','Akkoordgraden en mogelijke functies','function','harmony','chords'),
    t('cadences','Slotbewegingen in hun context onderzoeken','cadence','harmony','pair'),
    t('modulation','Gemeenschappelijke akkoorden tussen toonsoorten','modulation','harmony'),
  ]),
  group('compare','Vergelijken',[
    t('compare','Gitaar, bas en bovenstem apart vergelijken','compare','compare','notes',{quick:true}),
    t('ensemble','Gitaarbas en ensemblebas onderscheiden','ensemble','compare','notes',{quick:true}),
    t('style','Een speelstijl vanuit klank en bezetting kiezen','style','voicings','chords',{quick:true}),
    t('explain','De gekozen muziek stap voor stap begrijpen','explain','identify','notes'),
  ]),
]);
export const HARMONY_TOOLS=Object.freeze(HARMONY_GROUPS.flatMap(g=>g.tools));
export function harmonyTool(id){return HARMONY_TOOLS.find(t=>t.id===id)||null;}
export function harmonyToolLabel(tool,context){
  return tool.id==='scales'&&context.guitarCapable===false?'Toonladders onderzoeken':tool.label;
}
const pitchTheoryTools=new Set(['construct','root','identify','scales','modes','arpeggios','parallel','custom-scale','ear','diatonic','function','cadences','modulation','explain']);
export function harmonyToolAvailability(entry,context={}){
  const tool=typeof entry==='string'?harmonyTool(entry):entry;
  if(!tool)return {enabled:false,reason:'Onbekende bewerking.'};
  if(context.percussion)return {enabled:false,instrumentOnly:true,reason:'Toontheorie vraagt een partij met bepaalde toonhoogten.'};
  if(context.guitarCapable===false&&!pitchTheoryTools.has(tool.id))return {enabled:false,instrumentOnly:true,reason:'Deze bewerking gebruikt een gitaarpartij.'};
  const chords=context.chords?.length||0,notes=context.notes?.length||0,range=context.range;
  const contextualChord=tool.id==='function'&&notes&&context.allChords?.some(chord=>chord.beat<=context.notes[0].beat+1e-7);
  const reasons={chords:chords||contextualChord?'':'Selecteer een akkoord in de muziek.',root:chords||notes?'':'Selecteer een noot of een akkoord als uitgangspunt.',notes:notes?'':'Selecteer noten of een maat met klinkende noten.',pair:chords>=2?'':'Selecteer minstens twee akkoorden.',passage:range?'':'Selecteer eerst een maat of passage.'};
  const reason=tool.id==='transpose'&&context.noteOnly?'Selecteer een maat of passage voor transpositie. Losse noten verander je onder Noten → Toonhoogte.':reasons[tool.requires]||'';
  return {enabled:!reason,reason};
}
