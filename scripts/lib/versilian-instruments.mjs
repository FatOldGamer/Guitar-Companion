const from=(directory,family,category,items)=>items.map(([id,name,patch,program,excitation,options={}])=>
  ({id,name,patch:`${category[0].toUpperCase()}${category.slice(1)}s/${directory}${directory?'/':''}${patch}.sfz`,
    family,category,program,excitation,...options}));
const gliss = {sustain:true,onsetToleranceMs:26};
const struck=(playbackKey=60)=>({unpitched:true,oneShot:true,playbackKey});
const mallets={oneShot:true,techniques:['Enkele aanslag met mallet']};

export const versilianInstruments = [
  ...from('Composite Chordophones','Tokkelinstrumenten','chordophone',[
    ['concert-harp','Pedaalharp','Concert Harp',46,'De vingers tokkelen de snaren. Voetpedalen veranderen de toonhoogte per toonklasse. De aanslag trekt weg in de klankkast.',{defaultFor:46,tail:7,aliases:['concertharp','concert harp','pedal harp'],techniques:['Normale vingerpluk']}],
    ['lever-harp','Keltische haakharp','Folk Harp',46,'Kortere snaren met individuele haakjes. De vingers tokkelen de snaar met een eigen aanslag en uitklank.',{tail:7,aliases:[' folk harp','lever harp','keltische harp'],techniques:['Normale vingerpluk']}],
    ['strumstick','Strumstick','Strumstick',25,'Een lichte langhalsluit met drie snaren. De vinger trekt de snaar zijwaarts en geeft een korte heldere aanslag.',{tail:4}],
  ]),
  ...from('Zithers','Tokkelinstrumenten','chordophone',[
    ['dan-tranh','Đàn tranh','Dan Tranh - Normal',107,'Een Vietnamese citer met verplaatsbare bruggen. Een plectrum geeft een scherpe aanzet. De snaar resoneert daarna vrij.',{tail:5,aliases:['dan tranh','Vietnamese citer'],techniques:['Normaal getokkeld']}],
    ['psaltery-plucked','Psalterium · getokkeld','Psaltery, Bowed and Plucked - Pluck',15,'De getokkelde draad klinkt direct aan en sterft uit tegen het klankblad.',{tail:5}],
  ]),
  ...from('Zithers','Strijkinstrumenten','chordophone',[
    ['psaltery-bowed','Psalterium · gestreken','Psaltery, Bowed and Plucked - LongBow',110,'Een strijkstok houdt één draad aan de buitenkant van het psalterium in trilling. De aanzet bouwt geleidelijk op.',{...gliss,aliases:['bowed psaltery'],techniques:['Lange streek']}],
  ]),
  ...from('Zithers','Toetsinstrumenten','chordophone',[
    ['grand-piano-steinway-b','Vleugel · Steinway B','Grand Piano, Steinway B',0,'De toets beweegt een vilten hamer. Een sterkere aanslag brengt meer boventonen naar voren en de snaren blijven daarna resoneren.',{defaultFor:0,tail:9,aliases:['vleugelpiano','concertvleugel','Steinway']}],
    ['grand-piano-kawai','Vleugel · Kawai','Grand Piano, Kawai',0,'Een vleugel waarvan de vilten hamers de horizontale snaren aanslaan. Zachte en harde opnamen bewaren het verschil in klankkleur.',{tail:9,highestKey:108,aliases:['Kawai grand']}],
    ['upright-piano-knight','Staande piano · Knight','Upright Piano, Knight',1,'Verticaal snaarstel en klankbord. De vilten hamer geeft per aanslag een eigen verhouding tussen grondtoon en boventonen.',{tail:7,highestKey:108,tuningCorrections:{
      'Player_vl1_rr1_C7.wav':-60,'Player_vl2_rr1_C7.wav':-60,
    },aliases:['upright piano']}],
    ['upright-piano-yamaha','Staande piano · Yamaha','Upright Piano, Yamaha',1,'Vilten hamers slaan verticale snaren aan. De compacte kast geeft het instrument een andere resonantie dan een vleugel.',{tail:7,filter:/^(?!.*Upright1_Sus_C0_)/,aliases:['Yamaha upright']}],
    ['harpsichord-italian','Klavecimbel · Italiaans','Harpsichord, Italian',6,'Bij een toetsdruk tokkelt een plectrum de snaar. De klank krijgt een heldere aanslag met weinig dynamisch verschil door toetskracht.',{defaultFor:6,tail:5,aliases:['clavecimbel','harpsichord','klavecimbel']}],
    ['harpsichord-french','Klavecimbel · Frans','Harpsichord, French',6,'Een toets licht een springer op die de snaar tokkelt. De snaren geven de kenmerkende directe aanslag van dit Franse instrument.',{tail:5}],
    ['harpsichord-english','Klavecimbel · Engels','Harpsichord, English - Normal',6,'De toets laat een plectrum een snaar raken. Het normale register gebruikt de opgenomen Engelse bouw en resonantie.',{tail:5}],
    ['harpsichord-flemish','Klavecimbel · Vlaams 8-voetsregister','Harpsichord, Flemish - 8\'',6,'Een toets tokkelt de snaar via de springer. Het 8-voetsregister klinkt op de gewone toonhoogte.',{tail:5}],
  ]),
  ...from('Edge-blown Aerophones','Toetsinstrumenten','aerophone',[
    ['pipe-organ','Pijporgel · hoofdwerk','Pipe Organ - Loud',19,'Wind stroomt door de orgelpijp zodra de toets een klep opent. De samenstelling van de registers bepaalt de klanksterkte en boventonen.',{...gliss,defaultFor:19,aliases:['kerkorgel','pipe organ'],techniques:['Hoofdwerk']}],
    ['chamber-organ','Kamerorgel · renaissance 8-voetsregister','Renaissance Organ - 8\'',19,'De toets opent de luchttoevoer naar een pijp. Het kleine orgel en het 8-voetsregister geven een minder massieve klank.',{...gliss,aliases:['renaissanceorgel','chamber organ'],techniques:['8-voetsregister']}],
  ]),
  ...from('Edge-blown Aerophones','Houtblazers','aerophone',[
    ['recorder-soprano','Sopraanblokfluit in C','Baroque Soprano Recorder - Sustain',74,'Een windkanaal stuurt de adem tegen een labium. De vingerzetting verandert de effectieve lengte van de luchtkolom.',{...gliss,defaultFor:74,aliases:['blokfluit','soprano recorder']}],
    ['recorder-alto','Altblokfluit in F','Baroque Alto Recorder - Sustain',74,'Adem raakt het labium via het windkanaal. De langere luchtkolom geeft de altblokfluit zijn lagere, ronde klank.',{...gliss,aliases:['alto recorder']}],
    ['recorder-tenor','Tenorblokfluit in C','Baroque Tenor Recorder - Sustain',74,'Het labium zet een langere luchtkolom in trilling. De openingen regelen de noten in het tenorregister.',{...gliss,aliases:['tenor recorder']}],
    ['recorder-bass','Basblokfluit in F','Baroque Bass Recorder - Sustain',74,'Een lange pijp met grote openingen geeft lage boventonen met de zachte ademaanzet van een blokfluit.',{...gliss,aliases:['bass recorder']}],
    ['ocarina-alto','Ocarina · standaardformaat','Ocarina, Typical - Sus',79,'Lucht blaast langs een rand en resoneert vooral in een gesloten kamer. De open toongaten veranderen die resonantie.',{...gliss,defaultFor:79}],
    ['ocarina-small','Ocarina · klein','Ocarina, Small - Sustain',79,'Een kleine gesloten kamer resoneert op hogere tonen wanneer lucht langs de blaasrand stroomt.',gliss],
  ]),
  ...from('Free Aerophones','Vrije-rietblazers','aerophone',[
    ['harmonica-chromatic','Mondharmonica · chromatisch','Harmonica-Hohner-Super64 - Normal',22,'In- en uitademen brengt vrije metalen rieten in trilling. Een schuif selecteert het tweede stel rieten voor halve tonen.',{...gliss,defaultFor:22,aliases:['chromatische mondharmonica','Hohner Super 64']}],
    ['harmonica-diatonic-c','Mondharmonica · diatonisch in C','Harmonica-Hohner-Special20-C - Normal',22,'Blazen en zuigen activeren afzonderlijke vrije rieten in Richterstemming in C. De normale aanzet is opgenomen.',{...gliss,aliases:['bluesharp C','Hohner Special 20 C']}],
    ['harmonica-diatonic-f','Mondharmonica · diatonisch in F','Harmonica-Hohner-Special20-F - Normal',22,'Vrije metalen rieten klinken door in- of uitademen. De Richterstemming in F gebruikt een eigen instrument en opnamen.',{...gliss,aliases:['bluesharp F','Hohner Special 20 F']}],
  ]),
  ...from('Lip Aerophones','Blaasinstrumenten','aerophone',[
    ['didgeridoo','Didgeridoo','Didgeridoo',109,'De lippen laten de luchtkolom in een open pijp trillen. Een aangehouden grondtoon draagt de boventonen die tong en mond kleuren.',{...struck(68),tail:8,filter:/^(?!.*Phrase)/,techniques:['Aangehouden grondtoon · MIDI 68–70','Korte grondtoon · MIDI 67','Klap op de pijp · MIDI 71']}],
  ]),
  ...from('Reed Aerophones','Houtblazers','aerophone',[
    ['tenor-sax-bb','Tenorsaxofoon in Bes','Tenor Saxophone - Non-Vibrato',66,'Een enkel riet trilt tegen het mondstuk. Een langere conische buis geeft de tenorsax zijn lagere, volle toon.',{...gliss,defaultFor:66,aliases:['tenorsax','tenor saxophone'],techniques:['Aangehouden toon zonder vibrato']}],
    ['saxello-bb','Saxello in Bes','Saxello - Non-Vibrato',64,'Enkel riet en een grotendeels rechte sopraansaxboring met gebogen hals en schuin geplaatste beker.',{...gliss,aliases:['saxello'],techniques:['Aangehouden toon zonder vibrato']}],
  ]),
  ...from('TX81Z','Elektrofonen','electrophone',[
    ['fm-electric-piano','FM-elektrische piano · Yamaha TX81Z','../TX81Z - FM Piano',5,'Digitale fase- en frequentiemodulatie vormt de toon. De opgenomen aanslagsterkten veranderen het heldere aanslagcomponent en de uitklank.',{defaultFor:5,tail:6,soundingShift:-12,aliases:['FM piano','vieroperator-FM']}],
    ['fm-clavisynth','FM-klavecimbelsynth · Yamaha TX81Z','../TX81Z - Clavisynth',7,'FM-operatoren geven een kort, helder tokkelachtig spectrum. Het originele apparaat is bij verschillende toetskrachten opgenomen.',{tail:6,soundingShift:12,aliases:['Clavisynth']}],
    ['fm-piano-1','FM-piano 1 · Yamaha TX81Z','../TX81Z - Piano 1',5,'De preset Piano 1 van de digitale TX81Z gebruikt vier FM-operatoren. De verschillende aanslagsterkten komen uit diezelfde preset.',{tail:6,replaceSamples:{'Piano 1_C0_vl1.wav':'Piano 1_C0_vl2.wav'}}],
  ]),
  ...from('Struck Idiophones','Gestemd slagwerk','idiophone',[
    ['xylophone','Xylofoon','Xylophone - Medium Mallets',13,'Mallets slaan houten staven aan. De stijve staven geven een directe, korte toon met een duidelijk aanslaggeluid.',{...mallets,defaultFor:13,soundingShift:12,aliases:['xylophone'],techniques:['Middelharde mallets']}],
    ['marimba','Marimba','Marimba',12,'Houten staven en buisresonatoren geven een diepe toon. De klank sterft uit nadat de mallet de toonstaaf heeft geraakt.',{...mallets,defaultFor:12}],
    ['vibraphone','Vibrafoon','Vibraphone - Soft Mallets',11,'Zachte mallets slaan aluminium staven aan. De open resonatoren dragen de lange metaaltoon.',{...mallets,defaultFor:11,tail:7,aliases:['vibraphone'],techniques:['Zachte mallets']}],
    ['vibraphone-bowed','Vibrafoon · gestreken','Vibraphone - Bowed',11,'Een strijkstok raakt de rand van de aluminium staaf. Wrijving laat de toon geleidelijk aanzwellen.',{...gliss,techniques:['Gestreken staaf']}],
    ['glockenspiel','Klokkenspel','Glockenspiel',9,'Harde mallets slaan kleine metalen staven aan. De heldere boventonen en de metalen uitklank blijven hoorbaar.',{...mallets,defaultFor:9,soundingShift:12,tail:7,aliases:['glockenspiel']}],
    ['tubular-bells','Buisklokken','Tubular Bells 2',14,'Een hamer raakt de bovenkant van een hangende metalen buis. De buis blijft na de slag resoneren.',{...mallets,defaultFor:14,tail:9,aliases:['tubular bells','orkestklokken']}],
    ['hand-chimes','Handchimes','Hand Chimes',14,'Een klepel raakt de buis en geeft een langdurig uitklinkende, vrijwel zuivere toon.',{oneShot:true,tail:7,aliases:['hand chimes']}],
    ['balafon','Balafoon','Balafon - Traditional Mallet',12,'Houten staven klinken door slagen met traditionele mallets. Kalebassen vormen resonatoren en kleuren de klank.',{...mallets,aliases:['balafon'],techniques:['Traditionele mallets']}],
  ]),
  ...from('Plucked Idiophones','Tokkelidiofonen','idiophone',[
    ['kalimba-ke','Kalimba · Kenia','Kalimba, Kenya',108,'De duimen plukken metalen tongen boven een klankbord. De lengte van iedere tong bepaalt de toonhoogte.',{oneShot:true,defaultFor:108,aliases:['duimpiano','kalimba Kenia']}],
    ['kalimba-tz','Kalimba · Tanzania','Kalimba, Tanzania',108,'Aangeslagen metalen tongen dragen hun eigen stemmingen en resonantie van dit Tanzaniaanse exemplaar.',{oneShot:true,aliases:['kalimba Tanzania']}],
    ['mbira-dzavadzimu','Mbira dzavadzimu · Nyamaropa in B','Mbira dzaVadzimu Nyamaropa, Zimbabwe, Low B',108,'De duimen plukken metalen tongen in meerdere rijen. Hun lengte, stemming en resonantie geven de mbira zijn eigen klank.',{oneShot:true,aliases:['Zimbabwe','mbira dzavadzimu']}],
    ['mbira-mavembe','Mbira mavembe · Gandanga in G','Mbira Mavembe (Gandanga), Zimbabwe, Low G',108,'De tongen worden met duim of vinger getokkeld. Gandanga gebruikt een andere stemming dan Nyamaropa.',{oneShot:true,rootCorrections:{'Mbira5_Normal_MainSpirit_A#1_k12_vl2_rr1.wav':46},aliases:['Zimbabwe','Gandanga']}],
    ['nyunga-nyunga','Nyunga Nyunga · Mozambique in F','Nyunga Nyunga, Mozambique, Low F',108,'De metalen tongen van het instrument staan in twee rijen en worden met de duimen in trilling gebracht.',{oneShot:true,aliases:['nyunga nyunga','mbira']}],
  ]),
  ...from('Struck Idiophones','Hand- en orkestslagwerk','idiophone',[
    ['triangle','Triangel','Triangles',112,'Een slagpen raakt gebogen staal. De open toon blijft resoneren en de hand kan die trilling dempen.',{...struck(81),filter:/^Triangles[/\\]Triangle1_/i,mapKey:{60:81,61:83,62:80,63:82,64:84},techniques:['Gedempt · MIDI 80','Open · MIDI 81','Roffel · MIDI 82']}],
    ['agogo','Agogô · dubbele bel','Agogo Bells',113,'Een stok raakt twee ijzeren bellen, hoog en laag. Het metaal behoudt per bel zijn eigen klank.',{...struck(),defaultFor:113,techniques:['Korte bellaanslag']}],
    ['claves','Claves · houten stokken','Claves',115,'Twee harde houten stokken raken elkaar. De holle hand versterkt de korte resonante klik.',{...struck(),filter:/^Claves[/\\]Claves1_/,mapKey:{60:75},playbackKey:75}],
    ['cabasa','Cabasa','Cabasa',69,'Kralen schuren over een geribbelde cilinder of worden in één korte beweging aangeslagen.',struck()],
    ['guiro','Güiro','Guiro',115,'Een stok schraapt langs groeven in de klankhuls. De snelheid verandert het patroon van het schrapende geluid.',{...struck(),aliases:['guiro']}],
    ['woodblock','Woodblock','Woodblock',115,'Een stok raakt een hol houten blok. De uitsparing bepaalt de korte, droge resonantie.',{...struck(),defaultFor:115}],
    ['cajon','Cajón','Cajon',116,'De handen slaan het houten voorblad. Een slag in het midden laat een lagere trilling horen dan een slag bij de rand.',{...struck(),aliases:['cajon']}],
    ['gong','Gong','Gong 1',14,'Een mallet raakt een hangende metalen schijf. De metaaltrilling heeft een lange, zich ontwikkelende uitklank.',{...struck(),filter:/^Gong 1[/\\]gong_(?:p|mf|f|fff)\.wav$/,tail:10}],
    ['tambourine','Tamboerijn','Tambourine 1',112,'Bij een slag of schudbeweging botsen de schellen tegen elkaar. De aanslagvorm bepaalt de duur en het ritme.',{...struck(),aliases:['tambourine']}],
    ['clash-cymbals','Paar bekkens · handbekkens','Clash Cymbals 1',14,'Twee bekkens slaan tegen elkaar. Elke dynamische laag heeft een eigen mate van ruis en metaalresonantie.',{...struck(),tail:8,aliases:['orkestbekkens','crash cymbals']}],
    ['suspended-cymbal','Hangend bekken','Suspended Cymbal 1',14,'Een slag op één hangend bekken zet het metaal in trilling. De opgenomen aanslagen en roffels hebben een lange uitklank.',{...struck(64),tail:8}],
    ['hi-hat','Hi-hat','Hi-Hat Cymbal',119,'De voet opent of sluit de twee bekkens. Een stokaanzet klinkt kort gesloten en langer wanneer de bekkens openstaan.',struck()],
    ['shaker-small','Shaker · klein','Shaker, Small',69,'Korrels raken de schaal bij iedere schudbeweging. De richting en aanslagduur geven verschillende ruispatronen.',struck()],
    ['cowbell','Koebel','Cowbells',113,'Een stok raakt het metaal van de koebel. Open en gedempte aanslagen laten verschillende boventonen doorklinken.',{...struck(),filter:/^Cowbells[/\\]Cowbell1_/}],
  ]),
  ...from('Struck Membranophones','Velslagwerk','membranophone',[
    ['timpani','Pauken','Timpani 2 - Scale',47,'Een vilten mallet slaat een vel boven een ketel aan. De velspanning bepaalt de noot, met een afgeronde aanzet en lange resonantie.',{...mallets,defaultFor:47,tail:7,tuningCorrections:{
      'Timpani1B_hit_v2_rr1_main.wav':-70,'Timpani1B_hit_v5_rr1_main.wav':-100,
      'Timpani3B_hit_v2_rr1_main.wav':108,'Timpani3B_hit_v5_rr1_main.wav':81,
    },aliases:['timpani','keteltrom']}],
    ['bass-drum-orchestral','Grote trom · orkest','Bass Drum 1',116,'Een zachte grote stok raakt een breed vel. De kast en het tweede vel geven een diepe klank met een lange laagfrequente staart.',{...struck(36),mapKey:{60:36},tail:7,aliases:['orkestbasdrum','concert bass drum']}],
    ['snare-drum','Snaredrum','Snare Drum, Modern 1',116,'Slagstokken raken het slagvel. Snaren tegen het resonantievel geven het kenmerkende ratelende geluid.',{...struck(38),mapKey:{61:38},aliases:['kleine trom','snare'],techniques:['Met snaren · MIDI 38','Zonder snaren · MIDI 60','Roffel · MIDI 62/63']}],
    ['rope-tension-snare','Touwgespannen snaredrum','Snare Drum, Rope Tension',116,'Touwen spannen de vellen van de trom. Slagstok en aangespannen snaarmat geven de kenmerkende marsklank.',struck()],
    ['bongos','Bongo’s','Bongos',116,'Vingers slaan een hoog en een laag vel met open en gedempte accenten. Beide trommen hebben eigen opnamen.',{...struck(60),mapKey:{61:63,63:61},aliases:['bongos'],techniques:['Open hoog · MIDI 60','Open laag · MIDI 61','Gedempte slagen en roffels']}],
    ['conga','Conga','Conga',116,'De hand raakt vel, rand of centrum. De normale en gedempte slagen geven verschillende transiënten en resonanties.',{...struck(63),filter:/^Conga[/\\]Conga_/,mapKey:{60:62,61:63},aliases:['tumbadora'],techniques:['Open · MIDI 63','Gedempt · MIDI 62']}],
    ['darbuka','Darbuka','Darbuka',116,'De vingers slaan het vel van een bekertrom. Een slag in het midden geeft de lage toon, bij de rand klinkt een heldere tik.',{...struck(),aliases:['doumbek','darbouka']}],
    ['frame-drum','Lijsttrom','Frame Drum',116,'Vingertop en hand raken het vel van een ondiep raam. De aanslagplaats verandert lage resonantie en boventonen.',{...struck(),aliases:['frame drum']}],
    ['tom-high','Tom · hoog','Tom 1',117,'De stok of zachte mallet slaat het vel van de hoge tom aan. De ketel versterkt de korte resonantie.',{...struck(),filter:/\/Stick\//}],
    ['tom-low','Tom · laag','Tom 2',117,'De grotere lage tom heeft een dieper resonantiegebied. De stokaanslag geeft de snelle transiënt.',{...struck(),filter:/\/Stick\//}],
    ['quinto','Quinto','Conga',116,'De kleinere, hoog gestemde congavariant reageert scherp op vingerslagen. Iedere slag gebruikt de opname van de quinto.',{...struck(63),filter:/^Conga[/\\]Quinto_/,mapKey:{62:62,63:63},techniques:['Open · MIDI 63','Gedempt · MIDI 62']}],
    ['tumba','Tumba','Conga',116,'De grotere, laag gestemde congavariant krijgt zijn donkere toon door het brede gespannen vel en de diepe klankkast.',{...struck(64),filter:/^Conga[/\\]Tumba_/,mapKey:{64:62,65:64},techniques:['Open · MIDI 64','Gedempt · MIDI 62']}],
  ]),
  ...from('Struck Idiophones','Hand- en orkestslagwerk','idiophone',[
    ['hand-claps','Handgeklap','Claps',116,'Handpalmen raken elkaar met een korte, brede transiënt. De opgenomen aanslagen bevatten verschillende sterktes.',{...struck(39),mapKey:{60:39,61:40},aliases:['handclap','claps','hand claps']}],
    ['finger-cymbals','Vingerbekkens','Finger Cymbals',112,'Twee kleine metalen bekkens raken elkaar. De toon klinkt lang uit wanneer de vingers de randen vrijlaten.',{...struck(),tail:6,aliases:['finger cymbals','zills','zils']}],
    ['slapstick','Zweepplank','Slapstick',115,'Twee houten latten slaan tegen elkaar en geven een korte zweepslag.',{...struck(),aliases:['slapstick','whip','Frusta']}],
    ['sleigh-bells','Sleebellen','Sleigh Bells',112,'Bij iedere schudbeweging bewegen de metalen kogeltjes langs de schellen. De inzet bestaat uit een reeks korte belslagen.',{...struck(),aliases:['sleigh bells','jingle bells','schellenkrans']}],
    ['vibraslap','Vibraslap','Vibraslap',58,'Een tik op de houten kogel zet een veer en metalen pennen in beweging. De klankkast versterkt de ratelende uitklank.',{...struck(58),mapKey:{60:58},aliases:['vibra-slap']}],
    ['bell-tree','Bellenboom','Bell Tree - Stroke',112,'Een stok strijkt langs een reeks metalen bellen. De korte aanslagen overlappen terwijl de bellen uitklinken.',{...struck(),tail:6,aliases:['bell tree','bell-tree sweep']}],
    ['anvil','Aambeeld','Anvil',112,'Een hamer slaat op een metalen aambeeld. De klank begint scherp en heeft een metaalachtige resonantie.',{...struck(),aliases:['anvil','incudine']}],
    ['ratchet','Ratel','Ratchet',115,'Een veer raakt na elkaar de tanden van een draaiend wiel. De snelheid van de beweging bepaalt het ritme van de klikken.',{...struck(),aliases:['ratchet','rattle','raganella']}],
    ['flexatone','Flexatone','Flexatone',112,'Twee balletjes slaan tegen een buigzame metalen plaat. Duimdruk versnelt of vertraagt de toonhoogtebeweging in de opname.',{...struck(),aliases:['flexaton','flexitone']}],
    ['slit-drum','Spleettrommel','Slit Drum',116,'Een stok slaat op de lippen van een uitgeholde houten kast. De lengte van de lip bepaalt de toon van de aanslag.',{...struck(),aliases:['slit drum','log drum','spleettrom']}],
    ['shaker-large','Shaker · groot','Shaker, Large',69,'De korrels bewegen over een grotere schaal. De beweging van de hand bepaalt de aanzet en de uitklank.',{...struck(),aliases:['large shaker']}],
  ]),
  ...from('Other Membranophones','Velslagwerk','membranophone',[
    ['ocean-drum','Oceaantrommel','Ocean Drum',116,'Bij kantelen rollen korrels over het trommelvel en zwelt de golvende ruis aan.',{...struck(),tail:9,aliases:['ocean drum','wave drum','zeetrommel']}],
  ]),
  ...from('Friction Idiophones','Gestemd slagwerk','idiophone',[
    ['wine-glasses','Glasharp · wijnglazen','Wine Glasses - Fast',92,'Een vochtige vinger wrijft over de rand van een glas. De hoeveelheid water bepaalt de resonante toonhoogte.',{...gliss,tail:6,aliases:['glass harp','musical glasses','wine glasses','glazenharp']}],
  ]),
].map((item, patchProgram)=>({...item,patch:item.patch.replace('TX81Z/../',''),patchProgram}));
