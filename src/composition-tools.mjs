import {compositionOperationAvailability} from './composition-operations.mjs';
import {instrumentDefinition} from './instruments.mjs';

/** One semantic catalogue for the arrangement ribbon and its commands.
 * A command is an edit request, never an assertion that the audio engine can
 * physically reproduce the technique. See result on every tool. */
const tool=(id,label,icon,requires,command,options={})=>Object.freeze({id,label,icon,requires,action:'composition-tool:'+id,result:'score',...options,command:Object.freeze(command)});
const action=(id,label,icon,requires,target,options={})=>tool(id,label,icon,requires,{type:'action',action:target},options);
const operation=(id,label,icon,edit,options={})=>tool(id,label,icon,'notes',{type:'operation',operation:Object.freeze(edit)},{supportedBy:'operations',...options});
const toggle=(id,label,icon,field,value,options={})=>tool(id,label,icon,'notes',{type:'expression-toggle',field,value},{supportedBy:'expression',result:'notation-and-storage',...options});
const expression=(id,label,icon,patch,options={})=>tool(id,label,icon,'notes',{type:'expression-set',patch:Object.freeze(patch)},{supportedBy:'expression',result:'playback-dependent',...options});
const dialog=(id,label,icon,kind,options={})=>tool(id,label,icon,'notes',{type:'expression-dialog',kind},{supportedBy:'expression',result:'notation-and-storage',...options});
const group=(id,label,tools)=>Object.freeze({id,label,tools:Object.freeze(tools)});

