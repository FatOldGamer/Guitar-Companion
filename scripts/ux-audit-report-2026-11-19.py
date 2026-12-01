"""Render the evidence-based, offline UX report. Does not change product code."""
from pathlib import Path
import json, hashlib, html, re, sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'ux-audit-2026-11-19'
screens = json.loads((OUT / 'screenshots.json').read_text(encoding='utf-8'))
baseline = json.loads((OUT / 'baseline.json').read_text(encoding='utf-8-sig'))

def section(n):
    if n <= 8: return 'Muziek en import'
    if n <= 12: return 'Partij en bewerken'
    if n <= 16: return 'Walkdowns'
    if n <= 19: return 'Oefenen'
    if n <= 27: return 'Blad en maatbewerking'
    if n <= 30: return 'Pagina-indeling'
    if n <= 37: return 'Weergave en afmetingen'
    if n <= 40: return 'Bladstijl en grepen'
    if n <= 43: return 'Informatie en passage'
    if n <= 50: return 'Beginnersroute en gitaarvoorkeuren'
    return 'Export en bewaren'

manifest=[]
for row in screens:
    n=int(row['id'][:2]); path=Path(row['file'])
    title=row['title']
    if n==52: title='PDF-export · terug bij het bewerkbare blad na opslag'
    manifest.append({
        'id':row['id'],'number':n,'title':title,'section':section(n),
        'file':'screenshots/'+path.name,'width':row['width'],'height':row['height'],
        'captured':row['captured'],'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
        'kind':'actual-application-screenshot',
    })

