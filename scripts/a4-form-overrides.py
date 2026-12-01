"""Human source-page review of printed musical form, separate from OMR.

Every correction records a page/system/bar position. Unprinted performance
choices stay explicit; these records are not blanket approval of the melody.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
INVENTORY=ROOT/"test-results/a4-batch/inventory"
SOURCES={entry["sha256"][:12]:entry for entry in json.loads((INVENTORY/"manifest.json").read_text(encoding="utf8"))["files"]}


def measure(number,marks,page,system,slot,note):
    return {"number":number,"marks":marks,"evidence":{"page":page,"system":system,"barInSystem":slot,"note":note}}


REVIEWS={
    "cea53bcffbd8":{
        "sourceMeasureCount":53,"pagesReviewed":[1,2],
        "meter":{"numerator":4,"denominator":4,"printed":False,"evidence":"No time signature is printed. All complete bars are four quarter-note beats, including the four eighth-note triplets in bars 2 and 52."},
        "measures":[
            measure(1,{"sectionName":"Intro","text":"Intro TRP"},1,1,1,"Intro TRP is printed above the first of two introductory bars."),
            measure(2,{"finalBarline":True},1,1,2,"The introductory second bar ends with a thin/thick boundary; no repeat dots are printed here."),
            measure(3,{"sectionName":"Verse"},1,2,1,"Verse is printed at the system starting with bar 3."),
            measure(19,{"repeatStart":True,"sectionName":"Chorus"},2,1,1,"Chorus and a complete forward repeat with two dots are printed at bar 19."),
            measure(49,{"volta":[1]},2,8,3,"The printed first-ending bracket '1.' starts above the third bar on the system labelled 47."),
            measure(50,{"volta":[1],"repeatEnd":2},2,8,4,"The same first-ending bracket ends at the backward repeat after bar 50."),
            measure(51,{"text":"Last time after collective TRP break"},2,9,1,"An unnumbered bracket starts at 51 and spans the final three bars. Its exact text specifies a live final-time break."),
            measure(53,{"finalBarline":True},2,9,3,"Final thin/thick boundary ends the complete three-bar final-time phrase."),
        ],
        "rhythmEvidence":[{"number":2,"events":list(range(12)),"duration":1/3,"writtenDuration":.5,"tuplet":{"actual":3,"normal":2},"evidence":"Four printed 3 groups of three beamed eighth notes. The reader initially missed the first group only."},
                          {"number":52,"events":list(range(12)),"duration":1/3,"writtenDuration":.5,"tuplet":{"actual":3,"normal":2},"evidence":"The same four groups of three beamed eighth notes are printed in the final-time phrase."}],
        "unresolved":["The header says 'Intro - Verse - stay in Chorus'. The number of live chorus rounds is not printed. Two repeat passes are a practice default, not a verified band-performance count.",
                      "The bracket over bars 51-53 is not labelled '2.'. Preserve its printed final-time text; do not invent a displayed ending number."],
    },
    "01047393cb6b":{
        "sourceMeasureCount":28,"pagesReviewed":[1],
        "meter":{"numerator":4,"denominator":4,"printed":True,"evidence":"4/4 is visible at the first system."},
        "tempo":{"bpm":90,"printed":True,"text":"BLEUS = 90","evidence":"The top-left header explicitly prints BLEUS = 90."},
        "measures":[
            measure(1,{"repeatStart":True,"text":"UNISONO BLAZERS"},1,1,1,"Forward repeat after 4/4; the unisono annotation is above this introductory system."),
            measure(4,{"repeatEnd":2},1,1,4,"The first four-bar system ends with a backward repeat with two dots."),
            measure(5,{"segno":True},1,2,1,"Segno is printed at the start of the system labelled 5."),
            measure(28,{"dalSegno":"fine","navigationText":"D.S. AL FINE","fine":True,"fineText":"FINE","finalBarline":True},1,7,4,"D.S. AL FINE and FINE are both printed above the last measure; the final boundary is thin/thick."),
        ],"expectedPerformedMeasures":[1,2,3,4,1,2,3,4,*range(5,29),*range(5,29)],
        "unresolved":[],
    },
}

REVIEWS.update({
    "c0e0c49ef303":{
        "sourceMeasureCount":49,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Chorus"},1,1,1,"The opening incomplete bar is part of the printed Chorus; subsequent printed row numbers count it."),
            measure(2,{"segno":True},1,1,2,"The segno is above the start of the first complete F bar, immediately after the opening two-beat bar."),
            measure(33,{"fine":True,"fineText":"Fine","finalBarline":True},1,8,4,"Fine is above the final F bar on the system labelled 30, before Verse 34."),
            measure(34,{"sectionName":"Verse"},1,9,1,"Verse begins at the system labelled 34."),
            measure(37,{"fine":False},1,9,4,"No Fine is printed here. The automatic text projection had placed the preceding system's Fine in this row."),
            measure(49,{"dalSegno":"fine","navigationText":"DS","finalBarline":True},1,12,4,"The last bar of the system labelled 46 prints DS. Its return terminates at the explicit Fine in bar 33."),
        ],
        "unresolved":[],
    },
    "a3c849fc27b6":{
        "sourceMeasureCount":34,"pagesReviewed":[1],
        "measures":[
            measure(5,{"segno":True,"repeatStart":True},1,2,1,"The boxed segno and forward repeat start at printed bar 5."),
            measure(15,{"toCoda":True,"toCodaText":"To Coda"},1,4,3,"To Coda is above the end of the third bar in the row labelled 13."),
            measure(16,{"volta":[1],"repeatEnd":2},1,4,4,"The one-bar first ending, marked 1., closes at the backward repeat."),
            measure(17,{"volta":[2]},1,5,1,"The second ending spans only the triplet bar 17, before the next forward repeat."),
            measure(18,{"repeatStart":True},1,5,2,"A new forward repeat is printed before the whole F in bar 18."),
            measure(28,{"volta":[1]},1,7,3,"The second first-ending bracket starts over the whole F at bar 28."),
            measure(29,{"volta":[1],"repeatEnd":2},1,7,4,"The same first-ending bracket includes triplet bar 29 and its backward repeat."),
            measure(30,{"volta":[2]},1,8,1,"The printed second-ending bracket spans the two-bar row starting 30."),
            measure(31,{"volta":[2],"dalSegno":"coda","navigationText":"D.S. al Coda"},1,8,2,"D.S. al Coda is at the end of the second bar of that second ending."),
            measure(32,{"coda":True,"sectionName":"Coda"},1,9,1,"The boxed coda sign precedes printed bar 32, not a text-derived later bar."),
            measure(34,{"finalBarline":True},1,9,3,"The third and final coda bar ends at the printed thin/thick final boundary."),
        ],"unresolved":[],
    },
    "3adb02578c23":{
        "sourceMeasureCount":49,"pagesReviewed":[1],
        "measures":[
            measure(4,{"finalBarline":True},1,1,4,"The four-bar intro ends with a thin/thick section boundary."),
            measure(5,{"segno":True},1,2,1,"The blue segno is to the left of the row labelled 5."),
            measure(9,{"segno":False},1,3,1,"There is no segno at bar 9; the sign in the large inter-system margin belongs to the preceding row at 5."),
            measure(34,{"toCoda":True,"toCodaText":"To Coda"},1,9,2,"The blue To Coda text ends over bar 34, before the whole-note F bar 35."),
            measure(37,{"repeatStart":True},1,10,1,"The blue forward repeat begins at printed 37."),
            measure(44,{"volta":[1],"repeatEnd":2},1,11,4,"The blue first-ending bracket and backward repeat enclose bar 44."),
            measure(45,{"volta":[2],"dalSegno":"coda","navigationText":"D.S. al Coda"},1,11,5,"The blue second ending is the fifth bar in the row labelled 41; D.S. al Coda applies at its end."),
            measure(46,{"coda":True,"sectionName":"Coda","text":"Sous"},1,12,1,"The blue coda sign, word Coda and Sous instruction precede the bottom row labelled 46."),
            measure(49,{"finalBarline":True},1,12,4,"The coda ends at bar 49 with the final thin/thick boundary."),
        ],"unresolved":[],
    },
    "27c48be6f4e5":{
        "sourceMeasureCount":39,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Intro","text":"Intro trp"},1,1,1,"The first two rows, bars 1-8, are marked Intro trp."),
            measure(9,{"segno":True,"repeatStart":True,"sectionName":"A"},1,3,1,"A), a boxed segno and the forward repeat are printed at bar 9."),
            measure(23,{"toCoda":True,"toCodaText":"To Coda"},1,6,3,"To Coda appears above the third bar in the row labelled 21."),
            measure(24,{"volta":[1],"repeatEnd":2},1,6,4,"The first-ending bracket contains the last bar in that row and ends at the backward repeat."),
            measure(25,{"volta":[2]},1,7,1,"The second-ending bracket starts at the row labelled 25."),
            measure(26,{"volta":[]},1,7,2,"The second-ending bracket ends at the boundary after bar 25. Enlarged source review and the bracket path x121.0-263.7 confirm no ending number applies to bar 26."),
            measure(27,{"volta":[]},1,7,3,"Bar 27 continues normally after the one-bar second ending 25."),
            measure(30,{"text":"Up tempo door trompet"},1,8,3,"The tempo/performer instruction is above the start of the densely written trumpet passage."),
            measure(33,{"dalSegno":"coda","navigationText":"D.S. al Coda"},1,8,6,"The D.S. al Coda instruction is over the final bar of the row labelled 28."),
            measure(34,{"coda":True,"sectionName":"Coda","text":"ad lib cornet"},1,9,1,"A boxed coda sign and Coda) label begin the final row at 34; ad lib cornet follows the opening cadence."),
        ],"unresolved":["The printed layout header lists several performance sections and two speeds, but gives no numeric tempo change for the trumpet up-tempo passage. Preserve the words; do not invent a BPM."],
    },
    "08c33df9a9c3":{
        "sourceMeasureCount":48,"pagesReviewed":[1],
        "measures":[
            measure(1,{"repeatStart":True},1,1,1,"A forward repeat is printed after the first 4/4 signature."),
            measure(7,{"volta":[1]},1,2,3,"The first-ending bracket begins at the whole Bb in bar 7."),
            measure(8,{"volta":[1],"repeatEnd":2},1,2,4,"The first ending includes the whole-bar rest 8 and closes at the repeat."),
            measure(9,{"volta":[2]},1,2,5,"The second ending starts at the whole Bb after that repeat."),
            measure(10,{"volta":[2]},1,2,6,"The second ending continues through the last bar of the six-bar row."),
            measure(26,{"fine":True,"fineText":"Fine"},1,6,4,"The only standalone Fine is above the final whole-bar rest of the row labelled 23."),
            measure(27,{"repeatStart":True},1,7,1,"A new forward repeat starts at 27."),
            measure(34,{"volta":[1],"repeatEnd":2},1,8,4,"The one-bar first ending starts with a whole-bar rest and closes with a backward repeat."),
            measure(35,{"volta":[2]},1,8,5,"The 2. bracket is the final bar of the five-bar row labelled 31."),
            measure(36,{"repeatStart":True},1,9,1,"The next forward repeat starts at 36."),
            measure(39,{"volta":[1],"repeatEnd":2},1,9,4,"The 1. bracket encloses the F#dim ending and its backward repeat."),
            measure(40,{"volta":[2]},1,9,5,"The 2. bracket is the final bar of the row labelled 36."),
            measure(48,{"daCapo":"fine","navigationText":"D.C. al Fine","fine":False,"finalBarline":True},1,11,4,"The last bar prints D.C. al Fine only. Its word Fine is part of that command, not a second Fine marker at 48."),
        ],"unresolved":[],
    },
})

REVIEWS.update({
    "bc530e5dd54f":{
        "sourceMeasureCount":51,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"A"},1,1,1,"A) labels the first system."),
            measure(28,{"toCoda":True,"toCodaText":"To Coda"},1,7,4,"To Coda is over the end of bar 28 in the row labelled 25."),
            measure(33,{"repeatStart":True},1,9,1,"The only forward repeat is at bar 33."),
            measure(37,{"sectionName":"B"},1,10,1,"B) labels the row beginning 37."),
            measure(44,{"repeatEnd":2},1,11,4,"The backward repeat at 44 returns to 33, not to the beginning of A."),
            measure(45,{"coda":True,"sectionName":"Coda"},1,12,1,"The boxed coda sign precedes the seven-bar row labelled 45."),
            measure(51,{"finalBarline":True},1,12,7,"The coda contains seven bars, 45-51: the last whole F follows the two-half-note C7 bar. It ends at the final thin/thick boundary."),
        ],"unresolved":["To Coda at 28 lies outside the only written repeat, 33-44. No D.C./D.S. or other return from B to A is printed. The intended final-time route cannot be inferred as an exact played order without an explicit editorial choice."],
    },
    "228037c0dac2":{
        "sourceMeasureCount":48,"pagesReviewed":[1],
        "measures":[
            measure(13,{"repeatStart":True},1,4,1,"The forward repeat is at 13."),
            measure(44,{"repeatEnd":2,"toCoda":True,"toCodaText":"Last time to coda"},1,11,4,"Last time to coda is printed over the final bar of the row labelled 41, which closes the repeat."),
            measure(45,{"coda":True,"sectionName":"Coda"},1,12,1,"The boxed coda sign begins the row labelled 45."),
        ],"unresolved":["Last time specifies the final repeat pass but gives no live solo-round count. A two-pass practice setting is an explicit default, not a printed number of choruses."],
    },
    "3ae9303ce1e9":{
        "sourceMeasureCount":34,"pagesReviewed":[1],
        "measures":[
            measure(1,{"repeatStart":True},1,1,1,"Forward repeat follows the first 4/4 signature."),
            measure(30,{"toCoda":True,"toCodaText":"To Coda"},1,8,2,"To Coda is above the last note of the SECOND bar on the row labelled 29, before the whole F at 31."),
            measure(32,{"repeatEnd":2},1,8,4,"The final whole-bar rest on that row closes the repeat."),
            measure(33,{"coda":True,"sectionName":"Coda"},1,9,1,"The boxed coda sign starts the final two-bar row labelled 33."),
            measure(34,{"finalBarline":True},1,9,2,"The last coda bar ends with a thin/thick final boundary."),
        ],"unresolved":[],
    },
    "8e1d00a4c8c3":{
        "sourceMeasureCount":37,"pagesReviewed":[1],
        "measures":[
            measure(2,{"repeatStart":True},1,1,2,"Forward repeat starts after the introductory rest/pickup bar 1."),
            measure(33,{"repeatEnd":2,"toCoda":True,"toCodaText":"To Coda"},1,8,4,"To Coda is over the whole Eb of bar 33, at the backward repeat ending the row labelled 30."),
            measure(34,{"coda":True,"sectionName":"Coda","text":"Laatste maal + coda"},1,9,1,"The boxed coda sign and Last time instruction start the final four-bar row labelled 34."),
            measure(37,{"finalBarline":True},1,9,4,"The last coda bar ends with the final thin/thick boundary."),
        ],"unresolved":[],
    },
    "8b4662d7dd58":{
        "sourceMeasureCount":28,"pagesReviewed":[1],
        "measures":[
            measure(1,{"repeatStart":True},1,1,1,"A forward repeat is printed after the initial 4/4."),
            measure(8,{"volta":[1],"repeatEnd":2},1,2,4,"The 1. bracket encloses bar 8 and its backward repeat."),
            measure(9,{"volta":[2]},1,2,5,"The 2. bracket encloses the last bar in the row labelled 5."),
            measure(24,{"toCoda":True,"toCodaText":"TO CODA"},1,6,3,"TO CODA is above the final F of bar 24, before the whole-note F bar 25."),
            measure(25,{"finalBarline":True},1,6,4,"The written chorus closes at 25 with a thin/thick section boundary, but no backward repeat dots are present."),
            measure(26,{"coda":True,"sectionName":"Coda","text":"Fermata op de derde tel"},1,7,1,"A coda sign begins the final row at 26. A fermata is printed over the Bb quarter note on beat 3."),
            measure(28,{"finalBarline":True},1,7,3,"The coda has three bars, 26-28. The whole F in its third bar ends at the final thin/thick boundary."),
        ],"unresolved":["To Coda at 24 is outside the only closed repeat, 1-8, and no D.C./D.S. return is printed. The written material repeats the opening theme at 18-25; a direct final-time jump from 24 to 26 is musically plausible but would be an explicit first-visit/editorial route choice."],
    },
})

REVIEWS.update({
    "87d8b51a8c9d":{
        "sourceMeasureCount":75,"pagesReviewed":[1,2],
        "printedFormText":"Intro; AA B AA; Interlude; CC; CC swingend; + Coda",
        "measures":[
            measure(1,{"sectionName":"Intro"},1,1,1,"Intro labels the initial four-bar system."),
            measure(5,{"sectionName":"A","segno":True,"segnoId":"A","repeatStart":True},1,2,1,"A), a boxed segno and a forward repeat start at printed bar 5."),
            *[measure(number,{"volta":[1]},1,4 if number==16 else 5,4 if number==16 else number-16,"The first-ending bracket starts at 16 and continues to the backward repeat at 20.")for number in range(16,20)],
            measure(20,{"volta":[1],"repeatEnd":2,"repeatAfterJump":True},1,5,4,"The first ending closes at 20. The printed AA B AA form requires the A repeat again on the D.S. return."),
            measure(21,{"volta":[2]},1,6,1,"The 2. bracket is above the first bar in the five-bar row labelled 21."),
            measure(24,{"toCoda":True,"toCodaId":"interlude","toCodaText":"To Interlude"},1,6,4,"The words To Interlude are above the whole F bar 24, before pickup bar 25."),
            measure(26,{"sectionName":"B"},1,7,1,"B) labels the row beginning 26."),
            measure(37,{"dalSegno":"coda","dalSegnoId":"A","navigationText":"DS to interlude"},1,9,4,"The last bar of the row labelled 34 explicitly says DS to interlude."),
            measure(38,{"coda":True,"codaId":"interlude","sectionName":"Interlude"},1,10,1,"The first of TWO genuine boxed coda signs begins the Interlude at 38."),
            measure(43,{"repeatStart":True,"sectionName":"C"},2,1,1,"C) and a forward repeat begin at 43 on page 2."),
            *[measure(number,{"volta":[1]},2,3 if number==54 else 4,4 if number==54 else number-54,"The C first-ending bracket starts at 54 and spans through 58.")for number in range(54,58)],
            measure(58,{"volta":[1],"repeatEnd":2,"repeatAfterJump":True},2,4,4,"The printed C first ending ends with a backward repeat at 58."),
            measure(59,{"volta":[2]},2,5,1,"The C second-ending bracket is above the first bar of the row labelled 59."),
            measure(62,{"toCoda":True,"toCodaId":"outro","toCodaText":"To Coda"},2,5,4,"To Coda is above whole Bb at 62, before rest bar 63."),
            measure(63,{"repeatEnd":2,"text":"Herhaal C met herhaling dan coda"},2,5,5,"The last bar explicitly closes another repeat and says to repeat C WITH its written repeat, then take coda."),
            measure(64,{"coda":True,"codaId":"outro","sectionName":"Coda"},2,6,1,"The second genuine boxed coda sign is at the row labelled 64."),
            measure(75,{"finalBarline":True},2,8,3,"The last of the three bars on the final row labelled 73 ends the piece."),
        ],
        "proposedExplicitPerformanceOrder":[*range(1,5),*range(5,21),*range(5,16),*range(21,26),*range(26,38),
                                            *range(5,21),*range(5,16),*range(21,25),*range(38,43),
                                            *range(43,59),*range(43,54),*range(59,64),
                                            *range(43,59),*range(43,54),*range(59,63),*range(64,76)],
        "unresolved":["There are two distinct printed coda destinations: Interlude 38 and final Coda 64. They must not be collapsed to one target.",
                      "The backward repeat at 63 returns to C at 43 while retaining the inner C repeat at 58. A single boolean repeatStart at 43 cannot express both starts without an explicit block or performance-order representation.",
                      "The header and words Herhaal C met herhaling dan coda define an outer C reprise and a later swinging C reprise. A simple one-return/one-coda playback route is insufficient.",
                      "The proposed explicit order is a source-derived performance proposal for independent checking; it is not silently substituted into the native model."],
    },
})

REVIEWS.update({
    "71cbd8a549dc":{
        "sourceMeasureCount":30,"pagesReviewed":[1],
        "meter":{"numerator":2,"denominator":4,"printed":True,"evidence":"The first signature explicitly reads 2/4. The opening pair of sixteenth notes is an incomplete opening bar."},
        "measures":[
            measure(1,{"sectionName":"A"},1,1,1,"A) is printed beside the opening incomplete bar."),
            measure(2,{"segno":True},1,1,2,"The boxed segno precedes the first full F bar immediately after the opening pickup."),
            measure(22,{"repeatStart":True,"sectionName":"B"},1,6,1,"B) and the forward repeat appear at the row labelled 22."),
            measure(29,{"volta":[1],"repeatEnd":2},1,7,4,"The 1. ending contains the dotted F and last eighth note before the backward repeat."),
            measure(30,{"volta":[2],"fine":True,"fineText":"Fine","dalSegno":"fine","navigationText":"D.S. al Fine"},1,7,5,"The short 2. ending explicitly has both D.S. al Fine and the separate word Fine."),
        ],"unresolved":[],
    },
    "72333a8e85e2":{
        "sourceMeasureCount":43,"pagesReviewed":[1],
        "measures":[
            measure(1,{"repeatStart":True},1,1,1,"The first forward repeat follows the 4/4 signature."),
            measure(32,{"volta":[1],"repeatEnd":2,"toCoda":True,"toCodaText":"To Coda","repeatAfterJump":True},1,8,4,"The printed To Coda lies INSIDE the one-bar first ending 32. On the D.C. return that ending must be visited; enabling the return pass for this repeat admits the printed jump before an actual extra repeat occurs."),
            measure(33,{"volta":[2]},1,8,5,"The second ending is the fifth bar in the row labelled 29."),
            measure(34,{"repeatStart":True},1,9,1,"The Ab minor section starts at a forward repeat at 34."),
            measure(41,{"repeatEnd":2,"daCapo":"coda","navigationText":"D.C. al Coda"},1,10,4,"The D.C. al Coda instruction is above the fourth and final bar of the row labelled 38, which also closes the repeat."),
            measure(42,{"coda":True,"sectionName":"Coda"},1,11,1,"The boxed coda sign precedes the final two-bar row labelled 42."),
            measure(43,{"finalBarline":True},1,11,2,"The coda's second bar ends at the final thin/thick boundary."),
        ],
        "unresolved":["D.C. and a backward repeat share bar 41. Playback completes the written repeat before taking the one D.C. command; the score gives no live solo-round count.",
                      "repeatAfterJump=true at 32 is an explicit source-derived route resolution: otherwise skipping first endings after D.C. would make the printed To Coda unreachable. This is not an extra printed instruction."],
    },
    "73a2654bcb3b":{
        "sourceMeasureCount":40,"pagesReviewed":[1],
        "tempo":{"bpm":160,"printed":True,"text":"A TEMPO 160","evidence":"The upper-right header prints A TEMPO 160."},
        "measures":[
            measure(4,{"finalBarline":True},1,1,4,"The four-bar introduction ends with a thin/thick section boundary."),
            measure(5,{"segno":True,"repeatStart":True},1,2,1,"A large segno and forward repeat are at the system labelled 5."),
            measure(33,{"toCoda":True,"toCodaText":"TO CODA"},1,9,1,"TO CODA is above the end of the FIRST bar in the row labelled 33."),
            measure(36,{"repeatEnd":2,"dalSegno":"coda","navigationText":"D.S. AL CODA"},1,9,4,"D.S. AL CODA is above the final whole F bar, which also has the backward repeat."),
            measure(37,{"coda":True,"sectionName":"Coda"},1,10,1,"The coda sign begins the bottom row labelled 37."),
            measure(40,{"finalBarline":True},1,10,4,"The coda ends with a whole-bar rest and a final thin/thick boundary."),
        ],"unresolved":["D.S. and the backward repeat share bar 36. Playback completes the printed repeat before taking one D.S. jump. An exact number of live chorus rounds is not printed."],
    },
    "c1516a787727":{
        "sourceMeasureCount":37,"pagesReviewed":[1],
        "measures":[
            measure(2,{"segno":True,"repeatStart":True},1,1,2,"The boxed segno and forward repeat begin after the opening pickup bar."),
            measure(16,{"volta":[1]},1,4,3,"The first first-ending bracket starts over bar 16 in the row labelled 14."),
            measure(17,{"volta":[1],"repeatEnd":2},1,4,4,"The first ending continues through bar 17 and closes at a backward repeat."),
            measure(18,{"volta":[2]},1,5,1,"The 2. bracket spans the first bar of the two-bar row labelled 18."),
            measure(20,{"repeatStart":True},1,6,1,"The following C7 section starts at the forward repeat at bar 20."),
            measure(34,{"volta":[1]},1,9,3,"The final first-ending bracket starts at G7 in the third bar of the row labelled 32."),
            measure(35,{"volta":[1],"repeatEnd":2,"fine":True,"fineText":"Fine","repeatAfterJump":True},1,9,4,"Standalone Fine lies INSIDE the first ending, above the F whole note before its backward repeat. The D.S. return must visit this ending and stop here."),
            measure(36,{"volta":[2]},1,9,5,"The 2. bracket covers G7 in the fifth bar of the same row."),
            measure(37,{"dalSegno":"fine","navigationText":"D.S. al Fine","fine":False},1,9,6,"D.S. al Fine is over the last bar. The word Fine is part of the return command here, not a second stop marker."),
        ],"unresolved":["repeatAfterJump=true at 35 explicitly resolves the printed Fine inside the first ending. The return stops at Fine before an actual repeat-back, preserving the printed route without silently dropping Fine."],
    },
    "1f8d28ff5a3a":{
        "sourceMeasureCount":101,"pagesReviewed":[1,2],
        "measures":[
            measure(1,{"repeatStart":True,"sectionName":"A"},1,1,1,"A) and a forward repeat follow the initial 4/4."),
            measure(15,{"toCoda":True,"toCodaText":"TO CODA"},1,4,3,"TO CODA is above the end of the third bar in the row labelled 13."),
            measure(16,{"volta":[1,2],"repeatEnd":2},1,4,4,"The ending explicitly reads 1.2. and applies to the final bar of the A section."),
            measure(17,{"repeatStart":True,"sectionName":"B"},1,5,1,"B) and a forward repeat start at 17."),
            measure(29,{"coda":False,"text":"COLLECTIEF"},1,8,1,"The row labelled 29 starts with COLLECTIEF. The coda sign is below this row and belongs to the next system, not bar 29."),
            measure(32,{"repeatEnd":2,"daCapo":"coda","navigationText":"D.C. AL CODA"},1,8,4,"The fourth bar on the row labelled 29 carries D.C. AL CODA and the backward repeat."),
            measure(33,{"coda":True,"sectionName":"Coda"},1,9,1,"The coda sign is before the unlabelled system immediately following bar 32."),
            measure(34,{"repeatStart":True,"sectionName":"C"},1,9,2,"The mid-system key change to Bb introduces C immediately after coda bar 33; its signature strip is not an empty bar."),
            measure(40,{"volta":[1]},1,10,3,"The C first-ending bracket covers the third bar of the bottom row."),
            measure(41,{"volta":[1],"repeatEnd":2,"repeatAfterJump":True},1,10,4,"The same bracket closes at the backward repeat. This newly encountered C repeat remains active after the earlier A D.C./coda route."),
            measure(42,{"volta":[2]},1,10,5,"The C second ending starts in the fifth bottom-row bar."),
            measure(43,{"volta":[2]},1,10,6,"The C second-ending bracket continues through the final bottom-row bar."),
            measure(44,{"sectionName":"D","text":"BAS EN GITAAR NIET MEESPELEN; RUSTEN DOOR DMS GESPEELD"},2,1,1,"D starts on page2 with an explicit instruction that bass and guitar do not play; the retained source melody is a reading/guide part."),
            measure(88,{"repeatStart":True,"sectionName":"E"},2,5,1,"After expanded rests56-71 and72-86 plus final pickup87, the E forward repeat begins at88."),
            *[measure(n,{"volta":[1]},2,6,n-91,"The E first-ending bracket spans the complete four-bar system.")for n in range(92,95)],
            measure(95,{"volta":[1],"repeatEnd":2,"repeatAfterJump":True},2,6,4,"The E first ending closes at the fourth bar of its row. This newly encountered repeat also remains active after the earlier D.C./coda."),
            *[measure(n,{"volta":[2]},2,7,n-95,"The E second-ending bracket spans the six final bars96-101.")for n in range(96,102)],
        ],
        "locationEvidence":[
            {"page":1,"system":9,"afterBarInSystem":1,"kind":"key-and-section-change","text":"C)","note":"After the first coda bar the key changes to Bb and the C section opens a forward repeat. A key-signature-only strip must not become an empty musical measure."},
            {"page":2,"system":1,"kind":"instruction","text":"D) BAS EN GITAAR NIET MEESPELEN; RUSTEN DOOR DMS GESPEELD","note":"The source explicitly says bass and guitar do not play this D section; preserve this performance instruction."},
            {"page":2,"system":4,"barInSystem":1,"kind":"multi-measure-rest","count":16,"text":"Solo's op C)","note":"The number 16 is printed above the first compressed rest."},
            {"page":2,"system":4,"barInSystem":2,"kind":"multi-measure-rest","count":15,"note":"The number 15 is printed above the second compressed rest."},
            {"page":2,"system":4,"barInSystem":3,"kind":"instruction","text":"LAATSTE MAAT 2E SOLO","note":"This final actual bar follows the 16- and 15-bar compressed rests."},
            {"page":2,"system":5,"barInSystem":1,"kind":"section-and-repeat","text":"E)","note":"The final E section starts with a forward repeat. First and second endings follow on systems 6 and 7."},
        ],
        "unresolved":["The source includes 16- and 15-measure compressed rests. The repaired grid expands them to56-71 and72-86;101 actual written measures correspond to72 graphical rectangles.",
                      "The C/E repeats occur after the A D.C./coda return. Explicit repeatAfterJump=true preserves these newly encountered written blocks; it is an explicit playback-policy resolution, not an extra printed command.",
                      "The arrangement says bass and guitar do not play the D section; whether the output is melody practice or band accompaniment must remain explicit."],
    },
})


REVIEWS.update({
    "c0e7d89efbca":{
        "sourceMeasureCount":38,"pagesReviewed":[1],
        "measures":[
            measure(26,{"toCoda":True,"toCodaText":"To Coda"},1,7,2,"The To Coda text begins at x316.5pt, before the end boundary x343.2pt of bar 26. It applies to the end of 26, although the text extends into 27."),
            measure(33,{"coda":True,"sectionName":"Coda"},1,9,1,"The coda sign precedes the row labelled 33."),
            measure(38,{"finalBarline":True},1,10,2,"The two-bar final row ends with a thin/thick boundary."),
        ],"unresolved":["The source has no repeat signs, D.C. or D.S. instruction. To Coda 26 implies an unstated return or requires an explicit first-pass editorial choice; do not invent a repeat to make playback look complete."],
    },
    "9b5fe0bbb853":{
        "sourceMeasureCount":26,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Intro","text":"Intro Bas"},1,1,1,"Intro Bas is printed at the start of the two-bar introduction."),
            measure(2,{"text":"Coll."},1,1,2,"Coll. is printed over the collective pickup in the second introductory bar."),
            measure(3,{"repeatStart":True},1,2,1,"The theme starts with a forward repeat at the system labelled 3."),
            measure(15,{"toCoda":True,"toCodaText":"To Coda"},1,5,1,"To Coda is above the end of the first bar of the row labelled 15."),
            measure(18,{"repeatEnd":2},1,5,4,"The fourth bar in the row labelled 15 closes at a backward repeat."),
            measure(19,{"coda":True,"sectionName":"Coda"},1,6,1,"The coda sign precedes the system labelled 19."),
            measure(26,{"repeatEnd":False,"finalBarline":True},1,7,4,"The last measure ends with a final thin/thick line. Enlarged review shows the three dots before it are augmentation dots belonging to a chord, not a repeat-dot pair."),
        ],"unresolved":[],
    },
    "8031da7eb795":{
        "sourceMeasureCount":39,"pagesReviewed":[1],
        "measures":[
            measure(31,{"toCoda":True,"toCodaText":"To Coda"},1,8,3,"To Coda is above the third bar of the system labelled 29, at the end of bar 31."),
            measure(33,{"coda":True,"sectionName":"Coda"},1,9,1,"The coda sign starts the system labelled 33."),
            measure(39,{"finalBarline":True},1,10,3,"The final row ends after its third bar, at a thin/thick boundary."),
        ],"unresolved":["There are no printed repeat signs or D.C./D.S. return commands. The written To Coda needs an unstated return or an explicit first-pass route choice; preserve the source marks without inventing a repeat."],
    },
    "06a61bcb13b2":{
        "sourceMeasureCount":32,"pagesReviewed":[1],
        "measures":[
            measure(2,{"repeatStart":True},1,1,2,"The forward repeat follows the one-note opening pickup bar."),
            *[measure(n,{"volta":[1]},1,2,n-5,"The first ending starts at 7 and spans bars 7-9.")for n in [7,8]],
            measure(9,{"volta":[1],"repeatEnd":2},1,2,4,"The first-ending bracket closes after the final bar of the row labelled 6."),
            measure(10,{"volta":[2]},1,3,1,"The second-ending bracket spans bar 10 only; its source path ends at x254.48pt, matching the boundary after 10."),
            measure(13,{"repeatStart":True},1,4,1,"The Cm section starts at a forward repeat at 13."),
            measure(20,{"volta":[1],"repeatEnd":2},1,5,4,"The first-ending bracket spans the whole Cm bar 20 and closes at the repeat."),
            measure(21,{"volta":[2]},1,5,5,"The second ending is the fifth bar in the row labelled 17."),
            measure(22,{"repeatStart":True},1,6,1,"The Eb section opens with a forward repeat at 22."),
            measure(27,{"toCoda":True,"toCodaText":"To Coda"},1,7,2,"To Coda is over the end of the second bar in the row labelled 26."),
            measure(29,{"volta":[1],"repeatEnd":2},1,7,4,"The unnumbered bracket over 29 is paired with the explicitly numbered 2. bracket over 30. Its logical first-ending role is inferred, not a printed numeral."),
            measure(30,{"volta":[2]},1,7,5,"The printed second-ending bracket spans the last bar of the five-bar row labelled 26."),
            measure(31,{"coda":True,"sectionName":"Coda","text":"rit"},1,8,1,"The coda sign and rit instruction start the two-bar final row labelled 31."),
            measure(32,{"finalBarline":True},1,8,2,"The final whole Eb bar closes with a thin/thick boundary."),
        ],"unresolved":["The bracket at 29 has no printed numeral, but its position before the backward repeat and the 2. at 30 identify a logical first ending. Any added numeral in output is an editorial annotation.","The source says To Coda 27 inside the final repeated section; the final repeat pass takes that jump before reaching second ending 30. No live number of additional chorus rounds is printed."],
    },
    "36e4d851a21f":{
        "sourceMeasureCount":48,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Intro","text":"Intro trp"},1,1,1,"Intro trp is printed over the four-bar opening."),
            measure(5,{"repeatStart":True,"sectionName":"A"},1,2,1,"A) and a forward repeat start at 5."),
            measure(16,{"volta":[1],"repeatEnd":2},1,4,4,"The one-bar first ending closes after the whole-bar rest at 16."),
            measure(17,{"volta":[2]},1,4,5,"The second ending is the fifth bar of the row labelled 13."),
            measure(18,{"repeatStart":True,"sectionName":"B"},1,5,1,"B) and a forward repeat appear at 18."),
            measure(29,{"volta":[1],"repeatEnd":2},1,7,4,"The first-ending bracket closes at the fourth bar of the row labelled 26."),
            measure(30,{"volta":[2]},1,7,5,"The second ending is the fifth bar of that row."),
            measure(35,{"repeatStart":True,"sectionName":"C"},1,9,1,"C) and the forward repeat follow the key change to Bb at 35."),
            measure(45,{"volta":[1]},1,11,3,"The first-ending bracket starts at Bb in the third bar of the row labelled 43."),
            measure(46,{"volta":[1],"repeatEnd":2},1,11,4,"A continuation bracket covers the fourth bar and closes at the backward repeat."),
            measure(47,{"volta":[2],"coda":False},1,12,1,"The 2. bracket spans only 47: its path ends at x294.14pt, matching the 47/48 boundary. No coda symbol is drawn."),
            measure(48,{"volta":[],"finalBarline":True},1,12,2,"The final triplet bar follows the one-bar second ending; it is outside its printed bracket."),
        ],"unresolved":["The header says A - B - C - soli C - C + coda, but there is no separate coda sign or To Coda command. Preserve that performance plan as text, and do not invent a coda symbol at 47.","The number of C solo rounds is not printed; a twice-played repeat is only a practice default."],
    },
})


REVIEWS.update({
    "21531516ffdc":{
        "sourceMeasureCount":61,"pagesReviewed":[1,2],
        "measures":[
            measure(1,{"sectionName":"Intro"},1,1,1,"Intro is printed beside the first row."),
            measure(9,{"finalBarline":True},1,2,4,"The four-rest bar closes the introduction with a thin/thick section boundary, without repeat dots."),
            measure(10,{"sectionName":"Verse"},1,3,1,"Verse labels the system starting 10."),
            measure(30,{"repeatStart":True,"sectionName":"Chorus"},2,1,1,"The second page opens at printed 30 with Chorus and a blue forward repeat. The page number 2 must not merge into the printed measure label as 230."),
            measure(61,{"fine":True,"fineText":"Fine","repeatEnd":2},2,8,4,"Fine and a blue backward repeat are above/after the fourth bar of the row labelled 58."),
        ],"unresolved":["Fine at the final backward repeat does not specify a live number of chorus rounds. Twice is a practice default, not a printed band-round count."],
    },
    "5ddfdd03766a":{
        "sourceMeasureCount":45,"pagesReviewed":[1],
        "measures":[
            measure(10,{"repeatStart":True},1,3,1,"A forward repeat is printed at the row labelled 10, after nine opening bars."),
            measure(37,{"toCoda":True,"toCodaText":"To Coda"},1,9,4,"To Coda is above the end of the fourth bar in the row labelled 34."),
            measure(41,{"repeatEnd":2},1,10,4,"The row labelled 38 ends with a backward repeat at 41."),
            measure(42,{"coda":True,"sectionName":"Coda"},1,11,1,"The coda sign starts the final row labelled 42."),
            measure(45,{"finalBarline":True},1,11,4,"The tied half note and half rest close the fourth bar of the final row."),
        ],"unresolved":[],
    },
    "6956453f8b1e":{
        "sourceMeasureCount":38,"pagesReviewed":[1],
        "measures":[
            measure(5,{"repeatStart":True},1,2,1,"The forward repeat opens the theme after four introduction bars."),
            measure(36,{"fine":True,"fineText":"Fine"},1,9,4,"Fine lies over the end of the whole F note, immediately before the first-ending double boundary."),
            measure(37,{"volta":[1]},1,9,5,"The printed 1. bracket starts at the fifth bar of the row labelled 33."),
            measure(38,{"volta":[1],"repeatEnd":2},1,9,6,"The first-ending bracket spans the two final bars and closes at the backward repeat."),
        ],"unresolved":["No explicit second-ending bracket is printed: on the last pass, the first ending 37-38 is skipped and the theme ends at Fine 36."],
    },
    "530da1bd643d":{
        "sourceMeasureCount":44,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Intro","text":"Intro trompet"},1,1,1,"Intro trompet is printed above the opening row."),
            measure(13,{"sectionName":"A"},1,3,1,"The first melody section is explicitly labelled A and printed measure 13."),
            measure(28,{"fine":True,"fineText":"Fine","finalBarline":True},1,6,4,"Fine is above the fourth and final bar of the row labelled 25."),
            measure(29,{"repeatStart":True,"sectionName":"B"},1,7,1,"B and a forward repeat start at the row labelled 29."),
            measure(44,{"repeatEnd":2},1,10,4,"The final bar of the row labelled 41 closes B with a backward repeat."),
        ],
        "locationEvidence":[{"page":1,"system":2,"barInSystem":5,"kind":"multi-measure-rest","count":4,"printedStart":9,"note":"The number 4 is above the compressed whole-rest bar after four ordinary bars 5-8. This graphic bar represents measures 9-12; the next system is correctly printed 13."}],
        "unresolved":["The raw vector grid has 41 graphical rectangles, but there are 44 musical measures because the four-bar compressed rest needs expansion.","The printed header ABB - SOLO B - A fine specifies returning from the solos to A, but does not give the number of B solo rounds. Preserve that plan as a performance instruction; a simple written repeat does not encode the whole live form."],
    },
    "fc231a8ce77c":{
        "sourceMeasureCount":58,"pagesReviewed":[1],
        "measures":[
            measure(1,{"sectionName":"Intro"},1,1,1,"Intro labels the first two systems, eight bars in total."),
            measure(9,{"repeatStart":True,"sectionName":"A"},1,3,1,"A) and a forward repeat open the eight-bar-wide system labelled 9."),
            measure(39,{"volta":[1],"fine":True,"fineText":"fine"},1,7,3,"The first-ending bracket starts at bar 39. The word fine starts at x327.5pt before its ending boundary x345.1pt, so it applies at the end of 39."),
            measure(40,{"volta":[1]},1,7,4,"The first-ending bracket continues over bar 40."),
            measure(41,{"volta":[1],"repeatEnd":2},1,7,5,"The first-ending bracket closes with a backward repeat at bar 41."),
            measure(42,{"volta":[2]},1,7,6,"The printed 2. bracket covers the final bar of the six-bar row labelled 37."),
            measure(43,{"sectionName":"B"},1,8,1,"B) starts at 43, with no printed repeat or D.S./D.C. command."),
            measure(58,{"finalBarline":True},1,11,4,"The last B bar ends with a thin/thick boundary, without repeat dots."),
        ],
        "unresolved":["The header Intro A-A-B than only A describes the return from B to A and the stop at fine 39, but no D.S./D.C. glyph is printed. Preserve the header and do not invent a printed return command.","A source-derived complete performance order would require an explicit header-derived route: 1-8, 9-41, 9-38,42, 43-58, 9-39. It is not silently applied here."],
    },
    "ad1dd96c99f5":{
        "sourceMeasureCount":65,"pagesReviewed":[1,2],
        "measures":[
            measure(64,{"fine":True,"fineText":"Fine"},2,8,3,"Fine is over the end of the third bar of the row labelled 62. Its text x367.6-389.5pt is before the bar 64/65 boundary x397.8pt."),
            measure(65,{"fine":False,"finalBarline":True},2,8,4,"The final rest/pickup bar follows Fine and closes at a thin/thick boundary. Fine does not belong to this last bar."),
        ],"unresolved":["There are no printed repeat signs or D.C./D.S. commands. The intended return/stop implied by Fine 64 is unstated, and bar 65 is still written after Fine. Preserve both facts without inventing a return."],
    },
    "4a5a0b16f06c":{
        "sourceMeasureCount":48,"pagesReviewed":[1],
        "measures":[
            measure(16,{"finalBarline":True},1,4,4,"The opening sixteen bars finish at a thin/thick section boundary with no repeat dots."),
            measure(17,{"repeatStart":True},1,5,1,"The theme starts at 17 with a forward repeat."),
            measure(48,{"fine":True,"fineText":"Fine","repeatEnd":2},1,12,4,"Fine labels the final measure, followed by a backward repeat."),
        ],"unresolved":["Fine at the final backward repeat leaves the number of live chorus rounds unspecified; twice is a practice default."],
    },
    "d283db0e6110":{
        "sourceMeasureCount":48,"pagesReviewed":[1],
        "measures":[
            measure(16,{"finalBarline":True,"daCapo":False},1,4,4,"The letters D and C7 in the introduction are chord symbols, not a D.C. command. The introduction ends at a thin/thick boundary."),
            measure(17,{"repeatStart":True},1,5,1,"A forward repeat starts at 17."),
            measure(48,{"repeatEnd":2},1,12,4,"The last bar closes at a backward repeat."),
        ],"unresolved":[],
    },
})


def main():
    base_ids=set(REVIEWS)
    reviewed_path=ROOT/'test-results/a4-batch/volta-review/reviewed.json'
    if reviewed_path.exists():
        reviewed=json.loads(reviewed_path.read_text(encoding='utf8'))
        for sha,content in reviewed.items():
            if sha in REVIEWS:raise ValueError(f'Duplicate hand review {sha}')
            audit=json.loads((ROOT/'test-results/a4-batch'/content.get('auditDirectory','vector')/sha/'audit.json').read_text(encoding='utf8'))
            measures=[]
            for first,last,numbers in content.get('spans',[]):
                for number in range(first,last+1):
                    source_bar=audit['measures'][number-1]
                    slot=sum(1 for bar in audit['measures'][:number]if bar['page']==source_bar['page']and bar['system']==source_bar['system'])
                    item=measure(number,{'volta':numbers},source_bar['page'],source_bar['system'],slot,
                                 f'Individually reviewed original bracket and printed {",".join(map(str,numbers))}. ending; exact span {first}-{last}. '+('The original full source page was inspected directly; see the per-source review image.'if content.get('fullPageReview')else'Source geometry is recorded in volta-review/proposals.json and the per-source review image.'))
                    if source_bar.get('printedLabel'):item['printedLabel']=str(source_bar['printedLabel'])
                    measures.append(item)
            for number in content.get('clear',[]):
                source_bar=audit['measures'][number-1]
                slot=sum(1 for bar in audit['measures'][:number]if bar['page']==source_bar['page']and bar['system']==source_bar['system'])
                measures.append(measure(number,{'volta':[]},source_bar['page'],source_bar['system'],slot,'The printed bracket ends before this bar; clear any inferred continuation beyond its actual source span.'))
            texts={literal['from']:literal['text']for literal in content.get('literalEndings',[])}
            texts.update({int(number):text for number,text in content.get('text',{}).items()})
            for number,text in texts.items():
                item=next((item for item in measures if item['number']==number),None)
                if item is None:
                    source_bar=audit['measures'][number-1]
                    slot=sum(1 for bar in audit['measures'][:number]if bar['page']==source_bar['page']and bar['system']==source_bar['system'])
                    item=measure(number,{},source_bar['page'],source_bar['system'],slot,'Literal wording read directly from the original unnumbered bracket or source instruction; do not replace it with an invented ending number.')
                    measures.append(item)
                item['marks']['text']=text
            REVIEWS[sha]={"sourceMeasureCount":len(audit['measures']),"pagesReviewed":list(range(1,len(audit['pages'])+1)),
                          "measures":measures,"unresolved":content.get('unresolved',[]),
                          "voltaReviewImage":str(ROOT/'test-results/a4-batch/volta-review'/(sha+'.png')),
                          **({'tempo':content['tempo']}if content.get('tempo')else{}),
                          **({'literalEndings':content['literalEndings']}if content.get('literalEndings')else{})}
    records={}
    for key,review in REVIEWS.items():
        source=SOURCES[key]
        records[key]={"name":source["name"],"sourceSha256":source["sha256"],
                      "reviewMethod":"Individual original 120dpi pages, with enlarged source context for glyphs and barlines. Not based on recognized output.",
                      "pageImages":[page["render"]for page in source["pages"]],**review,
                      "repeatAfterJumpPolicy":"Unless a printed instruction says otherwise, do not retake written repeats following D.C./D.S.; MusicXML explicitly exports after-jump=no. The MusicXML reference defines the attribute but does not establish an absent-attribute default."}
    target=ROOT/"test-results/a4-batch/source-form-overrides.json"
    target.write_text(json.dumps({sha:entry for sha,entry in records.items()if sha in base_ids},ensure_ascii=False,indent=2),encoding="utf8")
    extra=ROOT/'test-results/a4-batch/additional-volta-reviews.json'
    extra.write_text(json.dumps({sha:entry for sha,entry in records.items()if sha not in base_ids},ensure_ascii=False,indent=2),encoding='utf8')
    print(f"Wrote {len(base_ids)} source form reviews and {len(records)-len(base_ids)} additional volta reviews")


if __name__=="__main__":main()