export const COMPOSITION_GROUPS=Object.freeze([
  group('composition','Compositie',[
    action('cards','Geselecteerde passage als akkoordkaarten bewerken','chords','range','progression:cards',{quick:true}),
    action('insert-note','Een noot of rust invoegen','note-add','range','compose-insert-note',{quick:true}),
    action('insert-measure','Maat invoegen na de selectie','measure-add','range','compose-add-measure',{quick:true}),
    action('insert-measure-before','Maat invoegen vóór de selectie','measure-insert-before','range','compose-add-measure-before'),
    action('duplicate-measures','Geselecteerde maten met hun muziek kopiëren','duplicate','range','compose-duplicate-measures'),
    action('delete-measures','Geselecteerde maten verwijderen','measure-delete','range','compose-delete-measures'),
    action('clear-measure-content','Maatinhoud wissen','measure-clear','range','compose-clear-measure-content'),
    operation('delete-notes','Geselecteerde noten vervangen door rusten','rest',{type:'delete-notes',explicitRest:true},{quick:true}),
    operation('duplicate-notes','Geselecteerde noten achter de passage kopiëren','duplicate',{type:'duplicate-notes'}),
    action('select-notes','Noten selecteren','select','none','selection-mode:auto'),
    action('select-measures','Maten selecteren','parts','none','selection-mode:measures'),
    action('select-all','Alle noten in de partij selecteren','selection-all','none','composition-select-all-notes'),
    action('clear-selection','Selectie wissen','selection-clear','none','clear-selection'),
  ]),
  group('pitch','Toonhoogte',[
    operation('semitone-down','Een halve toon lager','pitch-down',{type:'transpose',semitones:-1},{quick:true}),
    operation('semitone-up','Een halve toon hoger','pitch-up',{type:'transpose',semitones:1},{quick:true}),
    operation('diatonic-down','Een toonladderstap lager','diatonic-down',{type:'diatonic',steps:-1}),
    operation('diatonic-up','Een toonladderstap hoger','diatonic-up',{type:'diatonic',steps:1}),
    operation('octave-down','Een octaaf lager','octave-down',{type:'transpose',semitones:-12}),
    operation('octave-up','Een octaaf hoger','octave-up',{type:'transpose',semitones:12},{quick:true}),
    action('transpose-custom','Transponeren over een eigen interval','transpose','notes','compose-transpose'),
    operation('sharp-spelling','Enharmonisch schrijven met kruisen','sharp',{type:'enharmonic',preference:'sharp'}),
    operation('flat-spelling','Enharmonisch schrijven met mollen','flat',{type:'enharmonic',preference:'flat'}),
    operation('cycle-spelling','Enharmonische schrijfwijze wisselen','enharmonic',{type:'enharmonic',preference:'cycle'}),
    operation('interval-third','Een grote terts boven iedere noot toevoegen','interval-up',{type:'add-interval',semitones:4}),
    operation('interval-fifth','Een reine kwint boven iedere noot toevoegen','build-chord',{type:'add-interval',semitones:7}),
    operation('mirror-pitches','Melodie spiegelen rond de eerste toon','mirror',{type:'pitch-mirror'}),
    operation('reverse-pitches','Alleen de toonvolgorde omkeren','reverse',{type:'reverse-pitches'},{minNotes:2}),
    operation('retrograde','Nootvolgorde en ritme achterstevoren zetten','retrograde',{type:'retrograde'},{minNotes:2}),
  ]),
  group('rhythm','Ritme',[
    action('duration-custom','Nootwaarde instellen','duration','notes','notes-duration',{quick:true}),
    operation('whole','Hele noot','duration-whole',{type:'set-duration',duration:4}),
    operation('half','Halve noot','duration-half',{type:'set-duration',duration:2}),
    operation('quarter','Kwartnoot','duration-quarter',{type:'set-duration',duration:1}),
    operation('eighth','Achtste noot','duration-eighth',{type:'set-duration',duration:.5}),
    operation('sixteenth','Zestiende noot','duration-sixteenth',{type:'set-duration',duration:.25}),
    operation('thirtysecond','Tweeëndertigste noot','duration-thirtysecond',{type:'set-duration',duration:.125}),
    operation('dot','Nootwaarde met een punt verlengen','dot',{type:'dot'},{quick:true}),
    operation('undot','Een verlengingspunt verwijderen','duration-quarter',{type:'undot'}),
    operation('duration-double','Nootwaarden verdubbelen','rhythm-double',{type:'scale-duration',factor:2}),
    operation('duration-halve','Nootwaarden halveren','rhythm-half',{type:'scale-duration',factor:.5}),
    operation('triplet','Drie noten in de tijd van twee','tuplet',{type:'tuplet',actual:3,normal:2},{quick:true,minOnsets:3,exactOnsets:3,constraints:['same-voice-and-staff','one-measure','same-duration','consecutive-attacks']}),
    action('tuplet-custom','Eigen antimetrische figuur','tuplet-custom','notes','compose-tuplet',{minOnsets:2}),
    operation('remove-tuplet','Antimetrische figuur verwijderen','tuplet-remove',{type:'remove-tuplet'}),
    operation('split-notes','Noten in twee gebonden delen splitsen','tie',{type:'split'}),
    operation('join-notes','Aansluitende noten met dezelfde toon samenvoegen','legato',{type:'join'},{minNotes:2,constraints:['same-pitch','same-voice','consecutive']}),
    operation('shift-earlier','Een achtste noot eerder schuiven','back',{type:'shift',beats:-.5}),
    operation('shift-later','Een achtste noot later schuiven','next',{type:'shift',beats:.5}),
    operation('quantize-eighth','Nootbeginnen op achtsten uitlijnen','beam-auto',{type:'quantize',grid:.5,mode:'nearest'}),
    operation('quantize-sixteenth','Nootbeginnen op zestienden uitlijnen','beam-join',{type:'quantize',grid:.25,mode:'nearest'}),
  ]),
  group('voices','Stemmen en waardestrepen',[
    ...['1','2','3','4'].map(voice=>operation('voice-'+voice,'Noten naar stem '+voice,'voice-'+voice,{type:'voice',voice},{quick:voice==='1'||voice==='2'})),
    operation('stem-up','Nootstokken omhoog','stem-up',{type:'stem',direction:'up'}),
    operation('stem-down','Nootstokken omlaag','stem-down',{type:'stem',direction:'down'}),
    operation('stem-auto','Automatische richting van nootstokken','stem-auto',{type:'stem',direction:'auto'}),
    operation('stem-none','Nootstokken verbergen','duration-whole',{type:'stem',direction:'none'}),
    operation('beam','Waardestrepen verbinden','beam-join',{type:'beam'},{quick:true,minOnsets:2,constraints:['same-voice-and-staff','short-written-notes','consecutive-attacks']}),
    operation('unbeam','Waardestrepen verbreken','beam-break',{type:'unbeam'}),
    operation('reset-beams','Automatische waardestrepen herstellen','beam-auto',{type:'reset-beams'}),
  ]),
  group('connections','Verbindingen',[
    operation('tie','Overbinding tussen dezelfde tonen','tie',{type:'tie'},{quick:true,minNotes:2,constraints:['matching-pitches','same-voice-and-staff','consecutive-attacks']}),
    operation('untie','Overbinding verwijderen','untie',{type:'untie'}),
    operation('slur','Fraseringsboog toevoegen','slur',{type:'slur'},{quick:true,minOnsets:2,constraints:['same-voice-and-staff']}),
    operation('unslur','Fraseringsboog verwijderen','slur-remove',{type:'unslur'}),
    toggle('let-ring','Noten laten uitklinken','let-ring','articulations','let-ring',{quick:true}),
    toggle('hammer-on','Hammer-on','hammer-on','techniques','hammer-on'),
    toggle('pull-off','Pull-off','pull-off','techniques','pull-off'),
  ]),
  group('articulation','Articulatie',[
    ...[['accent','Accent','accent'],['marcato','Sterk accent / marcato','marcato'],['staccato','Kort spelen / staccato','staccato'],['staccatissimo','Zeer kort spelen / staccatissimo','staccatissimo'],['tenuto','Volle geschreven duur / tenuto','tenuto'],['portato','Gedragen en los / portato','portato'],['spiccato','Springende articulatie / spiccato','spiccato'],['fermata','Fermate','fermata'],['breath','Ademteken','breath'],['caesura','Korte onderbreking / cesuur','caesura'],['stress','Nadruk','stress'],['unstress','Zonder nadruk','unstress'],['scoop','Naar de noot toe glijden','scoop'],['plop','Van boven naar de noot glijden','plop'],['doit','Na de noot omhoog glijden','doit'],['falloff','Na de noot omlaag glijden','falloff']].map(([value,label,icon])=>toggle('articulation-'+value,label,icon,'articulations',value,{quick:['accent','staccato','tenuto'].includes(value)})),
    expression('articulation-clear','Articulatietekens verwijderen','articulation-clear',{articulations:null}),
  ]),
  group('dynamics','Dynamiek',[
    action('dynamic','Dynamiek kiezen','dynamic','notes','notes-dynamic',{quick:true}),
    ...['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff','sf','sfz','sfp','sfpp','fp','rf','rfz','sffz','fz','sfzp'].map(dynamic=>expression('dynamic-'+dynamic,'Dynamiek '+dynamic,'dynamic-'+dynamic,{dynamic})),
    dialog('crescendo','Geleidelijk sterker spelen','crescendo','hairpin',{quick:true,defaultValue:'crescendo'}),
    dialog('diminuendo','Geleidelijk zachter spelen','diminuendo','hairpin',{quick:true,defaultValue:'diminuendo'}),
    toggle('fade-in','Volume laten opkomen','fade-in','techniques','fade-in'),
    toggle('fade-out','Volume laten afnemen','fade-out','techniques','fade-out'),
    toggle('volume-swell','Volume laten opkomen en afnemen','volume-swell','techniques','volume-swell'),
    expression('dynamic-clear','Dynamiekteken en dynamiekboog verwijderen','articulation-clear',{dynamic:null,hairpin:null}),
  ]),
  group('ornaments','Versieringen',[
    ...[['trill','Triller','trill'],['turn','Dubbelslag','turn'],['inverted-turn','Omgekeerde dubbelslag','inverted-turn'],['delayed-turn','Vertraagde dubbelslag','delayed-turn'],['mordent','Mordent','mordent'],['inverted-mordent','Omgekeerde mordent','inverted-mordent'],['shake','Snelle versierende wisseling','shake'],['schleifer','Glijdende voorslag','schleifer']].map(([value,label,icon])=>toggle('ornament-'+value,label,icon,'ornaments',value,{quick:['trill','turn'].includes(value)})),
    dialog('grace','Voorslag instellen','grace','grace',{quick:true}),
    expression('ornament-clear','Versieringen en voorslag verwijderen','articulation-clear',{ornaments:null,grace:null}),
  ]),
  group('string-techniques','Snaartechniek',[
    toggle('arco','Met de strijkstok (arco)','arco','techniques','arco'),
    toggle('pizzicato','Snaar tokkelen (pizzicato)','pizzicato','techniques','pizzicato'),
    dialog('bend','Snaarbuiging instellen','bend','bend',{quick:true}),
    dialog('whammy','Tremolohendel instellen','whammy','whammy'),
    toggle('vibrato','Vibrato met de linkerhand','vibrato','techniques','vibrato',{quick:true}),
    toggle('wide-vibrato','Breed vibrato','wide-vibrato','techniques','wide-vibrato'),
    dialog('tremolo','Tremolo-aanslag instellen','tremolo','tremolo',{quick:true}),
    toggle('tremolo-picking','Snelle herhaalde aanslag / tremolo picking','tremolo-picking','techniques','tremolo-picking'),
    toggle('release','Gebogen snaar terug laten komen','release','techniques','release'),
    ...[['shift-slide','Slide met nieuwe aanslag','slide'],['legato-slide','Slide zonder nieuwe aanslag','legato-slide'],['slide-in-above','Van boven in de noot glijden','slide-in-above'],['slide-in-below','Van onder in de noot glijden','slide-in-below'],['slide-out-up','Na de noot omhoog glijden','slide-out-up'],['slide-out-down','Na de noot omlaag glijden','slide-out-down']].map(([value,label,icon])=>toggle(value,label,icon,'techniques',value)),
    toggle('feedback','Feedback-aanduiding','feedback','techniques','feedback'),
  ]),
  group('attack','Aanslag en dempen',[
    toggle('pick-down','Neerwaartse plectrumaanslag','pick-down','techniques','pick-down',{quick:true}),
    toggle('pick-up','Opwaartse plectrumaanslag','pick-up','techniques','pick-up'),
    toggle('fingerstyle','Met de vingers aanslaan','fingerstyle','techniques','fingerstyle'),
    action('fingering','Vingerzetting instellen','fingering','notes','notes-fingering'),
    toggle('palm-mute','Met de handpalm dempen','palm-mute','techniques','palm-mute',{quick:true}),
    toggle('muted','Gedempt spelen','muted','techniques','muted'),
    toggle('dead-note','Dode noot','dead-note','techniques','dead-note',{quick:true}),
    toggle('tap','Tapping','tap','techniques','tap'),
    toggle('slap','Slap','slap','techniques','slap'),
    toggle('pop','Pop','pop','techniques','pop'),
    toggle('dead-slap','Gedempte slap','dead-slap','techniques','dead-slap'),
    ...[['brush-down','Akkoord neerwaarts strijken','brush-down'],['brush-up','Akkoord opwaarts strijken','brush-up'],['arpeggio-down','Akkoord neerwaarts uitspreiden','arpeggio-down'],['arpeggio-up','Akkoord opwaarts uitspreiden','arpeggio-up'],['rasgueado','Rasgueado','rasgueado'],['pick-scrape','Met het plectrum over de snaar schrapen','pick-scrape']].map(([value,label,icon])=>toggle(value,label,icon,'techniques',value)),
  ]),
  group('harmonics','Flageoletten',[
    ...[['natural-harmonic','Natuurlijke flageolet','natural-harmonic'],['artificial-harmonic','Kunstmatige flageolet','artificial-harmonic'],['pinch-harmonic','Met plectrum en duim gemaakte flageolet','pinch-harmonic'],['tapped-harmonic','Getapte flageolet','tapped-harmonic'],['semi-harmonic','Half flageolet, half grondtoon','semi-harmonic']].map(([value,label,icon],index)=>toggle(value,label,icon,'techniques',value,{quick:index<3})),
  ]),
  group('measure','Maat en aanwijzingen',[
    action('meter','Maatsoort van de selectie','meter','range','compose-meter',{quick:true}),
    action('key','Toonsoort vanaf de geselecteerde maat','key','range','compose-key',{quick:true}),
    action('staff-clef','Sleutel per balk','staff-clef','none','compose-staff-clef'),
    action('barline','Maatstreep kiezen','barline','range','compose-field:endBarline'),
    action('section-letter','Sectieletter','section','range','compose-field:sectionLetter'),
    action('section-name','Sectienaam','section-name','range','compose-field:sectionName'),
    action('measure-text','Tekst bij de geselecteerde maat','text','range','compose-field:text',{quick:true}),
    action('note-text','Tekst boven geselecteerde noten','text','notes','notes-text'),
    action('break','Break bij de selectie','break','range','compose-mark:breakMark'),
  ]),
  group('form','Vorm en herhaling',[
    action('repeat-start','Herhaling openen','repeat-start','range','compose-mark:repeatStart',{quick:true}),
    action('repeat-end','Herhaling sluiten','repeat-end','range','compose-mark:repeatEnd',{quick:true}),
    action('ending','Alternatieve eindes instellen','ending','range','compose-field:volta'),
    action('navigation','Sprongen en afspeelroute instellen','da-capo','range','compose-navigation',{quick:true}),
    action('coda','Coda aangeven','coda','range','compose-mark:coda'),
    action('to-coda','Naar coda aangeven','to-coda','range','compose-mark:toCoda'),
  ]),
  group('tempo','Tempo',[
    action('tempo-point','Geschreven tempo instellen','tempo','range','compose-tempo-point',{quick:true}),
    action('tempo-ramp','Abrupte of geleidelijke tempo-overgang instellen','tempo-ramp','range','compose-tempo-ramp',{quick:true}),
    action('metronome','Metronoom in- of uitschakelen','metronome','none','tempo-click',{quick:true,result:'practice-only'}),
    action('count-in','Aantal maten vooraf aftellen instellen','countin','none','compose-count-in',{result:'practice-only'}),
    action('tempo-percent','Oefensnelheid instellen','percent','none','compose-tempo-percent',{result:'practice-only'}),
  ]),
]);