findings = [
 {'id':'UX-01','priority':'P1','title':'Kies eerst muziek, daarna de echte partij',
  'observation':'Na het kiezen van Greensleeves verscheen Kies je partij met drie cryptische WIMA-PDF-bestandsnamen. De instrumenten waren daar nog niet bekend. Het ingebouwde voorbeeld vroeg ook om een keuze terwijl er precies één akkoordpartij was.',
  'interpretation':'De gebruiker moet de betekenis van bronbestand en muzikale partij uit elkaar halen. Bestandsnamen helpen weinig bij het kiezen van gitaar 1, gitaar 2 of melodie.',
  'recommendation':'Groepeer zoekresultaten per stuk. Verzamel beschikbare partijen uit de gevonden bronnen, toon hun muzikale naam met korte preview en herkomst. Laad één zekere partij direct en houd Wijzig partij beschikbaar. Laat bij ongelezen PDF’s eerst eerlijk zien dat partijen nog worden herkend.',
  'acceptance':'Zoek een stuk met twee bronnen en drie gitaartracks. Er staat één stuk in de resultaten; de partijkeuze toont drie benoemde partijen. Een bestand zonder herkende partijen heet geen gevonden gitaarpartij. Een mislukte bron vervangt de actieve partij niet.',
  'evidence':[5,6,7,10,45]},
 {'id':'UX-02','priority':'P1','title':'Maak de geselecteerde muziek de enige bron voor het bereik',
  'observation':'Akkoordselectie, walkdownbereik, passagebereik en maateditor gebruiken afzonderlijke selecties en begin-/eindvelden. Na het wisselen tussen Bladeditor en Bewerken bleven een akkoordselectie en een walkdownbereik aanwezig naast een andere geselecteerde maat.',
  'interpretation':'Dezelfde kleur en hetzelfde blad kunnen meerdere betekenissen dragen. Er ontstaat twijfel over waar een volgende wijziging terechtkomt.',
  'recommendation':'Gebruik één zichtbare actieve selectie met type en bereik, bijvoorbeeld 2 akkoorden · maten 2–3. Koppel alle bewerkingen, walkdowns en oefenloops daaraan. Maak vastgezette oefenlussen herkenbaar en expliciet los van een latere editselectie.',
  'acceptance':'Selecteer 66–69 en wissel tussen spelen, bewerken, walkdowns en printen. De selectie en scrollpositie blijven behouden; iedere opdracht noemt vooraf het juiste bereik. Wis selectie wist alleen de selectie, nooit muziek.',
  'evidence':[11,14,21,42,43,49]},
 {'id':'UX-03','priority':'P1','title':'Laat lokale voorkeuren begrijpelijk erven en zichtbaar opgeslagen blijven',
  'observation':'In het voorbeeld werd algemeen Powerchords toegepast. Daarna werden G7 en Cm7 met een selectievak gekozen. Lokaal stond Greepvorm op Automatisch. Alleen Omkeringen aanvinken en toepassen veranderde de TAB met extra tonen; de checkbox stond na verwerking weer uit. Bij Baby Brown onder Bronpartij was na dezelfde soort actie geen duidelijke wijziging zichtbaar.',
  'interpretation':'Automatisch is hier niet vanzelfsprekend hetzelfde als Volgt algemene voorkeur. Het formulier toont na verwerken onvoldoende welke lokale voorkeur nu geldt. Dit bewijst een onduidelijke terugkoppeling; het is geen volledige beoordeling van de muzikale omkeringsberekening.',
  'recommendation':'Voeg een expliciete toestand Volgt algemene voorkeur toe. Toon de effectieve greepvorm, halszone en omkering op de geselecteerde akkoorden. Bewaar de zichtbare waarde na verwerken en markeer gemengde selecties. Vergelijk oorspronkelijke en voorgestelde grepen met een klein halsdiagram en hoorbaar voorbeeld.',
  'acceptance':'Algemeen Powerchords, twee akkoorden selecteren, omkering aan: de lokale greepfamilie blijft powerchord tenzij expliciet veranderd. Herselecteren toont de opgeslagen omkering. De feedback noemt welke akkoorden en grepen veranderden, of waarom geen passende variant bestaat.',
  'evidence':[12,47,48,49,50]},
 {'id':'UX-04','priority':'P1','title':'Maak wijzigen, bevestigen en ongedaan maken consequent',
  'observation':'Pagina-indeling verwerkte de waarde 5 op Enter onmiddellijk. Weergave schakelde TAB direct uit. Bladstijl en grepen veranderden direct bij kiezen. De maateditor liet Proeftekst na Tab nog niet in de muziek zien en activeerde Undo pas na Markeringen bijwerken. Ook akkoordwijziging heeft een aparte bevestiging.',
  'interpretation':'De gebruiker moet per venster onthouden of een invoer al werkt. Sluiten, Gereed, Toepassen en Bijwerken communiceren verschillende modellen.',
  'recommendation':'Kies één patroon: geldige wijzigingen verschijnen direct op selectie, Tab en Enter; Gereed sluit het venster. Houd Undo zichtbaar met een specifieke omschrijving. Bij een onvolledig tekstconcept blijft een zichtbare conceptstatus staan; sluit het niet stilzwijgend weg.',
  'acceptance':'Wijzig tekst, akkoord, noot, marge en maten per regel met Tab en Enter. Elke geldige invoer heeft dezelfde commitregel, zichtbaar resultaat en één herstelstap. Ongeldige invoer blijft bij het veld met uitleg en verandert de muziek niet.',
  'evidence':[23,24,25,26,27,29,32,39,40]},
 {'id':'UX-05','priority':'P1','title':'Houd de muziekwerkruimte stabiel tijdens het wisselen van taak',
  'observation':'Bewerken, Oefenen en Bladeditor hebben vergelijkbare grote titels en previews, maar verschillende rechterpanelen. Details verschijnen soms in een groot nieuw venster. Meerdere geopende secties schuiven de relevante actie onder de rand; hoofdvenster, paneel en preview hebben eigen scrollgebieden.',
  'interpretation':'De interface vraagt navigatie tussen schermen terwijl de gebruiker aan dezelfde passage blijft werken. De grote kop en dubbele titel verkleinen de leesbare muziekruimte.',
  'recommendation':'Maak één vaste muziekwerkruimte met een compacte titelstrook, groot muziekvlak, contextpaneel en blijvende afspeelbalk. Wissel het gereedschap rond dezelfde muziek. Gebruik brede taakvensters alleen wanneer een paginavoorbeeld of bronvergelijking dat nodig heeft.',
  'acceptance':'Op 1366×768 blijven selectie, afspelen/stop, Undo en de primaire taakactie zonder buitenste scroll zichtbaar. Het openen van een inspector verplaatst de gekozen maat niet uit beeld. Tabvolgorde volgt de zichtbare taak.',
  'evidence':[9,17,20,22,31,38,42]},
 {'id':'UX-06','priority':'P1','title':'Maak tempo, ritme en meeluisteren visueel',
  'observation':'Oefenen toont invoer met de voorbeelden 2:72, 4:104 voor tempowisselingen en 1 2 2.5 4 voor aanslagen. Een correctie in milliseconden staat tussen de eerste opties. Start/Stop en de actuele maat, tel en ronde gaven tijdens afspelen wel concrete terugkoppeling.',
  'interpretation':'Tekstnotatie is snel voor wie haar kent, maar een beginner moet eerst een syntax leren. Een latencygetal geeft zonder begeleide proef weinig houvast.',
  'recommendation':'Gebruik een maatgebonden tempolijn en telraster dat kan worden aangeklikt. Houd de compacte tekstinvoer optioneel voor ervaren gebruikers. Start meeluisteren met een korte invoer- en timingcontrole; maak onzekerheid en het verschil tussen toonhoogte en timing expliciet.',
  'acceptance':'Stel zonder syntax een tempowissel op maat 4 en een loop op maat 67 in. Beide zijn in het blad zichtbaar en hoorbaar. Geen microfoonactiviteit vóór expliciete inschakeling. Slechte opname geeft Onzeker en geen stellige foutdiagnose.',
  'evidence':[17,18,19]},
 {'id':'UX-07','priority':'P1','title':'Verbind speelkeuzes met hun hoorbare en zichtbare gevolg',
  'observation':'Het voorbeeld begint met Bb7, G7, Cm7 en F7 in TAB. Er staan geen getekende vingers of toelichtingen bij de globale greepvormen. Een wijziging krijgt meestal de algemene melding Bewerking bijgewerkt.',
  'interpretation':'Een beginnende gitarist kan niet direct afleiden hoe hij de getoonde greep pakt. Een ervaren speler wil juist zien welke toon is weggelaten, welke basnoot gekozen is en hoeveel beweging is vermeden.',
  'recommendation':'Toon op aanvraag een aanklikbaar halsdiagram met vingerzetting, basnoot en relevante intervallen. Bied eenvoudige presets met een miniatuurvoorbeeld; toon muziektheorie en exacte voicinginformatie in dezelfde inspector na uitklappen. Maak vereenvoudiging van een 7-akkoord naar een powerchord expliciet.',
  'acceptance':'Een beginner kan vanuit de eerste greep een zichtbaar halsdiagram en beluisterbaar voorbeeld openen. Een jazzgitarist kan bij dezelfde greep basnoot, shell-tonen en stemvoering zien. Vereenvoudigde gespeelde inhoud wordt onderscheiden van het originele akkoordsymbool.',
  'evidence':[47,48,49,50]},
 {'id':'UX-08','priority':'P1','title':'Bied walkdowns als vergelijking binnen de gekozen passage',
  'observation':'De selectie 1–4 werd zichtbaar gemarkeerd en de omgeving gedimd. Er werd één bestaande notenloop in maat 4 gevonden. De preview toonde noten en TAB, Beluister en Overslaan. Die preview stond in een apart venster, zonder gelijktijdig origineel ernaast.',
  'interpretation':'De focus op een vooraf gekozen passage is bruikbaar. Het muzikale verschil en de betekenis van In de bronnoten kunnen duidelijker, vooral wanneer later ook nieuwe arrangementen worden voorgesteld.',
  'recommendation':'Laat Origineel de eerste variant zijn en leg andere varianten op dezelfde passage. Markeer verschilnoten, start- en eindgreep en halsbeweging. Onderscheid Bestaande loop en Voorstel; geen van beide wordt zonder bewuste keuze ingewerkt. Geen walkdown blijft een volwaardige uitkomst.',
  'acceptance':'Na selectie worden uitsluitend mogelijkheden binnen dat bereik aangeboden. Voor iedere variant zijn origineel en voorstel vergelijkbaar in beeld en geluid. Overslaan bewaart de bron. Een nieuw arrangement vereist een expliciete keuze.',
  'evidence':[13,14,15,16]},
 {'id':'UX-09','priority':'P1','title':'Maak zekerheid van import en bronkeuze altijd navolgbaar',
  'observation':'Bron- en bladinformatie vermeldt bij Baby Brown dat melodie, ritme en maatindeling zijn gecontroleerd en sommige akkoordposities benaderd zijn. Deze informatie staat achter een uitklapper. De PDF-import vraagt om pagina’s en notenherkenning, maar op het hoofdblad is herkomst niet prominent.',
  'interpretation':'Een bruikbare muziekkopie kan tegelijk gecontroleerde en benaderde gegevens bevatten. Dat onderscheid helpt de gebruiker kiezen wat hij moet nalopen, zonder het hele stuk als fout of perfect te bestempelen.',
  'recommendation':'Toon een compacte herkomst- en controlestatus bij de partij. Markeer concrete twijfelplaatsen en bied bron/uitkomst naast elkaar. Een alternatief arrangement blijft herkenbaar en wordt pas na instemming gebruikt wanneer de gewenste bron ontbreekt.',
  'acceptance':'Van elke zichtbare partij zijn bronbestand en controlebereik terug te vinden. Onzekere maten zijn gericht te openen. Mislukte import laat geen oude partij als nieuwe uitkomst zien. Alternatieven vervangen de gevraagde bron nooit stilzwijgend.',
  'evidence':[6,7,10,41]},
 {'id':'UX-10','priority':'P1','title':'Geef opmaak één begrijpelijke schaal en een leesbaarheidsgrens',
  'observation':'Het venster Afmetingen heeft onafhankelijke hoogtes, noten-, fret-, titel-, annotatie- en voettekstgroottes. Klikken op de vervolgtitel selecteerde de juiste schuif. Er zijn daarnaast Basisgrootte voor alle teksten, Horizontale ruimte en Verdeel het stuk over. De lijst met geopende groepen werd meerdere schermen lang.',
  'interpretation':'De vereiste controle is grotendeels aanwezig. De combinatie van basisschaal, componentschaal en paginadoel kan een onverwacht klein resultaat geven als het effect niet samengevat wordt.',
  'recommendation':'Begin met leesbare presets en een direct paginadoel. Toon effectieve grootte en waarschuw concreet bij sterke verkleining of een onhaalbaar doel. Houd componentinstellingen gekoppeld aan aanklikbare muziekonderdelen; minder gebruikte waarden blijven uitklapbaar.',
  'acceptance':'Titel aanklikken toont uitsluitend de relevante maat. Staffhoogte verandert verticale afstand, geen horizontale breedte. Bij een paginadoel staat de toegepaste schaal leesbaar vermeld; geen noten verdwijnen, overlappen of worden stilzwijgend afgekapt.',
  'evidence':[31,32,33,34,35,36,37]},
 {'id':'UX-11','priority':'P2','title':'Gebruik dezelfde taal voor directe wijzigingen en vensterafsluiting',
  'observation':'Pagina-indeling en Afmetingen sluiten met Gereed. Bladstijl en de Maateditor gebruiken Sluiten. De stijlpagina heeft een groot schema boven de echte pagina; de andere twee opmaakvensters hebben hun uitleg al ingeklapt.',
  'interpretation':'De gewijzigde twee vensters sluiten beter aan op het directe bewerkmodel. Een gemeenschappelijke structuur helpt de gebruiker dit gedrag te herkennen.',
  'recommendation':'Gebruik dezelfde kop, selectiesamenvatting, herstelactie, inklapbare uitleg en Gereed in elk direct werkend bewerkvenster. Gebruik een schematische uitleg alleen op verzoek; het echte blad krijgt voorrang.',
  'acceptance':'Alle bewerkvensters volgen dezelfde afsluit- en Undo-regels. Uitleg inklappen verandert geen instelling. De preview blijft zo groot mogelijk en onthoudt de laatst gekozen leesstand.',
  'evidence':[28,30,31,38,22]},
 {'id':'UX-12','priority':'P1','title':'Maak bewaren en verdergaan veilig en duidelijk',
  'observation':'Bij het openen van het voorbeeld waarschuwde de app voor onbewaarde wijzigingen, met Verder werken of Nieuwe partij openen. Er stond geen directe Opslaan en verder-keuze. Na daadwerkelijk opslaan veranderde de status naar Opgeslagen. De kop heette ook bij het geladen project algemeen Werkmap.',
  'interpretation':'De bescherming werkt, maar bewaren vraagt een omweg en projectidentiteit is zwak. Een transient bestandsbericht is handig, maar de gebruiker moet ook later kunnen terugvinden waar zijn werk staat.',
  'recommendation':'Toon de projectnaam en een eenvoudige bewaarstatus. Bied bij wisselen Opslaan en openen, Openen zonder bewaren en Terug. Na export blijft een niet-opdringerige kaart met Open bestand en Toon map beschikbaar.',
  'acceptance':'Een projectwissel met onbewaarde veranderingen biedt alle drie veilige keuzes. Annuleren behoudt bron, selectie en wijzigingen. Een geslaagd exportbericht noemt bestand en locatie en kan opnieuw worden geopend.',
  'evidence':[8,46,51,52,53,54,55,56,57,58]},
 {'id':'UX-13','priority':'P2','title':'Maak een lege uitkomst een bruikbare volgende stap',
  'observation':'De zoekopdracht Baby Brown gaf tijdens deze sessie geen passende uitgave. Greensleeves gaf drie resultaten. De lege uitkomst bood verder zoeken en een eigen bestand, maar verklaarde niet welke zoektermen of brondekking de uitkomst beperkten.',
  'interpretation':'Geen resultaat is niet hetzelfde als er bestaat geen bladmuziek. Een afgebakende zoekuitkomst voorkomt onterechte conclusies.',
  'recommendation':'Formuleer Geen resultaat in de geraadpleegde bronnen, laat de gebruikte titel en filters zien en bied direct filter verwijderen, andere spelling en lokaal openen. Houd een eerder gevonden stuk intact.',
  'acceptance':'Een lege zoekopdracht kan met één stap verruimd worden. De software presenteert ontbreken van zoekresultaten nooit als bewijs dat het stuk of de partij niet bestaat.',
  'evidence':[2,3,4,5]},
 {'id':'UX-14','priority':'P1','title':'Laat eigen akkoorden ontstaan zonder verplichte tekstsyntax',
  'observation':'Eigen akkoorden opent één tekstvak met het label Akkoordenschema of ChordPro en het voorbeeld | C | Am | F | G7 |. Er staat vóór Partij maken geen visueel maat- of akkoordvoorbeeld. Het venster is bekeken; de afhandeling van een onbekend akkoord is in deze audit niet beproefd.',
  'interpretation':'Een beginner moet uit de voorbeeldtekst afleiden hoe akkoorden en maatgrenzen worden ingevoerd. Zonder directe preview is vóór het maken van de partij niet zichtbaar hoe de tekst over maten wordt verdeeld.',
  'recommendation':'Bied een visuele rij maten waarin akkoorden gekozen, toegevoegd en verplaatst kunnen worden, met direct een blad- en luistervoorbeeld. Houd ChordPro en compacte tekstinvoer als optionele snelle route. Markeer een onbekend akkoord bij de betreffende invoer, geef een concreet herstelvoorstel en bewaar de overige maten.',
  'acceptance':'Een nieuwkomer maakt vier maten met C, Am, F en G7 zonder tekstsyntax te kennen en ziet vóór Partij maken de juiste verdeling. Een ervaren speler kan dezelfde inhoud als ChordPro invoeren. Een onbekend akkoord krijgt feedback op de invoerplaats zonder stilzwijgende vervanging of verlies van geldige maten; correctie werkt de preview direct bij.',
  'evidence':[1,44]},
]

