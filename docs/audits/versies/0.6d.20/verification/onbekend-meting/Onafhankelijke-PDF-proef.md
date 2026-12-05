# Onafhankelijke proef op PDF-herkenning

De app markeert **3 van 8 aantoonbaar afwijkende locaties (37,5%)**. Het doel van 95% is in deze proef niet gehaald.

| PDF, muziekpagina 1 | Nagelezen locaties | Locaties met afwijking | Gemarkeerd | Gemiste waarschuwingen op gedrukte locaties |
|---|---:|---:|---:|---|
| Aurora · Solo B♭ Cornet | 1 | 1 | 0 | Opmaat |
| Prélude à l’après-midi d’un faune · 1re et 2e flûtes | 3 | 3 | 3 | — |
| La fille aux cheveux de lin · Piano | 4 | 2 | 0 | Maat 1, Maat 3 |
| At the Shrine of the Rose · Piccolo | 4 | 2 | 0 | Rustgroep voor maten 1 en 2, Maat 3 |

51 van 90 noten en rusten staan met de juiste inzet, duur en toon op de juiste balk in de ruwe MusicXML. 4 van 12 gedrukte locaties zijn exact. Van de 4 exacte locaties kregen er 0 een melding. Bij Shrine telt de tweematenrust als één gedrukte locatie.

De vier eerste muziekpagina’s komen uit de map Bladmuziek. De gedrukte fragmenten zijn handmatig vastgelegd vóór de labelvergelijking. De importcode uit 0.6d.20 las ongewijzigde bestanden van de verpakte herkenner 0.6d.20 via de route voor Noten herkennen. De telling gebruikt de meldingen uit hetzelfde model als het scherm Twijfelmaten. De bron-PDF en de ruwe MusicXML zijn per proef op SHA-256 gecontroleerd. Bibliotheektranscripties speelden geen rol.

Een melding bij een maat telt voor de herkenningsdekking zodra de maat een bevestigde afwijking bevat. Prélude krijgt in drie maten een ritmewaarschuwing. De app noemt daarbij de ontbrekende 9/8 in de eerste maat niet. Van de overige maten buiten deze fragmenten zijn de meldingen niet inhoudelijk beoordeeld. Vier openingsfragmenten geven geen algemene foutmarge voor alle PDF’s.

[Meldingen per maat](herkenningsmeldingen.json) · [Ruwe notenvergelijking](ruwe-notenvergelijking.json) · [Handmatige bronlabels](bronlabels.json)