export const COMPOSITION_TOOLS=Object.freeze(COMPOSITION_GROUPS.flatMap(group=>group.tools));
const byId=new Map(COMPOSITION_TOOLS.map(tool=>[tool.id,tool]));
export function getCompositionTool(id){return byId.get(id)??null;}

const measureKinds=new Set(['measure','line','page']);
const measureEdits=new Set(['duplicate-measures','delete-measures']);
const stringCommands=new Set(['hammer-on','pull-off','bend','whammy','release','shift-slide','legato-slide',
  'feedback','pick-down','pick-up','fingerstyle','palm-mute','dead-note','tap','slap','pop','dead-slap',
  'brush-down','brush-up','rasgueado','pick-scrape','natural-harmonic','artificial-harmonic','pinch-harmonic','tapped-harmonic','semi-harmonic']);
const strungTogether=new Set(['brush-down','brush-up','arpeggio-down','arpeggio-up','rasgueado']);
const bowedPrograms=new Set([40,41,42,43,44,45,48,49,110]);
const removalChecks={
  untie:note=>note.tieStart||note.tieEnd||note.openTieStart||note.repeatTieTo,
  unslur:note=>note.slurs?.length,
  'reset-beams':note=>Array.isArray(note.beams),
  'dynamic-clear':note=>note.expression?.dynamic||note.expression?.hairpin,
  'articulation-clear':note=>note.expression?.articulations?.length,
  'ornament-clear':note=>note.expression?.ornaments?.length||note.expression?.grace,
};
const removalReasons={
  untie:'Selecteer minstens één overgebonden noot.',
  unslur:'Selecteer een begin- of eindnoot van een fraseboog.',
  'reset-beams':'Selecteer noten met handmatig ingestelde waardestrepen.',
  'dynamic-clear':'Selecteer noten met een dynamiekteken of dynamiekboog.',
  'articulation-clear':'Selecteer noten met een articulatieteken.',
  'ornament-clear':'Selecteer noten met een versiering of voorslag.',
};