coverage=[
 {'area':'Muziek','screens':[1,2,3,4,5,44,45,46,47], 'tested':'Leeg begin, details, echte online zoekopdrachten, voortgang, geen resultaat, resultaten, voorbeeld, eigen-akkoordenvenster, wisselbeveiliging.'},
 {'area':'Import en partij','screens':[6,7,8,10], 'tested':'Bronbestanden, PDF-herkenningsdialoog en partijkaart bekeken; bestaand Baby-project geladen en later via echt Windows-venster heropend.'},
 {'area':'Gitaarbewerking','screens':[9,11,12,42,43,48,49,50], 'tested':'Boxselectie, lokale omkering, algemene powerchords, vorm-/passagepanelen, Undo en bereikfeedback.'},
 {'area':'Walkdowns','screens':[13,14,15,16], 'tested':'Vooraf bereik selecteren, zoeken, bestaande loop in maat4, preview en overslaan. Geen voorstel stilzwijgend toegepast.'},
 {'area':'Oefenen','screens':[17,18,19], 'tested':'Overzicht, tempo-/ritmeopties en echt Start/Stop met positie, tel en ronde. Microfoon bleef uit.'},
 {'area':'Bladeditor en maateditor','screens':[20,21,22,23,24,25,26,27,41], 'tested':'Maat67 selecteren, tekst op Tab/expliciet bijwerken, noot halve toon hoger, TAB-resultaat, akkoorddetails en Undo.'},
 {'area':'Pagina-indeling','screens':[28,29,30], 'tested':'Hele pagina/paginabreedte, gekozen regel, 4→5maten op Enter, maat69 verplaatst, herstel.'},
 {'area':'Weergave en afmetingen','screens':[31,32,33,34,35,36,37], 'tested':'Alle instellinggroepen geopend, TAB uitschakelen met echte herindeling, hersteld, titelklik koppelt grootte.'},
 {'area':'Bladstijl en akkoordgrepen','screens':[38,39,40], 'tested':'Jazz→Rock wijzigt titel/lijn/akkoordtypografie; grepen op beide plaatsen verschijnen; alles hersteld.'},
 {'area':'Export en bewaren','screens':[51,52,53,54,55,56,57,58], 'tested':'Echte Windows-bestandskeuze en opslag van PDF, MusicXML, MIDI en project. PDF gerenderd en visueel gecontroleerd; bestandstructuren gecontroleerd.'},
]

workflow=[
 {'module':'1 · Muziek vinden en inladen','goal':'Een gewenst stuk of eigen muziek naar een betrouwbare, leesbare bron brengen.','entry':'Zoek titel, open bestand, pak recent werk of begin met een greep.','outcome':'Bronnen en herkenningsstatus, zonder de actieve muziek te verliezen.'},
 {'module':'2 · De juiste partij kiezen','goal':'Kiezen wat de gitarist werkelijk wil spelen.','entry':'Alle herkende partijen uit het gevonden stuk bekijken.','outcome':'Benoemde partij met bron, tuning, omvang en kleine luister-/bladpreview.'},
 {'module':'3 · Partij bewerken en arrangeren','goal':'De muziek en speelwijze passend maken met behoud van de bron.','entry':'Selecteer noot, akkoord, maat, passage of hele partij.','outcome':'Direct zichtbare wijziging, voicing-/walkdownvarianten, vormtekens en Undo.'},
 {'module':'4 · Meespelen, meeluisteren en gericht oefenen','goal':'Een passage op gewenst tempo beheersen en onzekerheden gericht aanpakken.','entry':'Speel de huidige selectie, maak een loop of kies een lastig moment.','outcome':'Herhaalbare oefening en begrijpelijke, voorzichtige timing-/toonfeedback.'},
 {'module':'5 · Bladmuziek maken en exporteren','goal':'Een leesbaar blad en uitwisselbare bestanden opleveren.','entry':'Kies zichtbaar materiaal, paginadoel, stijl en details.','outcome':'PDF die overeenkomt met het voorbeeld, plus project, MusicXML of MIDI waar ondersteund.'},
]

