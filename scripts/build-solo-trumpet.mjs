import {buildIowaBrass} from './lib/build-iowa-brass.mjs';

await buildIowaBrass({
  name:'GC Solo Trumpet',
  preset:{id:'sustain',program:56,name:'GC Trumpet Sustain',limits:[45,96,127],loop:true,release:.035},
  cache:'solo-trumpet',
  samplePrefix:'GCtrp',
  archiveFolder:'Bbtrumpet',
  archives:[
    ['Trumpet.novib.pp.zip','ae6207a83d8ba19d03a222a05ad9ed955f36af7a589d9c55eb4dfe1ad86a4a23'],
    ['Trumpet.novib.mf.zip','b34c8c3303994fc6bc1a67b76c00efae8935c850ac1d8d32edafae3e1eb5cc34'],
    ['Trumpet.novib.ff.zip','897b0ccd14f5a17e3d609385a9dbe743e6354f12a5902a75de54387b5805718d'],
  ],
  expectedCount:107,
  // These takes have an unusually long pitch transition before the intended tone.
  unstableAttackMs:new Map([['60:2',40],['63:2',30],['64:2',25],['65:2',35],['87:1',178]]),
  performer:'Aren Van Houzen',
  recording:'Bach 180S37 Stradivarius B-flat trumpet, anechoic chamber',
  comment:'Aren Van Houzen, Bach 180S37 Stradivarius B-flat trumpet.',
  catalog:'MISBbtrumpet.html',
});
