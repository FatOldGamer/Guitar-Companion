/**
 * Guitarist Companion navigation. The K numbers reference the independent
 * navigation proposal. Controls owned by the score or a dialog retain their
 * surface; this catalogue only declares their discoverable destination.
 */
const item = ([number, action]) => Object.freeze({number:`K${String(number).padStart(3,'0')}`, action});
const group = (id,label,scope,entries,extras=[],{alwaysShow=false}={}) => {
  const items=Object.freeze(entries.map(item));
  return Object.freeze({id,label,scope,items,alwaysShow,actions:Object.freeze([...new Set([...items.map(({action})=>action),...extras])])});
};
const task = (id,label,icon,groups) => Object.freeze({id,label,icon,groups:Object.freeze(groups)});
const area = (id,label,icon,tasks) => Object.freeze({id,label,icon,tasks:Object.freeze(tasks)});

export const WORKSPACE_AREAS=Object.freeze([
  area('files','Muziek','file',[
    task('starten','Starten','file',[
      group('nieuw',"Nieuw",'S',[
        [155,'new-score'],
        [409,'open'],
        [423,'own'],
        [650,'example'],
        [688,'library-search'],
      ]),
      group('verder-werken',"Verder werken",'S',[
        [147,'open-project'],
        [322,'resume-current'],
        [538,'library-recent'],
      ]),
    ]),
    task('partijen','Partijen','parts',[
      group('partij-kiezen',"Partij kiezen",'V',[
        [124,'part-switch:'],
      ]),
      group('toevoegen',"Toevoegen",'S',[
        [247,'part-import'],
        [331,'part-add'],
      ]),
      group('beheren',"Beheren",'P',[
        [510,'parts-manager'],
      ]),
    ]),
    task('bron','Bron','score-preview',[
      group('herkomst',"Herkomst",'V',[
        [161,'inspector:source'],
        [473,'context:source-original-link'],
      ],["panel:source"]),
      group('vergelijken',"Vergelijken",'V',[
        [165,'part-source'],
      ]),
    ]),
  ]),
  area('compose','Noten','notes',[
    task('selecteren','Selecteren','select',[
      group('modus',"Modus",'V',[
        [388,'composition-tool:select-measures'],
        [452,'composition-tool:select-notes'],
      ]),
      group('bereik',"Bereik",'V',[
        [111,'composition-tool:select-all'],
        [310,'select-all'],
        [553,'composition-tool:clear-selection'],
      ]),
      group('direct-op-het-blad',"Direct op het blad",'V',[
        [278,'context:score-rest'],
        [335,'context:score-staff-input'],
        [336,'context:score-tab-input'],
        [431,'context:score-note'],
      ]),
    ]),
    task('invoeren','Invoeren','note-add',[
      group('noot-of-rust',"Noot of rust",'M',[
        [220,'composition-tool:insert-note'],
        [428,'entry-add'],
        [450,'manual-score-entry'],
      ]),
      group('verwijderen',"Verwijderen",'N',[
        [284,'composition-tool:delete-notes'],
        [426,'entry-delete'],
      ]),
      group('typen-op-het-blad',"Typen op het blad",'N',[
        [255,'context:score-fret-keys'],
        [432,'context:score-pitch-keys'],
      ]),
      group('slagwerk',"Slagwerk",'N',[
        [554,'entry-drum-assign'],
        [555,'control:entryDrumPitch'],
      ]),
    ]),
    task('toonhoogte','Toonhoogte','pitch-up',[
      group('stappen',"Stappen",'N',[
        [218,'composition-tool:semitone-up'],
        [219,'composition-tool:semitone-down'],
        [221,'composition-tool:octave-up'],
        [222,'composition-tool:octave-down'],
        [224,'composition-tool:diatonic-up'],
        [225,'composition-tool:diatonic-down'],
      ]),
      group('transponeren',"Transponeren",'N',[
        [615,'composition-tool:transpose-custom'],
      ]),
      group('schrijfwijze',"Schrijfwijze",'N',[
        [238,'composition-tool:sharp-spelling'],
        [239,'composition-tool:flat-spelling'],
        [240,'composition-tool:cycle-spelling'],
      ]),
      group('een-noot',"Eén noot",'N',[
        [167,'sheet-item-reset'],
        [610,'control:note-pitch'],
        [611,'note-step:1'],
        [612,'note-step:-1'],
      ],["panel:notation"]),
    ]),
    task('ritme','Ritme','duration',[
      group('nootwaarde',"Nootwaarde",'N',[
        [308,'composition-tool:whole'],
        [302,'composition-tool:half'],
        [352,'composition-tool:quarter'],
        [20,'composition-tool:eighth'],
        [678,'composition-tool:sixteenth'],
        [620,'composition-tool:thirtysecond'],
        [437,'composition-tool:duration-custom'],
        [276,'context:note-value-palette'],
      ],[],{alwaysShow:true}),
      group('duur-aanpassen',"Duur aanpassen",'N',[
        [226,'composition-tool:undot'],
        [438,'composition-tool:dot'],
        [440,'composition-tool:duration-halve'],
        [441,'composition-tool:duration-double'],
      ]),
      group('triolen-en-antimetrisch',"Triolen en antimetrisch",'N',[
        [125,'composition-tool:remove-tuplet'],
        [182,'composition-tool:triplet'],
        [230,'composition-tool:tuplet-custom'],
      ]),
      group('timing',"Timing",'N',[
        [212,'composition-tool:shift-earlier'],
        [213,'composition-tool:shift-later'],
        [429,'composition-tool:quantize-eighth'],
        [430,'composition-tool:quantize-sixteenth'],
      ]),
    ]),
    task('binden-en-bogen','Binden en bogen','slur',[
      group('binden',"Binden",'N',[
        [10,'composition-tool:join-notes'],
        [444,'composition-tool:split-notes'],
        [494,'composition-tool:tie'],
        [495,'composition-tool:untie'],
      ]),
      group('fraseringsboog',"Fraseringsboog",'N',[
        [252,'composition-tool:slur'],
        [253,'composition-tool:unslur'],
      ]),
    ]),
    task('patronen','Patronen','edit',[
      group('omkeren-en-spiegelen',"Omkeren en spiegelen",'N',[
        [117,'composition-tool:reverse-pitches'],
        [393,'composition-tool:mirror-pitches'],
        [436,'composition-tool:retrograde'],
      ]),
      group('kopieren',"Kopiëren",'N',[
        [283,'composition-tool:duplicate-notes'],
      ]),
      group('tweede-stem-erbij',"Tweede stem erbij",'N',[
        [217,'composition-tool:interval-third'],
        [223,'composition-tool:interval-fifth'],
      ]),
    ]),
  ]),
  area('measures','Maten','meter',[
    task('maten','Maten','meter',[
      group('invoegen',"Invoegen",'A',[
        [368,'composition-tool:insert-measure'],
        [901,'composition-tool:insert-measure-before'],
        [281,'composition-tool:duplicate-measures'],
      ]),
      group('verwijderen',"Verwijderen",'A',[
        [902,'composition-tool:clear-measure-content'],
        [282,'composition-tool:delete-measures'],
      ]),
    ]),
    task('maat-toonsoort-en-tempo','Maat, toonsoort en tempo','staff-clef',[
      group('maatsoort',"Maatsoort",'M',[
        [379,'composition-tool:meter'],
      ]),
      group('toonsoort',"Toonsoort",'M',[
        [614,'composition-tool:key'],
      ]),
      group('sleutel',"Sleutel",'P',[
        [558,'composition-tool:staff-clef'],
      ]),
      group('tempo-bij-selectie',"Tempo bij selectie",'M',[
        [17,'composition-tool:tempo-ramp'],
        [279,'composition-tool:tempo-point'],
      ]),
    ]),
    task('markeringen','Markeringen','text',[
      group('maatstreep',"Maatstreep",'M',[
        [380,'composition-tool:barline'],
      ]),
      group('tekst-en-sectie',"Tekst en sectie",'M',[
        [382,'selected-text-edit'],
        [547,'composition-tool:section-letter'],
        [549,'composition-tool:section-name'],
        [592,'composition-tool:measure-text'],
      ]),
      group('break-en-details',"Break en details",'M',[
        [156,'composition-tool:break'],
        [381,'sheet-dialog:measures'],
      ],["panel:measure-markings"]),
    ]),
    task('herhalen-en-springen','Herhalen en springen','repeat-start',[
      group('herhaling',"Herhaling",'M',[
        [121,'composition-tool:ending'],
        [311,'composition-tool:repeat-start'],
        [312,'composition-tool:repeat-end'],
      ]),
      group('sprongroute',"Sprongroute",'M',[
        [170,'composition-tool:coda'],
        [415,'composition-tool:to-coda'],
        [578,'composition-tool:navigation'],
      ]),
    ]),
  ]),
  area('expression','Uitdrukking','dynamic',[
    task('dynamiek','Dynamiek','dynamic',[
      group('dynamiekpalet',"Van zacht naar luid",'N',[
        [202,'composition-tool:dynamic-pppp'],
        [201,'composition-tool:dynamic-ppp'],
        [200,'composition-tool:dynamic-pp'],
        [199,'composition-tool:dynamic-p'],
        [198,'composition-tool:dynamic-mp'],
        [197,'composition-tool:dynamic-mf'],
        [190,'composition-tool:dynamic-f'],
        [191,'composition-tool:dynamic-ff'],
        [192,'composition-tool:dynamic-fff'],
        [193,'composition-tool:dynamic-ffff'],
        [196,'composition-tool:dynamic'],
      ],[],{alwaysShow:true}),
      group('dynamische-accenten',"Dynamische accenten",'N',[
        [194,'composition-tool:dynamic-fp'],
        [195,'composition-tool:dynamic-fz'],
        [203,'composition-tool:dynamic-rf'],
        [204,'composition-tool:dynamic-rfz'],
        [205,'composition-tool:dynamic-sf'],
        [209,'composition-tool:dynamic-sfz'],
        [207,'composition-tool:dynamic-sfp'],
        [208,'composition-tool:dynamic-sfpp'],
        [210,'composition-tool:dynamic-sfzp'],
        [206,'composition-tool:dynamic-sffz'],
      ]),
      group('opbouwen-en-afnemen',"Opbouwen en afnemen",'N',[
        [269,'composition-tool:crescendo'],
        [270,'composition-tool:diminuendo'],
      ]),
      group('dynamiek-wissen',"Wissen",'N',[
        [211,'composition-tool:dynamic-clear'],
      ]),
    ]),
    task('articulatie-en-versiering','Articulatie en versiering','trill',[
      group('articulatie',"Articulatie",'N',[
        [19,'composition-tool:articulation-accent'],
        [25,'composition-tool:articulation-breath'],
        [180,'composition-tool:articulation-doit'],
        [248,'composition-tool:articulation-falloff'],
        [250,'composition-tool:articulation-fermata'],
        [262,'composition-tool:articulation-portato'],
        [349,'composition-tool:articulation-staccato'],
        [350,'composition-tool:articulation-caesura'],
        [416,'composition-tool:articulation-scoop'],
        [419,'composition-tool:articulation-stress'],
        [445,'composition-tool:let-ring'],
        [577,'composition-tool:articulation-spiccato'],
        [584,'composition-tool:articulation-marcato'],
        [631,'composition-tool:articulation-plop'],
        [646,'composition-tool:articulation-tenuto'],
        [677,'composition-tool:articulation-staccatissimo'],
        [689,'composition-tool:articulation-unstress'],
      ]),
      group('versiering',"Versiering",'N',[
        [187,'composition-tool:ornament-turn'],
        [288,'composition-tool:ornament-schleifer'],
        [408,'composition-tool:ornament-mordent'],
        [462,'composition-tool:ornament-inverted-turn'],
        [463,'composition-tool:ornament-inverted-mordent'],
        [573,'composition-tool:ornament-shake'],
        [619,'composition-tool:ornament-trill'],
        [641,'composition-tool:ornament-delayed-turn'],
        [660,'composition-tool:grace'],
      ]),
      group('articulatie-en-versiering-wissen',"Wissen",'N',[
        [128,'composition-tool:articulation-clear'],
        [640,'composition-tool:ornament-clear'],
      ]),
    ]),
    task('gitaartechniek','Gitaartechniek','guitar-technique',[
      group('gitaartechniekpalet',"Palet",'N',[
        [576,'notes-technique'],
      ]),
      group('legato-en-glijden',"Legato en glijden",'N',[
        [303,'composition-tool:hammer-on'],
        [535,'composition-tool:pull-off'],
        [562,'composition-tool:shift-slide'],
        [563,'composition-tool:slide-out-up'],
        [564,'composition-tool:slide-out-down'],
        [565,'composition-tool:legato-slide'],
        [566,'context:technique-slide'],
        [590,'composition-tool:tap'],
        [630,'composition-tool:slide-in-above'],
        [634,'composition-tool:slide-in-below'],
      ]),
      group('buigen-en-tremolohendel',"Buigen en tremolohendel",'N',[
        [256,'composition-tool:release'],
        [570,'composition-tool:bend'],
        [617,'composition-tool:whammy'],
        [618,'context:technique-whammy'],
      ]),
      group('tremolo-en-vibrato',"Tremolo en vibrato",'N',[
        [158,'composition-tool:wide-vibrato'],
        [572,'composition-tool:tremolo-picking'],
        [616,'composition-tool:tremolo'],
        [642,'composition-tool:vibrato'],
      ]),
      group('dempen-slap-en-pop',"Dempen, slap en pop",'N',[
        [178,'composition-tool:dead-note'],
        [257,'composition-tool:muted'],
        [261,'composition-tool:dead-slap'],
        [394,'composition-tool:palm-mute'],
        [528,'composition-tool:pop'],
        [556,'composition-tool:slap'],
      ]),
      group('aanslag-en-strijken',"Aanslag en strijken",'N',[
        [63,'composition-tool:brush-down'],
        [64,'composition-tool:arpeggio-down'],
        [66,'composition-tool:brush-up'],
        [67,'composition-tool:arpeggio-up'],
        [396,'composition-tool:fingerstyle'],
        [397,'composition-tool:pick-scrape'],
        [422,'composition-tool:pick-down'],
        [491,'composition-tool:pick-up'],
        [536,'composition-tool:rasgueado'],
      ]),
      group('flageolet',"Flageolet",'N',[
        [286,'composition-tool:tapped-harmonic'],
        [298,'composition-tool:semi-harmonic'],
        [351,'composition-tool:artificial-harmonic'],
        [398,'composition-tool:pinch-harmonic'],
        [420,'composition-tool:natural-harmonic'],
      ]),
      group('volume-en-effect',"Volume en effect",'N',[
        [249,'composition-tool:feedback'],
        [647,'composition-tool:fade-out'],
        [648,'composition-tool:fade-in'],
        [649,'composition-tool:volume-swell'],
      ]),
      group('strijkers',"Strijkers",'N',[
        [395,'composition-tool:arco'],
        [569,'composition-tool:pizzicato'],
      ]),
    ]),
    task('notatie-en-tekst','Notatie en tekst','notes',[
      group('nootstokken',"Nootstokken",'N',[
        [130,'composition-tool:stem-auto'],
        [433,'composition-tool:stem-up'],
        [434,'composition-tool:stem-down'],
        [435,'composition-tool:stem-none'],
      ]),
      group('waardestrepen',"Waardestrepen",'N',[
        [131,'composition-tool:reset-beams'],
        [671,'composition-tool:beam'],
        [672,'composition-tool:unbeam'],
      ]),
      group('stemmen',"Stemmen",'N',[
        [446,'composition-tool:voice-1'],
        [447,'composition-tool:voice-2'],
        [448,'composition-tool:voice-3'],
        [449,'composition-tool:voice-4'],
      ]),
      group('tekst-en-vingerzetting',"Tekst en vingerzetting",'N',[
        [593,'composition-tool:note-text'],
        [643,'composition-tool:fingering'],
      ]),
      group('terug-naar-bron',"Terug naar bron",'N',[
        [160,'notes-expression-reset'],
      ]),
    ]),
  ]),
  area('chords','Akkoorden','chords',[
    task('kaarten-en-schema','Kaarten en schema','chords',[
      group('kaarten-openen',"Kaarten openen",'K',[
        [82,'progression:cards'],
        [285,'composition-tool:cards'],
      ]),
      group('schema-bewerken',"Schema bewerken",'A',[
        [386,'composer-open'],
        [387,'context:composer-existing'],
      ]),
      group('greepvoorstellen-hele-partij',"Greepvoorstellen hele partij",'K',[
        [292,'context:all-grips'],
      ]),
    ]),
    task('passage-voorstellen','Passage voorstellen','harmony-function',[
      group('voorstel-openen',"Voorstel openen",'K',[
        [132,'progression:walkdowns'],
        [149,'progression:choose'],
        [464,'progression:voice-leading'],
      ]),
    ]),
    task('onderzoek','Onderzoek','search',[
      group('starten',"Starten",'V',[
        [680,'harmony-group:all'],
        [682,'control:harmony-palette-search'],
      ],["panel:harmony-context"]),
      group('onderwerp-wisselen',"Onderwerp wisselen",'V',[
        [123,'control:harmony-topic'],
      ]),
      group('wat-selecteer-ik',"Wat selecteer ik",'V',[
        [72,'harmony-select:chords'],
        [453,'harmony-select:notes'],
      ]),
      group('bereik',"Bereik",'K',[
        [75,'control:harmony-chord-target'],
        [107,'control:harmony-scope-global'],
        [280,'control:harmony-scope-selection'],
      ]),
      group('beluisteren',"Beluisteren",'V',[
        [268,'context:harmony-listen'],
        [474,'context:harmony-original'],
        [531,'context:harmony-stop'],
      ]),
      group('uitleg',"Uitleg",'V',[
        [142,'control:harmony-explanation-level'],
        [608,'context:harmony-help'],
      ]),
      group('afronden',"Afronden",'K',[
        [85,'context:harmony-close'],
        [540,'context:harmony-apply'],
      ]),
    ]),
    task('akkoord-bouwen','Akkoord bouwen','harmony-construct',[
      group('opbouw',"Opbouw",'K',[
        [62,'context:akkoord-als-symbool-invoeren'],
        [65,'harmony-tool:construct'],
        [68,'context:akkoord-uit-grondtoon-en-kwaliteit-opbouwen'],
        [289,'context:graad-toevoegen-aan-de-akkoordformule'],
        [297,'harmony-tool:root'],
        [609,'context:toon-uit-akkoordformule-verwijderen'],
      ]),
      group('tonen-wijzigen',"Tonen wijzigen",'K',[
        [101,'harmony-tool:degrees'],
        [102,'context:akkoordtoon-een-halve-toon-hoger-zetten'],
        [103,'context:akkoordtoon-een-halve-toon-lager-zetten'],
        [104,'harmony-tool:alter'],
        [105,'harmony-tool:omit'],
      ]),
      group('naam-en-bas',"Naam en bas",'K',[
        [84,'harmony-tool:explain'],
        [100,'harmony-tool:arpeggios'],
        [116,'context:alleen-akkoordnotatie-of-ook-gespeelde-grepen-wijzigen'],
        [120,'context:alternatieve-akkoordnaam-kiezen'],
        [136,'harmony-tool:bass'],
        [345,'harmony-tool:identify'],
        [346,'harmony-tool:compare'],
      ]),
    ]),
    task('grepen-zoeken','Grepen zoeken','harmony-voicing',[
      group('vorm-en-positie',"Vorm en positie",'K',[
        [294,'control:harmony-family'],
        [299,'harmony-tool:position'],
        [301,'context:halspositie-en-gitaarbas-voor-greepvoorstellen-kiezen'],
        [412,'context:muzikale-bezetting-voor-greep-bepalen'],
        [658,'context:voorkeurshalsgebied-bekijken'],
        [669,'harmony-tool:family'],
      ]),
      group('ligging-en-bas',"Ligging en bas",'K',[
        [176,'harmony-tool:refinger'],
        [183,'harmony-tool:drop2'],
        [184,'harmony-tool:drop3'],
        [287,'harmony-tool:ensemble'],
        [295,'harmony-tool:style'],
        [359,'harmony-tool:voicings'],
        [465,'harmony-tool:inversions'],
      ]),
      group('keuze-en-voorkeur',"Keuze en voorkeur",'K',[
        [216,'context:een-greep-uit-de-resultaten-kiezen'],
        [246,'context:extra-greepvoorwaarden-kiezen'],
        [265,'context:gekozen-greep-naast-huidige-tonen-tonen'],
        [291,'context:greepvoorkeur-bewaren'],
        [391,'context:meer-of-minder-greepvoorstellen-tonen'],
        [638,'context:vergelijking-van-twee-grepen-in-of-uitklappen'],
      ]),
      group('eigen-greep',"Eigen greep",'K',[
        [231,'harmony-tool:manual'],
        [304,'context:handmatige-snaarkeuze-in-of-uitschakelen'],
        [571,'context:snaarpositie-voor-handmatige-greep-typen'],
      ]),
    ]),
    task('ladders-en-functies','Ladders en functies','harmony-scale',[
      group('ladders',"Ladders",'V',[
        [73,'harmony-tool:diatonic'],
        [141,'harmony-tool:modes'],
        [237,'harmony-tool:custom-scale'],
        [342,'harmony-tool:ear'],
        [353,'context:ladderparameters-kiezen'],
        [354,'harmony-tool:parallel'],
        [539,'context:referentieladder-a-kiezen'],
        [613,'harmony-tool:scales'],
      ]),
      group('functies',"Functies",'V',[
        [106,'harmony-tool:function'],
        [305,'context:harmonisch-centrum-en-akkoordopbouw-voor-analyse-kiezen'],
      ]),
      group('substituties',"Substituties",'K',[
        [26,'context:afgeleid-akkoord-of-substitutie-kiezen'],
        [93,'harmony-tool:substitute'],
        [163,'context:bronmelodie-vastzetten-bij-substituties'],
      ]),
      group('cadensen',"Cadensen",'V',[
        [406,'harmony-tool:cadences'],
        [552,'context:selectie-als-frase-einde-beoordelen'],
      ]),
    ]),
    task('verbinden-en-moduleren','Verbinden en moduleren','harmony-voicelead',[
      group('greepverbindingen',"Greepverbindingen",'K',[
        [214,'context:een-bas-of-akkoordverbinding-kiezen'],
        [454,'context:noten-snaren-en-fretten-van-de-verbinding-bekijken'],
        [479,'harmony-tool:voicelead'],
        [493,'context:originele-verbinding-kiezen'],
        [663,'context:voorwaarden-voor-een-bas-of-akkoordverbinding-kiezen'],
      ]),
      group('baslijnen-en-bewegende-stem',"Baslijnen en bewegende stem",'K',[
        [174,'harmony-tool:walkdown'],
        [179,'harmony-tool:target'],
        [215,'harmony-tool:line-cliche'],
        [585,'harmony-tool:walkup'],
        [601,'harmony-tool:turnaround'],
      ]),
      group('moduleren',"Moduleren",'V',[
        [272,'context:gemeenschappelijk-akkoord-beluisteren'],
        [273,'harmony-tool:modulation'],
        [425,'context:nieuwe-toonsoort-voor-modulatie-invoeren'],
      ]),
      group('transponeren',"Transponeren",'K',[
        [333,'context:interval-en-richting-van-passagetranspositie-kiezen'],
        [515,'harmony-tool:transpose'],
      ]),
    ]),
  ]),
  area('tempo','Afspelen','play',[
    task('afspelen','Afspelen','play',[
      group('transport',"Transport",'V',[
        [53,'practice-pause'],
        [54,'transport-play'],
        [55,'practice-stop'],
      ]),
      group('lus-en-herhalen',"Lus en herhalen",'V',[
        [313,'control:selectionLoops'],
        [459,'loop-lock'],
      ]),
      group('metronoom-en-aftellen',"Metronoom en aftellen",'V',[
        [57,'tempo-countin'],
        [399,'composition-tool:metronome'],
      ]),
      group('paneel-kiezen',"Paneel kiezen",'V',[
        [405,'mixer-toggle'],
        [458,'ribbon:practice'],
      ]),
    ]),
    task('oefenen','Oefenen','practice',[
      group('oefenwijze',"Oefenwijze",'V',[
        [461,'control:practice-mode'],
      ],["panel:practice"]),
      group('bereik',"Bereik",'V',[
        [632,'control:practice-range'],
        [655,'practice-suggestion'],
      ]),
      group('eigen-ritme',"Eigen ritme",'V',[
        [3,'beat:'],
        [235,'context:practice-rhythm'],
      ]),
      group('meeluisteren',"Meeluisteren",'V',[
        [326,'context:practice-listening'],
        [348,'control:practice-headphones'],
        [390,'control:practice-listen'],
        [402,'latency-guide'],
        [604,'control:latencyMs'],
      ]),
      group('hoorbaar-en-tempo',"Hoorbaar en tempo",'V',[
        [321,'control:practice-backing'],
        [596,'ribbon:tempo'],
      ]),
    ]),
    task('mixer','Mixer','instrument-library',[
      group('per-partij',"Per partij",'V',[
        [341,'mix-properties:'],
        [504,'mix-mute:'],
        [508,'control:mix-pan'],
        [513,'control:mix-volume'],
      ],["panel:mixer"]),
    ]),
    task('tempo-en-metronoom','Tempo en metronoom','tempo',[
      group('oefentempo',"Oefentempo",'V',[
        [319,'tempo-original'],
        [457,'tempo-percent:80'],
        [460,'composition-tool:tempo-percent'],
        [575,'control:tempo-percent'],
        [622,'control:practice-bpm'],
      ]),
      group('aftellen',"Aftellen",'V',[
        [13,'control:countInBars'],
        [14,'composition-tool:count-in'],
      ]),
      group('metronoom',"Metronoom",'V',[
        [343,'click-alignment-reset'],
        [344,'control:clickOffsetMs'],
        [400,'context:metronome-adjust'],
        [595,'control:metronome-meter'],
      ]),
      group('tempoverloop',"Tempoverloop",'S',[
        [18,'context:tempo-transition-step'],
        [140,'control:tempo-bpm'],
        [236,'tempo-remove:'],
        [271,'context:tempo-transition-linear'],
        [370,'control:tempo-point'],
        [472,'control:followTempo'],
        [597,'tempo-select:'],
        [598,'tempo-add'],
      ],["panel:tempo"]),
    ]),
  ]),
  area('layout','Blad','layout',[
    task('snelle-opmaak','Snelle opmaak','layout',[
      group('stijl-dichtheid-pagina-s',"Stijl, dichtheid, pagina’s",'S',[
        [153,'control:sheetStyle'],
        [171,'reading:compact'],
        [502,'control:fitPages'],
        [542,'reading:comfortable'],
      ],["panel:layout"]),
    ]),
    task('pagina-indeling','Pagina-indeling','layout',[
      group('pagina-indeling-editor',"Editor",'S',[
        [324,'context:layout-help-anchor'],
        [482,'sheet-dialog-close'],
        [501,'sheet-dialog:layout'],
        [626,'context:layout-help'],
      ]),
      group('voorbeeld',"Voorbeeld",'V',[
        [309,'layout-preview:page'],
        [497,'control:layout-page'],
        [499,'layout-preview:width'],
        [644,'layout-page:next'],
        [668,'layout-page:previous'],
      ]),
      group('heel-blad',"Heel blad",'S',[
        [12,'control:measuresPerLine'],
        [323,'context:layout-scope'],
        [389,'control:rowsPerPage'],
        [500,'control:margin'],
        [543,'control:systemGap'],
      ]),
      group('pagina',"Pagina",'S',[
        [15,'control:layout-page-count'],
        [581,'reset-page'],
      ]),
      group('muziekregel',"Muziekregel",'S',[
        [11,'control:layout-line-count'],
        [263,'remove-layout-break'],
        [364,'control:breakMeasure'],
        [410,'context:layout-row-pick'],
        [424,'layout-break'],
        [580,'reset-line'],
      ]),
    ]),
    task('afmetingen','Afmetingen','settings',[
      group('afmetingen-editor',"Editor",'S',[
        [50,'context:layout-component-open'],
        [51,'sheet-dialog:dimensions'],
        [325,'context:layout-dimension-toggle'],
        [372,'context:layout-component-pick'],
      ]),
      group('basis-en-notatie',"Basis en notatie",'S',[
        [30,'control:textSize'],
        [32,'control:tabNumberSize'],
        [35,'control:staffHeight'],
        [36,'control:tabHeight'],
        [37,'control:staffWidth'],
        [39,'control:measureNumberSize'],
        [41,'control:noteSize'],
        [46,'control:techniqueSize'],
      ]),
      group('akkoorden',"Akkoorden",'S',[
        [27,'control:chordSize'],
        [33,'control:gripSize'],
        [34,'control:legendGripSize'],
        [38,'control:legendTitleSize'],
      ]),
      group('structuur',"Structuur",'S',[
        [28,'control:variationSize'],
        [40,'control:annotationSize'],
        [44,'control:sectionLetterSize'],
        [45,'control:sectionSize'],
        [49,'control:formSize'],
      ]),
      group('titel-en-kop',"Titel en kop",'S',[
        [29,'control:creditSize'],
        [31,'control:sourceTextSize'],
        [42,'control:subtitleSize'],
        [43,'control:pageNumberSize'],
        [47,'control:titleSize'],
        [48,'control:headingSize'],
      ]),
      group('op-het-blad-tonen',"Op het blad tonen",'S',[
        [94,'control:showChords'],
        [451,'control:showNotes'],
        [588,'control:showTab'],
      ]),
    ]),
    task('stijl-en-titel','Stijl en titel','text',[
      group('stijl-en-titel-editor',"Editor",'S',[
        [154,'sheet-dialog:style'],
        [606,'context:layout-title-toggle'],
      ]),
      group('papier',"Papier",'S',[
        [503,'control:orientation'],
      ]),
      group('akkoorddiagrammen',"Akkoorddiagrammen",'S',[
        [69,'control:chordGripPlacement'],
        [70,'control:chordGripDisplay'],
        [645,'control:legendOrder'],
      ]),
      group('titel',"Titel",'S',[
        [468,'control:subtitle'],
        [607,'control:title'],
      ]),
      group('lettertypen',"Lettertypen",'S',[
        [356,'control:chordFont'],
        [357,'control:textFont'],
        [358,'control:titleFont'],
      ]),
    ]),
  ]),
  area('output','Uitvoer','output',[
    task('exporteren','Exporteren','output',[
      group('formaat',"Formaat",'P',[
        [21,'export-midi'],
        [22,'export-xml'],
        [23,'export-pdf'],
      ]),
      group('overzicht',"Overzicht",'V',[
        [629,'inspector:export'],
      ]),
    ]),
    task('bewaren','Opslaan','save',[
      group('project',"Project",'S',[
        [532,'save-project'],
        [533,'save-project-as'],
      ]),
      group('deel-van-het-project',"Deel van het project",'P',[
        [24,'part-export'],
      ]),
    ]),
    task('uitvoerbestanden','Uitvoerbestanden','history',[
      group('eerdere-bestanden',"Eerdere bestanden",'V',[
        [227,'context:export-history-toggle'],
        [627,'saved-open:'],
        [628,'saved-folder:'],
      ],["panel:export-history"]),
    ]),
  ]),
  area('view','Weergave','view',[
    task('werkblad','Werkblad','score-preview',[
      group('zoom-en-pagina',"Zoom en pagina",'V',[
        [498,'control:page-select'],
        [639,'control:zoom'],
      ]),
      group('lagen',"Lagen",'V',[
        [95,'layer:chords'],
        [456,'layer:notes'],
        [589,'layer:tab'],
      ]),
      group('partijen',"Partijen",'V',[
        [113,'ensemble-view'],
      ]),
      group('structuur',"Structuur",'V',[
        [496,'toggle-outline'],
        [546,'section:'],
      ]),
    ]),
    task('werkruimte','Werkruimte','window-restore',[
      group('taakruimte',"Taakruimte",'V',[
        [138,'ribbon-more'],
        [587,'toggle-inspector'],
        [679,'toggle-ribbon'],
      ]),
      group('losse-panelen',"Losse panelen",'V',[
        [109,'dock-all'],
        [110,'dock-show-all'],
        [137,'dock-open:'],
        [360,'context:dock-drop'],
        [361,'dock-place:'],
        [362,'dock-hide:'],
        [582,'dock-reset'],
      ],["panel:windows"]),
    ]),
  ]),
]);