designs=[
 {'id':'ontwerp-start','title':'A · Starten met muziek','purpose':'Snel beginnen zonder eerst modules te leren.',
  'top':'Compacte projectstrook · recente stukken · zoeken/openen',
  'left':'Zoek één stuk\nTitel centraal\nArtiest/uitvoering optioneel',
  'canvas':'Stukkaarten\nTitel + artiest\nGevonden partijen als begrijpelijke labels\nBronnen onder Details',
  'right':'Eerste stap\nOpen eigen muziek\nSpeel één akkoord\nProbeer een voorbeeld',
  'bottom':'Lokale voortgang / importtaak · annuleren',
  'beginner':'Een visueel akkoordkaartje opent meteen een korte speelopdracht. Geen verplichte partijkeuze bij één zekere partij.',
  'expert':'Snel zoeken op versie, componist en track; recente projecten en import blijven direct bereikbaar.',
  'objects':'Resultaat = stuk. Bron = herkomst. Partij = speelbare inhoud. Houd die drie begrippen consequent.'},
 {'id':'ontwerp-partij','title':'B · Bron en partij controleren','purpose':'De juiste inhoud kiezen voordat een arrangement wordt gemaakt.',
  'top':'Stuk · gekozen uitvoering · terug naar resultaten',
  'left':'Bronvoorbeeld\nOriginele pagina\nOnzekere plaats aanwijzen',
  'canvas':'Partijen uit alle bronnen\nGitaar 1 / Gitaar 2 / Melodie\nOmvang, stemming en korte preview\nZeker / nader controleren',
  'right':'Gekozen partij\nHerkomst\nWel/niet herkend\nAndere versie vergelijken',
  'bottom':'Open de gekozen partij · huidige partij behouden',
  'beginner':'Kies op hoorbaar en zichtbaar voorbeeld; bestandsformaat is achtergrondinformatie.',
  'expert':'Tracknaam, stemnummer, notatie, tuning, eventuele transpositie en bronvergelijking staan op aanvraag klaar.',
  'objects':'Een nieuwe bron wordt pas actief na succesvolle herkenning en een bewuste partijkeuze; fouten laten de huidige werkruimte intact.'},
 {'id':'ontwerp-werkruimte','title':'C · Eén vaste muziekwerkruimte','purpose':'Spelen, selecteren en bewerken rond dezelfde muziek.',
  'top':'Stuk + partij + bronstatus · Undo/Redo · bewaarstatus · export',
  'left':'Stukoverzicht\nIntro / A / B / Coda\nInklapbaar',
  'canvas':'Groot muziekvlak\nNoten / TAB / akkoorden naar keuze\nDirect klik, Shift-selectie en selectievak\nSelectie blijft bij taakwissel',
  'right':'Context van de selectie\nNoot / akkoord / passage / regel / pagina\nEffectieve waarden\nGeavanceerd uitklapbaar',
  'bottom':'Afspeelbalk · loopselectie · tempo · start/stop · positie',
  'beginner':'Grote herkenbare objecten en korte werkwoorden. Voorinstellingen met voorbeeld voordat theorie nodig is.',
  'expert':'Meervoudige selectie, toetsenbord, precieze waarden en gemengde instellingen. Geen aparte expert-app of verborgen beperkingen.',
  'objects':'Het muziekvak is de plek waar je aanwijst wat je wilt veranderen. De inspector vertelt wat geselecteerd is en wat de wijziging doet.'},
 {'id':'ontwerp-grepen','title':'D · Grepen en stemvoering','purpose':'Algemene speelvoorkeuren combineren met lokale uitzonderingen.',
  'top':'Selectie · 2 akkoorden · maten 2–3 · Volgt algemene voorkeur',
  'left':'Algemene voorkeur\nOpen / barré / power / shell\nHalszone op een getekende nek',
  'canvas':'Muziek op dezelfde plek\nOorspronkelijke en nieuwe fretcijfers\nVeranderde tonen kort uitgelicht',
  'right':'G7 → Cm7\nVolgt voorkeur / eigen keuze\nOmkeringen\nHalsdiagram + basnoot\nBeluister verschil',
  'bottom':'Origineel ↔ voorstel · toepassen volgens vast commitmodel · Undo',
  'beginner':'Laat zien waar vingers komen en hoeveel verplaatsing nodig is. Een vinkje veroorzaakt een begrijpelijk voorbeeld.',
  'expert':'Toon intervallen, omkeringsbas, bereik en stembeweging. Een shell verliest niet onverwacht zijn familie wanneer alleen omkering wijzigt.',
  'objects':'Geen lokale wijziging, eigen lokale wijziging en gemengde selectie zijn drie verschillende toestanden met eigen herkenbare status.'},
 {'id':'ontwerp-walkdowns','title':'E · Walkdownmogelijkheden binnen een passage','purpose':'Muzikale suggesties vergelijken en bewust kiezen.',
  'top':'Gekozen passage · genre · noten / akkoorden / beide',
  'left':'Variantlijst\nOrigineel bovenaan\nBestaande loop\nNieuwe mogelijkheden\nGeen geschikte variant',
  'canvas':'Geselecteerde muziek met context\nStart- en eindgreep\nVoorstel bovenop dezelfde tijdlijn\nVerschilnoten zichtbaar',
  'right':'Deze mogelijkheid\nNoten + halsbeweging\nWaarom passend\nBeluister origineel / variant',
  'bottom':'Behoud origineel · kies variant · volgende mogelijkheid',
  'beginner':'Kies op geluid en zichtbaar handverloop. Het overslaan van een voorstel voelt als een normale keuze.',
  'expert':'Genre, chromatiek, akkoordtonen en voicings zijn te verfijnen zonder het geselecteerde bereik opnieuw in te voeren.',
  'objects':'Herkennen is iets anders dan een nieuw arrangement maken. Beide krijgen eigen labels; alleen bewust gekozen voorstellen veranderen het stuk.'},
 {'id':'ontwerp-oefenen','title':'F · Spelen en gericht oefenen','purpose':'Een lastig moment oefenen zonder de passage uit het oog te verliezen.',
  'top':'Huidige passage · speeldoel · luisteren optioneel',
  'left':'Oefenmomenten\nHuidige loop\nEerder lastige maten\nOnzekerheden',
  'canvas':'Muziek op dezelfde schaal\nVolgcursus maat/tel\nLoopgrepen aan begin/einde\nVisuele tempolijn',
  'right':'Eén oefendoel\nRustiger tempo\nHerhalingen\nFeedback na de poging\nOpnamecontrole op aanvraag',
  'bottom':'Start/stop · BPM · loop · telraster · klank · meeluisterenstatus',
  'beginner':'Begin met één maat en één doel. Eerst een voorbeeld horen; daarna zelf spelen. Toon alleen bruikbare feedback.',
  'expert':'Exacte tempowissels, deelpassages, variabel tempo, telpatronen en gedetailleerde timing na uitklappen.',
  'objects':'Meeluisteren krijgt een zichtbare aan/uitstatus en een controle van invoerkwaliteit. Onzeker geluid levert geen zekere foutclaim.'},
 {'id':'ontwerp-papier','title':'G · Een blad vormgeven en delen','purpose':'Het echte paginavoorbeeld bepaalt wat de instellingen betekenen.',
  'top':'Paginadoel · noten / TAB / akkoorden · leesstand · export',
  'left':'Pagina’s\nMiniaturen\nEigen instellingen zichtbaar',
  'canvas':'Groot echt paginavoorbeeld\nKlik titel, noot, regel, marge of paginanummer\nMaatlijnen bij afstand wijzigen\nHele pagina / paginabreedte',
  'right':'Geselecteerd object\nEffectieve grootte of afstand\nStijlvoorbeeld\nStandaard / eigen instelling\nHerstel alleen dit object',
  'bottom':'Leesbaarheidsstatus · schaal · PDF / project / overige formaten',
  'beginner':'Een preset geeft direct een bruikbaar blad. Titel of noot aanklikken maakt zichtbaar welke grootte je verandert.',
  'expert':'Iedere component behoudt een precieze waarde. Regel- en pagina-uitzonderingen veranderen alleen de verdeling van bestaande maten.',
  'objects':'Een paginadoel is geen toestemming om noten te verwijderen. Bij strijd tussen dichtheid en leesbaarheid laat de software de afweging expliciet zien.'},
]

tasks=[
 ['T1','Nieuwkomer','Open een eigen PDF, kies de melodie en laat alleen TAB zien.','Zonder hulp de bron en partij terugvinden; geen verborgen instrumentfilter.'],
 ['T2','Nieuwkomer','Pak de eerste greep, luister en speel één maat op een rustig tempo.','Vingerzetting, snaaroriëntatie, start/stop en tempo begrijpelijk vinden.'],
 ['T3','Nieuwkomer','Zet Break bij een maat en maak het ongedaan.','Tab/Enter/Undo consequent; zichtbaar juiste maat.'],
 ['T4','Ervaren gitarist','Algemeen powerchords; voor twee geselecteerde akkoorden een omkering.','Greepfamilie blijft intact; effectieve lokale toestand na herselectie zichtbaar.'],
 ['T5','Jazzgitarist','Selecteer vier maten, vergelijk twee genrepassende walkdowns en behoud origineel.','Bereik klopt; auditieve/visuele vergelijking; geen ongewenste wijziging.'],
 ['T6','Iedereen','Herhaal maat67 met een tempowissel op de volgende maat.','Selectie, cursor en hoorbare route blijven gelijk; Stop is altijd bereikbaar.'],
 ['T7','Iedereen','Verplaats maat69 naar de regel erboven en beperk de betreffende pagina tot twee regels.','Bestaande maten blijven volledig; gekozen regel/pagina en uitzonderingen zijn duidelijk.'],
 ['T8','Iedereen','Maak een leesbare PDF van twee pagina’s en open hem.','Resultaat gelijk aan preview; onhaalbaar doel eerlijk; bestand later terug te vinden.'],
]