/** Front-end eligibility; domain edits perform the final timing/pitch checks. */
export function compositionToolAvailability(toolOrId,{notes=[],hasRange=false,selectionKind,measureIndices=[],measures=[],part,scoreKey,performanceOrder,percussion=false}={}){
  const entry=typeof toolOrId==='string'?getCompositionTool(toolOrId):toolOrId;
  if(!entry)return {enabled:false,reason:'Onbekend gereedschap.'};
  const disabled=reason=>({enabled:false,reason});
  const definition=instrumentDefinition(part??{});
  const unpitched=percussion||definition.percussion||notes.some(note=>note.unpitched);
  if(entry.id==='staff-clef'&&(percussion||definition.percussion))return disabled('Deze partij gebruikt een slagwerksleutel.');
  if(entry.id==='transpose-custom'&&unpitched)return disabled('Slagwerknoten zijn klanken, geen toonhoogten. Kies expliciet een slagwerkstem.');
  if(entry.requires==='notes'&&!notes.length)return disabled('Selecteer eerst één of meer noten.');
  if(entry.requires==='range'&&!hasRange)return disabled('Selecteer eerst een maat of passage.');
  if(entry.id==='clear-measure-content'&&(!measureIndices.length||!measureKinds.has(selectionKind)))return disabled('Selecteer hele maten om de inhoud te wissen.');
  if(measureEdits.has(entry.id)&&selectionKind!==undefined&&!measureKinds.has(selectionKind))return disabled('Selecteer hele maten om ze te kopiëren of te verwijderen.');
  if(entry.id==='delete-measures'&&measures.length&&measureIndices.length>=measures.length)return disabled('Bewaar minstens één maat.');
  if(entry.id==='duplicate-measures'){
    if(measures.length+measureIndices.length>1500)return disabled('De kopie overschrijdt de grens van 1.500 maten.');
    if(performanceOrder||part?.performanceOrder||measures.some(bar=>bar.daCapo||bar.dalSegno||bar.coda||bar.toCoda||bar.segno||bar.fine))return disabled('Controleer of vereenvoudig eerst de uitvoeringsroute met sprongtekens.');
    if(measureIndices.some(index=>{const bar=measures[index];return bar?.repeatStart||bar?.repeatEnd||bar?.volta;}))return disabled('De selectie bevat herhalingen of alternatieve eindes.');
  }
  if(entry.id==='select-all'&&Array.isArray(part?.notes)&&!part.notes.length)return disabled('Deze partij heeft geen noten om te selecteren.');
  if(entry.id==='clear-selection'&&selectionKind===null&&!notes.length)return disabled('Er is geen selectie om te wissen.');
  if(part&&stringCommands.has(entry.id)&&(!definition.tabCapable||unpitched))return disabled('Kies noten van een gitaar- of baspartij met snaren.');
  if(part&&['arco','pizzicato'].includes(entry.id)&&!bowedPrograms.has(definition.program))return disabled('Kies noten van een strijkinstrument.');
  if(removalChecks[entry.id]&&!notes.some(removalChecks[entry.id]))return disabled(removalReasons[entry.id]);
  if(entry.minNotes&&notes.length<entry.minNotes)return disabled(`Selecteer minstens ${entry.minNotes} noten.`);
  const needsOnsets=entry.minOnsets||entry.exactOnsets||strungTogether.has(entry.id);
  const attacks=needsOnsets?Map.groupBy(notes,note=>Number(note.beat).toFixed(7)):null;
  if(entry.minOnsets&&attacks.size<entry.minOnsets)return disabled(`Selecteer minstens ${entry.minOnsets} opeenvolgende nootbeginnen.`);
  if(entry.exactOnsets&&attacks.size!==entry.exactOnsets)return disabled(`Selecteer precies ${entry.exactOnsets} nootbeginnen voor deze figuur.`);
  if(strungTogether.has(entry.id)&&[...attacks.values()].some(group=>new Set(group.map(note=>note.midi)).size<2))return disabled('Selecteer per aanslag minstens twee verschillende, gelijktijdige akkoordtonen.');
  const operation=entry.id==='tuplet-custom'?{type:'tuplet',actual:attacks.size,normal:attacks.size-1}:entry.command.operation;
  if(operation){
    const knownBounds=measures.length>0;
    const grid=knownBounds?measures:[{start:0,length:notes.reduce((end,note)=>Math.max(end,note.beat+note.duration),1),numerator:4,denominator:4}];
    return compositionOperationAvailability({measures:grid,key:scoreKey,parts:[{...part,id:'selection',measures:grid,notes,percussion:unpitched}]},
      'selection',{noteIndices:notes.map((_,index)=>index)},operation,{knownBounds});
  }
  return {enabled:true,reason:''};
}