export const NEUTRAL_AREAS=WORKSPACE_AREAS;
export const WORKSPACE_RIBBONS=Object.freeze(Object.fromEntries(WORKSPACE_AREAS.map(({id,label})=>[id,label])));
const byArea=new Map(WORKSPACE_AREAS.map(entry=>[entry.id,entry]));
export const workspaceTasks=id=>byArea.get(id)?.tasks??[];

export const NEUTRAL_GLOBAL_ACTIONS=Object.freeze({
  K277:'workspace-ribbon', K470:'undo', K485:'redo', K586:'workspace-task',
});

// These controls keep their native dialog or pane. They are not duplicated
// as toolbar buttons merely to give them a placement in the catalogue.
const context = (id,label,numbers) => Object.freeze({
  id,label,items:Object.freeze(numbers.map(number=>`K${String(number).padStart(3,'0')}`)),
});
export const NEUTRAL_CONTEXTS=Object.freeze([
  context('zoekvenster',"Zoekvenster",[122,150,151,318,486,530,681,683,684,685,686,687]),
  context('partij-en-bronkeuze',"Partij- en bronkeuze",[58,59,159,471,509,600]),
  context('voortgang-en-foutmelding',"Voortgang en foutmelding",[56,148,392,403,404]),
  context('recente-projecten',"Recente projecten",[534,537]),
  context('pdf-voorbeeld-voor-herkenning',"PDF-voorbeeld voor herkenning",[114,418,442,520,521,522,523,524,525,665,667]),
  context('eenvoudige-herkenningsvraag',"Eenvoudige herkenningsvraag",[317,443]),
  context('bronvergelijking',"Bronvergelijking",[164,166,173,417,478,519,591,664,666]),
  context('broninformatie',"Broninformatie",[316]),
  context('partijenbeheer',"Partijenbeheer",[61,505,506,507,511]),
  context('instrumentkeuze',"Instrumentkeuze",[327,328,329,330,512,659]),
  context('klankvenster',"Klankvenster",[168,243,244,245,332,339,340,483,484,662]),
  context('maattekens-en-maatdetails',"Maattekens en maatdetails",[16,97,99,119,152,157,162,185,186,241,242,315,374,383,480,481,548,550,568]),
  context('maatsoort',"Maatsoort",[143,594]),
  context('toonsoort',"Toonsoort",[296]),
  context('sleutel',"Sleutel",[365,455,527,557,559,560,561]),
  context('afspeelsprongen',"Afspeelsprongen",[251,314,551,602]),
  context('noot-of-rust-invoegen',"Noot of rust invoegen",[427,466,544]),
  context('eigen-antimetrische-figuur',"Eigen antimetrische figuur",[1]),
  context('tekstinvoer-voor-een-lege-partij',"Tekstinvoer voor een lege partij",[623,624]),
  context('invoercontrole',"Invoercontrole",[334,401,625]),
  context('muziekvoorbeeld',"Muziekvoorbeeld",[411,652]),
  context('akkoordkaarten-en-voorstellen-zelfstandig-venster',"Akkoordkaarten en voorstellen (zelfstandig venster)",[7,71,74,76,79,81,83,98,112,129,169,175,177,189,229,232,234,267,274,275,290,293,306,307,337,338,369,373,467,475,476,477,492,514,516,517,518,526,541,567,574,599,621,656,661]),
  context('greepvoorstellen-voor-de-hele-partij',"Greepvoorstellen voor de hele partij",[2,266,300,407,633,657]),
  context('eigen-greep',"Eigen greep",[139,228,233,254,320,355,529]),
  context('aanslagbewerking',"Aanslagbewerking",[4,5,6,9,60,115,126,127,133,134,135,258,259,260,347,421,469,488,545,579,603,676]),
  context('akkoordschema-editor',"Akkoordschema-editor",[8,77,78,80,86,87,88,90,92,96,108,172,188,264,363,366,367,371,375,376,378,384,385,439,605,651,653,654,670,673,674]),
  context('schema-vragen',"Schema-vragen",[89,91,118,377,637,675]),
  context('systeemdialogen',"Systeemdialogen",[52,144,145,146,181,487,489,490,583,635,636]),
  context('standaard-keuzevenster',"Standaard keuzevenster",[413,414]),
]);

const destinations=new Map();
for(const {id:area,tasks} of WORKSPACE_AREAS)for(const {id:task,groups} of tasks)for(const {id:group,items} of groups)
  for(const {number,action} of items)destinations.set(number,Object.freeze({area,task,group,action}));
for(const context of NEUTRAL_CONTEXTS)for(const number of context.items)destinations.set(number,Object.freeze({context:context.id}));
for(const [number,action] of Object.entries(NEUTRAL_GLOBAL_ACTIONS))destinations.set(number,Object.freeze({action}));
export const neutralDestination=number=>destinations.get(number)??null;