acceptance=[
 {'priority':'P0','criterion':'Bron, noten en project blijven intact bij mislukte import, annuleren, een nieuw zoekresultaat en een mislukte export.','proof':'Automatische regressie plus echte UI-route met bestaand project.'},
 {'priority':'P0','criterion':'PDF en preview bevatten dezelfde maten, noten, vormtekens en gekozen zichtbaarheid. Een onzekere import of afspeelroute krijgt een begrensde melding.','proof':'Vergelijking met bron en renderer-/XML-/MIDI-controles; screenshot alleen is daarvoor onvoldoende.'},
 {'priority':'P1','criterion':'De actieve selectie is de zichtbare scope van iedere bewerking en oefenactie, ook na taakwissels.','proof':'T4–T7 met beginners en gevorderden, geen vooraf uitgelegde route.'},
 {'priority':'P1','criterion':'Een lokale greepfamilie volgt expliciet de algemene voorkeur tenzij aangepast. Invoer toont blijvende effectieve waarden en gemengde selecties.','proof':'Algemeen power → lokale omkering → herselectie → heropen project.'},
 {'priority':'P1','criterion':'Geldige waarden verwerken consequent op selectie, Tab en Enter, met passende Undo en veldfeedback.','proof':'Dezelfde route voor alle instellingen- en inhoudsvensters.'},
 {'priority':'P1','criterion':'Selecteren en bewerken kan met muis én toetsenbord; focus is zichtbaar, tekst groeit mee met systeemschaling, status steunt niet uitsluitend op kleur.','proof':'Toetsenbordroute en schermlezerproef, 100/150/200% Windows-schaal.'},
 {'priority':'P1','criterion':'Een beginner start met een greep; een gevorderde wijzigt een precieze passage zonder gedwongen beginnersstappen.','proof':'Dezelfde productversie, verschillende taken, geobserveerd met echte gitaristen.'},
 {'priority':'P1','criterion':'Tempowissels en aanslagen zijn visueel te maken; meeluisteren is optioneel, zichtbaar en geeft onzekerheid eerlijk weer.','proof':'Live-gitaarproef met verschillende microfoons en opnamen; buiten deze audit nog nodig.'},
 {'priority':'P2','criterion':'Labels, sluitgedrag, pagina-uitleg en icoonbetekenis blijven gelijk over alle vensters.','proof':'Scherminventaris en vertaal-/begripstest.'},
]

