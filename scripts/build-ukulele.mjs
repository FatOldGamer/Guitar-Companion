import {buildOpenInstruments} from './build-versilian-library.mjs';

await buildOpenInstruments([{
  id:'ukulele-tenor',name:'Tenorukulele · Flight Fireball',patch:'Ukulele 20260811.sfz',
  family:'Tokkelinstrumenten',category:'chordophone',program:24,patchProgram:100,tail:4,
  excitation:'De vingers brengen de vier snaren in trilling. Het langere tenorformaat geeft de klankkast en snaren meer tijd om door te klinken. Een klop op de kast en een gedempte strum hebben afzonderlijke opnamen.',
  aliases:['ukulele','ukelele','tenor uke','Flight Fireball'],
  unpitchedKeys:[47,48],
  techniques:['Getokkelde toon','Klop op de kast · MIDI 47','Gedempte strum · MIDI 48'],
}],{
  repository:'freepats/ukulele1',revision:'86d345f6f7b79a106ace98eca0da19b087786dba',
  name:'Mateusz Dąbrowski · FreePats',author:'Mateusz Dąbrowski',
  url:'https://freepats.zenvoid.org/GuitarFamily/ukulele.html',
  licensePath:'LICENSE.txt',licenseFile:'recordings/FreePats-Ukulele-CC0.txt',
  recording:'Flight Fireball-tenorukulele. De getokkelde tonen komen uit één sessie met dezelfde RØDE Podcaster-microfoon, positie en gain. De gedempte strum is in een afzonderlijke sessie met hetzelfde instrument opgenomen.',
});
