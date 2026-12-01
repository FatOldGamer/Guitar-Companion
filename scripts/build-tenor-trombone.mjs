import {buildIowaBrass} from './lib/build-iowa-brass.mjs';

await buildIowaBrass({
  name:'GC Tenor Trombone',
  preset:{id:'sustain',program:57,name:'GC Tenor Trombone',limits:[45,96,127],loop:true,release:.040},
  cache:'tenor-trombone',
  samplePrefix:'GCtrb',
  archiveFolder:'tenortrombone',
  archives:[
    ['TenorTrombone.pp.zip','9d34ce72f96dfbaffd02775e07419e282fc905cf5f311ac01b9766715a936efd'],
    ['TenorTrombone.mf.zip','c722cfdf8ec3fcb14db7a89a16ef8b282b151aa92992845877c77f9c7a11c75d'],
    ['TenorTrombone.ff.zip','cca2b5ff93cf535d53bbecb6ab4780762240adb1a44dfcda5f62a955162c3d74'],
  ],
  expectedCount:99,
  attackSearchMs:120,
  // The E3 medium/strong takes settle slowly. The soft E-flat 4 starts sharp.
  unstableAttackMs:new Map([['52:2',180],['52:3',135],['63:1',40]]),
  recording:'July 27, 1997, anechoic chamber, Neumann KM 84, mono',
  comment:'Single standard tenor trombone, University of Iowa, July 27, 1997.',
  catalog:'MIStenortrombone.html',
});