exports={}
for ext in ['pdf','musicxml','mid','guitarist']:
    f=OUT/f'voorbeeld-export.{ext}'
    exports[ext]={'file':f.name,'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
project=json.loads((OUT/'voorbeeld-export.guitarist').read_text(encoding='utf-8'))
xml=ET.parse(OUT/'voorbeeld-export.musicxml').getroot()
exports['writtenMeasures']=len(project['score']['measures'])
exports['xmlMeasures']=len(xml.findall('.//part/measure'))
exports['midiHeaderValid']=(OUT/'voorbeeld-export.mid').read_bytes().startswith(b'MThd')
exports['pdfHeaderValid']=(OUT/'voorbeeld-export.pdf').read_bytes().startswith(b'%PDF-')
exports['pdfVisualReview']='1 pagina gerenderd en visueel vergeleken met de achtmatenpreview; geen clipping of verdwenen maat.'
exports['scope']='Echte UI-export van het tijdelijke voorbeeld met de algemene powerchordinstelling; geen definitieve brontranscriptie of beoordeling van akkoordkwaliteit.'

report={
 'title':'Guitarist Companion · UX-audit en ontwerpvoorstel',
 'date':'2026-11-19','baseline':baseline,'screenshots':manifest,'coverage':coverage,
 'findings':findings,'modules':workflow,'proposedScreens':designs,'userTestTasks':tasks,
 'acceptanceCriteria':acceptance,'exampleExports':exports,
 'limits':[
   'Expertinspectie met echte muis- en toetsenbordbediening; geen gebruikersonderzoek met deelnemers.',
   '58 vastgelegde toestanden dekken de hoofdschermen en alle bezochte bewerkvensters; geen claim dat iedere combinatie van iedere waarde getest is.',
   'Online zoekuitkomsten gelden voor deze sessie. Geen resultaat bewijst niet dat een bron niet bestaat.',
   'De baseline is 0.1.15. Bronbeams, nieuwe klankselectie en andere 0.1.16-werkzaamheden zijn geen onderdeel van deze UI-beoordeling.',
   'Microfoon, live-gitaarherkenning, diagnostische nauwkeurigheid, schermlezer en volledig andere systeemschalen zijn niet getest.',
   'Baby Brown werd aanvankelijk in een geïsoleerde kopie van de exacte release-app voorgeladen via één klaarstaand bestandsantwoord. Later is het project via de echte Windows-bestandskeuze heropend. De testopzet veranderde geen productinterface of bronbestand.',
 ],
 'scoreStatement':'7 naar 10 is een ontwerpambitie. In deze audit is geen numerieke gebruiksvriendelijkheidsscore gemeten.',
}
(OUT/'findings.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'screen-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'example-export-verification.json').write_text(json.dumps(exports,ensure_ascii=False,indent=2),encoding='utf-8')

e=lambda x:html.escape(str(x),quote=True)
by_number={row['number']:row for row in manifest}
def shots(numbers):
    return ' '.join(f'<a class="evidence" href="#shot-{n}">Beeld {n:02}</a>' for n in numbers)
def shot(n,caption=None):
    s=by_number[n]
    return f'<figure class="featured"><a href="{e(s["file"])}"><img src="{e(s["file"])}" alt="{e(s["title"])}"></a><figcaption>{n:02} · {e(caption or s["title"])}</figcaption></figure>'

css='''
:root{--ink:#172d35;--muted:#52676e;--paper:#fff;--bg:#f2f5f4;--edge:#cad6d8;--accent:#0d6b68;--gold:#d08723;--soft:#e9f3f1;--red:#a23437}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,"Segoe UI",sans-serif}a{color:var(--accent);text-underline-offset:3px}h1,h2,h3,h4{line-height:1.16;letter-spacing:-.025em}h1{font-size:clamp(38px,5.5vw,76px);max-width:1100px;margin:.3em 0}h2{font-size:34px;margin:0 0 22px}h3{font-size:23px;margin:.2em 0 14px}h4{font-size:18px}p{max-width:90ch}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-size:12px;font-weight:800}.lede{font-size:23px;line-height:1.45;max-width:900px}.hero{padding:70px max(30px,calc((100vw - 1220px)/2));background:#17383d;color:white}.hero p{color:#e0eeed}.meta{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}.pill{padding:6px 11px;border:1px solid #729b9d;border-radius:20px;font-size:13px}.nav{position:sticky;top:0;z-index:3;background:#fffef6;border-bottom:1px solid var(--edge);padding:13px 24px;display:flex;flex-wrap:wrap;gap:20px;justify-content:center;font-size:14px}.nav a{text-decoration:none;font-weight:650}main{max-width:1280px;margin:auto;padding:0 30px}section{padding:60px 0;border-bottom:1px solid var(--edge);scroll-margin-top:80px}.box,.finding,.design,.coverage,.testtable,.limits{background:white;border:1px solid var(--edge);border-radius:12px;padding:25px;margin:20px 0}.summary{display:grid;grid-template-columns:1.3fr 1fr;gap:24px}.summary .box{margin:0}.good{background:var(--soft);border-color:#9bbfbb}.tag{font-size:12px;padding:4px 8px;border-radius:5px;background:#e7edee;font-weight:750;letter-spacing:.04em}.tag.P0{background:#f5d9da;color:#822125}.tag.P1{background:#fbe9cd;color:#845100}.tag.P2{background:#e0e9ee;color:#315770}.tag.positive{background:#d7ece4;color:#176546}.muted{color:var(--muted)}.finding-head{display:flex;gap:12px;align-items:start}.finding h3{margin:0 0 22px}.finding dl{display:grid;grid-template-columns:125px 1fr;gap:12px 22px;margin:0}.finding dt{font-weight:750;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}.finding dd{margin:0}.finding .accept{border-top:1px solid var(--edge);padding-top:18px;margin-top:22px}.evidence{display:inline-block;font-size:12px;border:1px solid var(--edge);padding:3px 9px;border-radius:6px;text-decoration:none;margin:8px 4px 0 0}.featured{margin:22px 0;background:#e0e7e7;border:1px solid var(--edge);border-radius:10px;overflow:hidden}.featured img{width:100%;display:block}.featured figcaption{padding:12px 18px;background:white;font-size:13px;color:var(--muted)}.two{display:grid;grid-template-columns:1fr 1fr;gap:20px}.two figure{margin:0}.tablewrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;vertical-align:top;padding:14px;border-bottom:1px solid var(--edge)}th{background:#e9f0ef}tr:last-child td{border-bottom:0}.flow{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin:30px 0}.step{position:relative;background:white;border:1px solid var(--edge);border-top:5px solid var(--accent);padding:18px;border-radius:8px;font-size:14px}.step strong{display:block;font-size:18px;line-height:1.25;margin-bottom:12px}.step:not(:last-child):after{content:'→';position:absolute;right:-18px;top:30px;font-size:25px;z-index:1;color:var(--accent)}.flow-note{border-left:4px solid var(--gold);padding:15px 20px;background:#fff5e5}.tree{font-size:16px;padding:22px;background:#e7f0ee;border-radius:10px}.tree ul{border-left:2px solid #a2c3c0;margin-left:8px;padding-left:28px}.tree li{padding:7px}.tree strong{background:white;border:1px solid #b8d0ce;padding:4px 9px;border-radius:6px}.wireframe{border:2px solid #778e93;border-radius:8px;overflow:hidden;background:#f4f7f7;display:grid;grid-template-columns:19% 53% 28%;font-size:13px;line-height:1.55;min-height:330px}.wireframe>div{padding:18px;border:1px solid #b1c7ca;white-space:pre-line}.wireframe .top,.wireframe .bottom{grid-column:1/-1;white-space:normal;font-weight:700;background:#dbe8e7}.wireframe .canvas{background:white;font-size:17px;line-height:1.8;color:#144b4b;min-height:210px}.wireframe .right{background:#fff6e5}.design>p{margin-top:0}.design .persona{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:20px;font-size:14px}.design .persona strong{display:block;color:var(--accent)}.design .rule{font-size:14px;border-left:3px solid var(--gold);padding-left:15px}.gallery-controls{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:20px 0}.gallery-controls select,.gallery-controls input{font:inherit;padding:9px;border:1px solid var(--edge);border-radius:7px;background:white}.gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.shot{scroll-margin-top:85px;margin:0;border:1px solid var(--edge);background:white;border-radius:10px;overflow:hidden}.shot img{width:100%;height:auto;display:block}.shot figcaption{padding:16px;font-size:14px}.shot figcaption strong{display:block}.shot figcaption small{display:block;color:var(--muted);margin-top:6px}.note{font-size:13px;color:var(--muted)}.appendix-list{font-size:13px;overflow-wrap:anywhere}.lightbox{border:0;padding:0;max-width:96vw;background:transparent}.lightbox::backdrop{background:#0c171ce8}.lightbox img{display:block;max-width:96vw;max-height:90vh;object-fit:contain}.lightbox button{position:absolute;right:5px;top:5px;background:#fff;border:0;border-radius:20px;padding:10px 16px;font:inherit;cursor:pointer}.no-print{display:initial}footer{padding:40px 30px;color:var(--muted);font-size:13px;max-width:1280px;margin:auto}
@media screen and (max-width:850px){.summary,.two,.design .persona,.gallery{grid-template-columns:1fr}.flow{grid-template-columns:1fr}.step:not(:last-child):after{display:none}.finding dl{grid-template-columns:1fr;gap:4px}.finding dd{margin-bottom:15px}.wireframe{grid-template-columns:1fr 2fr}.wireframe .right{grid-column:1/-1}.hero{padding:45px 25px}main{padding:0 20px}.nav{position:static;gap:12px}h2{font-size:28px}}
@page{size:A4;margin:15mm 13mm} @media print{body{background:white;font-size:10.5pt;line-height:1.45}.hero{padding:12mm 0;background:white;color:#17383d}.hero p{color:#17383d}h1{font-size:38pt}h2{font-size:24pt}h3{font-size:16pt}.lede{font-size:16pt}.nav,.no-print,.gallery-controls,.lightbox{display:none}main{max-width:none;padding:0}section{padding:9mm 0;scroll-margin:0}.hero,.design,.finding,.coverage,.testtable,.limits{break-inside:avoid}a{color:inherit}.box,.finding,.design,.coverage,.testtable,.limits{padding:5mm;margin:4mm 0}.summary{gap:5mm}.finding dl{grid-template-columns:26mm 1fr;gap:3mm}.flow{gap:2mm}.step{padding:3mm;font-size:8pt}.step strong{font-size:11pt}.step:after{display:none}.featured{break-inside:avoid}.featured img{max-height:155mm;object-fit:contain;background:white}.gallery{display:block}.shot{break-inside:avoid;break-before:page;border:0}.shot img{width:100%;max-height:220mm;object-fit:contain}.shot figcaption{padding:4mm 0;font-size:11pt}.wireframe{font-size:9pt;min-height:66mm}.wireframe>div{padding:3mm}.wireframe .canvas{font-size:11pt;min-height:40mm}.evidence{font-size:8pt;padding:1mm 2mm}.pill{border-color:#729b9d}footer{padding:7mm 0}.two{gap:4mm}table{font-size:9pt}th,td{padding:2mm}thead{display:table-header-group}tr{break-inside:avoid}.coverage,.testtable{break-inside:auto}h2,h3,.eyebrow{break-after:avoid}.finding{padding:4mm;margin:3mm 0;font-size:10pt;line-height:1.4}.finding h3{font-size:14pt;margin-bottom:3mm}.finding dl{gap:2mm}.finding .accept{margin-top:3mm;padding-top:2mm}.finding .accept p{margin:2mm 0}.finding .evidence{margin-top:1mm}.gallery .shot{break-before:auto;margin:0 0 2mm}.gallery .shot img{max-height:115mm}.gallery .shot figcaption{padding:2mm 0;font-size:9pt;line-height:1.3}.note{break-inside:avoid}.tree{font-size:10pt;padding:4mm;line-height:1.35}.tree li{padding:1mm 0}.tree ul{margin-top:2mm;margin-bottom:2mm;padding-left:6mm}.tree strong{padding:1mm 2mm}}
'''
parts=[f'''<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(report['title'])}</title><style>{css}</style></head><body>
<header class="hero"><div class="eyebrow">Guitarist Companion · 19 november 2026</div><h1>Guitarist Companion<br>UX-audit en workflowontwerp</h1><p class="lede">UX-audit van versie 0.1.15 en een nieuw workflowvoorstel. De grootste winst zit in één vaste muziekwerkruimte waarin je aanwijst wat je wilt veranderen en meteen het gevolg ziet.</p><div class="meta"><span class="pill">58 echte schermbeelden</span><span class="pill">Alle hoofdschermen en bewerkvensters</span><span class="pill">Beginners én ervaren gitaristen</span><span class="pill">Ontwerpvoorstel · nog niet ingebouwd</span></div></header>
<nav class="nav" aria-label="Rapport"><a href="#conclusie">Hoofdbevinding</a><a href="#methode">Bewijs en scope</a><a href="#workflow">Workflow</a><a href="#bevindingen">Bevindingen</a><a href="#ontwerp">Nieuwe schermen</a><a href="#acceptatie">Toetsing</a><a href="#galerij">Alle snapshots</a></nav><main>''']

parts.append('''<section id="conclusie"><div class="eyebrow">01 · Hoofdbevinding</div><h2>Direct bewerken werkt al op enkele plekken. Maak dat het vaste patroon.</h2><div class="summary"><div class="box"><h3>De ontwerpkeuze</h3><p>Een gitarist denkt aan een stuk, een greep, een passage en hoe die gespeeld moet worden. Laat die muzikale objecten de werkruimte organiseren. Zo blijft maat 67 dezelfde maat wanneer je een noot wijzigt, een loop start of het blad compacter maakt.</p><p>Zoeken en broncontrole horen vóór de werkruimte. Daarna staan spelen, bewerken en afdrukken rond hetzelfde blad, met een blijvende selectie, een contextpaneel en een afspeelbalk.</p></div><div class="box good"><h3>Bewezen sterke onderdelen</h3><p>Een selectievak kiest daadwerkelijk meerdere akkoorden. De walkdownselectie begrenst de zoekactie. Pagina-indeling verplaatst bestaande maten op Enter. Een klik op een titel kiest de juiste grootte. Een halve toon hoger verandert ook de TAB-fret. Stijlen en akkoordgrepen veranderen zichtbaar.</p><p>Deze interacties vormen een goede basis voor een consequent geheel.</p></div></div><p class="note">“Van 7 naar 10” is hier een ambitie voor de volgende ontwerpstap. Er is geen numerieke gebruiksvriendelijkheidsscore gemeten en er zijn geen proefpersonen geobserveerd.</p>'''+shots([11,14,26,29,37,39,40])+'''<div class="two">'''+shot(28)+shot(29)+'''</div></section>''')

parts.append('<section id="methode"><div class="eyebrow">02 · Bewijs en afbakening</div><h2>Werkelijke bediening, controleerbare snapshots</h2><p>De app is met muis en toetsenbord doorlopen op een Windows-venster van 1426 × 953 pixels. De screenshots zijn onbewerkte appbeelden. De schematische schermen verderop zijn duidelijk als ontwerpvoorstel gemarkeerd. Een observatie beschrijft wat tijdens deze sessie zichtbaar gebeurde; interpretatie en advies staan apart.</p><div class="limits"><h3>Baseline en testopzet</h3><p>De eerste zoek-, import- en bestandsbeelden zijn gemaakt in de geopende Portable 0.1.15. Voor de verdere audit is de exacte release-app uit de verpakking gekopieerd naar een geïsoleerd testprofiel. Alleen het aanvankelijke antwoord op de bestandskeuze is klaargezet om Baby Brown te laden. Alle daaropvolgende schermbediening en snapshots liepen via de echte zichtbare interface. Later is Baby Brown ook via de echte Windows-bestandskeuze opnieuw geopend.</p><p>Geen bestaand muziekbestand of Baby Brown-project is opgeslagen of overschreven. Tijdelijke wijzigingen zijn hersteld of verworpen; alleen het ingebouwde voorbeeld is als nieuwe testbestanden in de auditmap bewaard.</p><p class="appendix-list">Release-app SHA-256: '+e(baseline['sourceAsarSha256'])+'</p></div><div class="tablewrap coverage"><table><thead><tr><th>Onderdeel</th><th>Werkelijk bekeken of uitgevoerd</th><th>Bewijs</th></tr></thead><tbody>')
for item in coverage: parts.append(f'<tr><td><strong>{e(item["area"])}</strong></td><td>{e(item["tested"])}</td><td>{shots(item["screens"])}</td></tr>')
parts.append('</tbody></table></div><div class="limits"><h3>Wat deze audit niet bewijst</h3><ul>'+''.join('<li>'+e(x)+'</li>' for x in report['limits'][:5])+'</ul><p>Geluidskwaliteit en de nieuwe klankselectie worden in 0.1.16 afzonderlijk getest. Een volledige code-audit, alle grenswaarden, herkenning van alle mogelijke bestanden en live-microfoonfeedback zijn aanvullende onderzoeken. De eerdere bron- en exportcontroles blijven apart van dit UX-bewijs.</p></div></section>')

parts.append('<section id="workflow"><div class="eyebrow">03 · Van vogelvlucht naar handeling</div><h2>Vijf modules, één samenhangend werkstuk</h2><p>De vijf functionele modules blijven zelfstandig uitbreidbaar. Voor de gebruiker vormen ze geen verplichte stappenlijst die telkens opnieuw doorlopen moet worden. Een eigen bestand of recent project kan direct naar de muziekwerkruimte; oefenen, bewerken en vormgeven zijn terugkerende handelingen op hetzelfde werkstuk.</p><div class="flow">')
for item in workflow: parts.append('<div class="step"><strong>'+e(item['module'])+'</strong>'+e(item['goal'])+'</div>')
parts.append('''</div><div class="tree" role="img" aria-label="Workflowboom van muziek naar partij en muziekwerkruimte"><strong>Begin met muziek</strong><ul><li>Zoeken → één gevonden stuk → bronnen en partijen verzamelen</li><li>Eigen bestand → herkennen → bron controleren waar nodig</li><li>Recent project → huidige partij en selectie hervatten</li><li>Eigen akkoord of voorbeeld → meteen een bruikbaar speelobject</li></ul><strong>Partij kiezen als er echt iets te kiezen is</strong><ul><li>Eén zekere partij → direct openen, later te wijzigen</li><li>Meerdere partijen → naam + preview + herkomst</li><li>Onzekere herkenning → relevante bronplaats naast uitkomst</li></ul><strong>Muziekwerkruimte</strong><ul><li>Selecteren → inhoud, grepen, walkdowns of vorm bewerken → direct resultaat → Undo</li><li>Selectie spelen → tempo en loop → optioneel luisteren → gericht herhalen</li><li>Blad vormgeven → leesbaarheid controleren → exporteren en bewaren</li></ul></div><p class="flow-note">De efficiënte route vraagt geen maatnummers over te typen als de muziek al geselecteerd is. Een beginner kan zonder theorie beginnen; een gevorderde kan dezelfde handeling precies instellen.</p><div class="tablewrap"><table><thead><tr><th>Module</th><th>Ingang</th><th>Herkenbaar resultaat</th></tr></thead><tbody>''')
for item in workflow: parts.append(f'<tr><td>{e(item["module"])}</td><td>{e(item["entry"])}</td><td>{e(item["outcome"])}</td></tr>')
parts.append('</tbody></table></div></section>')

parts.append('<section id="bevindingen"><div class="eyebrow">04 · Onderbouwde bevindingen</div><h2>Wat moet het ontwerp oplossen?</h2><p><span class="tag P0">P0</span> moet betrouwbaar zijn vóór vrijgave. <span class="tag P1">P1</span> is een belangrijke blokkade in begrip of taakuitvoering. <span class="tag P2">P2</span> verfijnt consistentie en comfort. De onderstaande UX-bevindingen zijn geen lijst van bewezen crashes; functionele risico’s en nog te toetsen eisen staan apart bij acceptatie.</p>')
for f in findings:
    parts.append(f'<article class="finding" id="{f["id"]}"><div class="finding-head"><span class="tag {f["priority"]}">{f["priority"]}</span><h3>{e(f["id"])} · {e(f["title"])}</h3></div><dl><dt>Observatie</dt><dd>{e(f["observation"])}</dd><dt>Interpretatie</dt><dd>{e(f["interpretation"])}</dd><dt>Advies</dt><dd>{e(f["recommendation"])}</dd></dl><div class="accept"><strong>Wanneer is dit goed?</strong><p>{e(f["acceptance"])}</p>{shots(f["evidence"])}</div></article>')
parts.append('<div class="two">'+shot(23)+shot(24)+'</div><div class="two">'+shot(49)+shot(50)+'</div></section>')

parts.append('<section id="ontwerp"><div class="eyebrow">05 · Nieuw ontwerpvoorstel</div><h2>De plaats van iedere hoofdfunctie</h2><p>De onderstaande plattegronden zijn voorstellen. Ze veranderen de bestaande software nog niet en gebruiken geen huidige screenshot als nieuw scherm. De bedoeling is een andere ordening: een lichte ingang voor muziek en één blijvende werkruimte voor de rest.</p><p>Beeldtaal draagt de handeling: een geselecteerde maat, hoorbare vergelijking, een getekende hals en zichtbare verplaatsing. Korte labels en toegankelijke namen blijven nodig. Alleen pictogrammen garanderen geen begrip voor iedere taal of ieder kennisniveau.</p>')
for d in designs:
    parts.append(f'<article class="design" id="{d["id"]}"><span class="tag">Voorstel · geen productbeeld</span><h3>{e(d["title"])}</h3><p>{e(d["purpose"])}</p><div class="wireframe" role="img" aria-label="{e(d["title"])}"><div class="top">{e(d["top"])}</div><div class="left">{e(d["left"])}</div><div class="canvas">{e(d["canvas"])}</div><div class="right">{e(d["right"])}</div><div class="bottom">{e(d["bottom"])}</div></div><div class="persona"><div><strong>Beginner</strong>{e(d["beginner"])}</div><div><strong>Gevorderde</strong>{e(d["expert"])}</div></div><p class="rule">{e(d["objects"])}</p></article>')
parts.append('''<div class="box"><h3>Vaste interactieregels</h3><ul><li><strong>Wijzen bepaalt het bereik.</strong> Klik kiest één object; Shift breidt de passage uit; een selectievak kiest akkoorden. Dezelfde selectie werkt in elke taak.</li><li><strong>De context staat naast de muziek.</strong> Het paneel benoemt het geselecteerde object en toont effectieve waarden. Een wijziging voor het hele stuk staat herkenbaar apart.</li><li><strong>Wijzigingen zijn zichtbaar en herstelbaar.</strong> Eén commitmodel, blijvende status en Undo met naam van de handeling. Nieuw arrangement en broncorrectie blijven onderscheiden.</li><li><strong>De afspeelbalk blijft staan.</strong> Spelen, stoppen en herhalen zijn bereikbaar bij het bewerken en bij opmaak. Een modaal venster mag stoppen nooit onmogelijk maken.</li><li><strong>Progressieve verdieping.</strong> Een leesbare eerste keuze; precieze halspositie, stemvoering, tempokaart en componentgroottes na gericht uitklappen.</li><li><strong>Toegankelijkheid is onderdeel van de bediening.</strong> Focus, korte tekst, luistervoorbeelden en meerdere visuele signalen ondersteunen iconen. Geen uitsluitend kleurafhankelijke status.</li></ul></div></section>''')

parts.append('<section id="acceptatie"><div class="eyebrow">06 · Naar een aantoonbaar betere ervaring</div><h2>Prioriteiten en acceptatiecriteria</h2><div class="tablewrap testtable"><table><thead><tr><th>Prioriteit</th><th>Vrijgavecriterium</th><th>Benodigd bewijs</th></tr></thead><tbody>')
for a in acceptance: parts.append(f'<tr><td><span class="tag {a["priority"]}">{a["priority"]}</span></td><td>{e(a["criterion"])}</td><td>{e(a["proof"])}</td></tr>')
parts.append('</tbody></table></div><h3>Gebruikersonderzoek voor de volgende versie</h3><p>Voer onderstaande taken uit met bijvoorbeeld drie beginnende en drie ervaren gitaristen, waaronder ten minste twee spelers die met jazzgrepen werken. Dit is een voorgesteld protocol; deze deelnemersproef is nog niet uitgevoerd. Geef alleen het doel, geen klikroute. Observeer taakvoltooiing, verkeerde veranderingen, herstel, aarzeling en de uitleg die de speler achteraf geeft.</p><div class="tablewrap testtable"><table><thead><tr><th>Taak</th><th>Profiel</th><th>Opdracht</th><th>Beoordelen</th></tr></thead><tbody>')
for t in tasks: parts.append('<tr>'+''.join('<td>'+e(x)+'</td>' for x in t)+'</tr>')
parts.append('</tbody></table></div><p>Begin met een klikbaar ontwerp van bron/partij, lokale greepskeuze, walkdownvergelijking en pagina-indeling. Laat de deelnemers zonder toelichting aangeven wat zij verwachten dat verandert. Werk pas na die observaties de details verder uit. Een hogere tevredenheid is pas een gemeten uitkomst na dezelfde taken en meetmethode in beide versies.</p></section>')

parts.append('<section id="uitvoer"><div class="eyebrow">07 · Concrete uitvoer van de audit</div><h2>Voorbeeldbestanden daadwerkelijk gemaakt</h2><p>Het ingebouwde voorbeeld is via de zichtbare exportacties naar vier nieuwe bestanden opgeslagen. Het project bevat acht maten; het MusicXML bevat eveneens acht geschreven maten. De MIDI- en PDF-bestandskoppen zijn geldig. De PDF is op één pagina gerenderd en visueel met de preview vergeleken. Dit bevestigt deze testuitvoer; het is geen algemene garantie voor alle mogelijke arrangementen.</p><div class="tablewrap"><table><thead><tr><th>Bestand</th><th>Grootte</th><th>Doel</th></tr></thead><tbody>')
for ext,goal in [('pdf','Leesbaar afdrukblad'),('musicxml','Bewerkbare muzikale uitwisseling'),('mid','Afspeeluitvoer'),('guitarist','Project en instellingen')]:
    info=exports[ext];parts.append(f'<tr><td><a href="{e(info["file"])}">{e(info["file"])}</a></td><td>{info["bytes"]:,} bytes</td><td>{goal}</td></tr>')
parts.append('</tbody></table></div><p class="note">De algemene Powerchords-keuze uit deze UX-proef staat in de tijdelijke bestanden. De muzikale kwaliteit van die voicings is niet als brongecontroleerde transcriptie beoordeeld. Het originele Baby Brown-project en alle bron-PDF’s zijn onaangetast.</p></section>')

parts.append('<section id="galerij"><div class="eyebrow">08 · Bewijsbijlage</div><h2>Alle 58 snapshots</h2><p>Elk beeld opent in volledige grootte. De filters helpen per hoofdtaak terug te kijken. De volgorde volgt de werkelijke audit; latere beelden tonen tijdelijke proefwijzigingen en hun herstel. De volledige, onbewerkte schermbestanden en capturemetadata staan naast dit rapport.</p><div class="gallery-controls no-print"><label for="section-filter">Onderdeel </label><select id="section-filter"><option value="">Alle onderdelen</option>')
for sec in dict.fromkeys(s['section'] for s in manifest):parts.append('<option>'+e(sec)+'</option>')
parts.append('</select><label for="shot-search">Zoek beeld </label><input id="shot-search" type="search" placeholder="Bijvoorbeeld maat, tempo of titel"><span id="shot-count">58 beelden</span></div><div class="gallery">')
for s in manifest:
    parts.append(f'<figure class="shot" id="shot-{s["number"]}" data-section="{e(s["section"])}" data-search="{e(s["title"].lower())}"><a class="zoom-image" href="{e(s["file"])}"><img src="{e(s["file"])}" alt="{e(s["title"])}"></a><figcaption><strong>{s["number"]:02} · {e(s["title"])}</strong><small>{e(s["section"])} · echt appbeeld · {s["width"]} × {s["height"]}</small></figcaption></figure>')
parts.append('</div></section><section id="bestanden"><h2>Bestanden en reproduceerbaarheid</h2><p><a href="findings.json">Gestructureerde bevindingen en ontwerpcriteria</a> · <a href="screen-manifest.json">Compacte screenshotindex met SHA-256</a> · <a href="screenshots.json">Volledige capturemetadata</a> · <a href="baseline.json">Baselineversie en testopzet</a> · <a href="example-export-verification.json">Voorbeeldbestandencontrole</a></p><p class="note">Dit rapport is volledig lokaal te openen, heeft geen netwerkverbinding nodig en voegt geen code toe aan de productinterface.</p></section></main><footer>Guitarist Companion · UX-audit 19 november 2026 · baseline 0.1.15 · observaties, interpretaties en aanbevelingen zijn afzonderlijk beschreven.</footer><dialog class="lightbox"><button type="button" aria-label="Afbeelding sluiten">Sluiten</button><img alt=""></dialog>')
parts.append('''<script>
const filter=document.querySelector('#section-filter'),search=document.querySelector('#shot-search');
function filterShots(){let n=0;for(const shot of document.querySelectorAll('.shot')){const show=(!filter.value||shot.dataset.section===filter.value)&&(!search.value||shot.dataset.search.includes(search.value.toLocaleLowerCase('nl')));shot.hidden=!show;if(show)n++;}document.querySelector('#shot-count').textContent=n+' beelden';}
filter.addEventListener('change',filterShots);search.addEventListener('input',filterShots);
const box=document.querySelector('.lightbox'),big=box.querySelector('img');
for(const link of document.querySelectorAll('.zoom-image'))link.addEventListener('click',event=>{event.preventDefault();big.src=link.href;big.alt=link.querySelector('img').alt;box.showModal();});
box.querySelector('button').addEventListener('click',()=>box.close());box.addEventListener('click',event=>{if(event.target===box)box.close();});
window.addEventListener('beforeprint',()=>{for(const shot of document.querySelectorAll('.shot'))shot.hidden=false;});
window.addEventListener('afterprint',filterShots);
</script></body></html>''')
(OUT/'rapport.html').write_text(''.join(parts),encoding='utf-8')
print(json.dumps({'report':str(OUT/'rapport.html'),'screenshots':len(manifest),'findings':len(findings),'proposedScreens':len(designs),'exampleMeasures':exports['writtenMeasures']},ensure_ascii=False))
