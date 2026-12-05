import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';

// Packaged acceptance tests must never import the developer's checkout. This
// small Node bundle contains the same readers and pure clocks used by the
// development acceptance suite; it does not add code to the product renderer.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const outfile=path.join(root,'tests','feedback-024-runtime.cjs');
const result=await build({
  absWorkingDir:root,
  stdin:{contents:`export {COMPOSITION_GROUPS,COMPOSITION_TOOLS} from './src/composition-tools.mjs';
export {HARMONY_GROUPS,HARMONY_TOOLS} from './src/harmony-tools.mjs';
export {parseHarmonyChord,scaleFamily} from './src/harmony-theory.mjs';
export {arrangeScore} from './src/arrangement.mjs';
export {verifyScore} from './src/project.mjs';
export {parseMusicXml,parseMidi} from './src/sources.mjs';
export {Midi} from '@tonejs/midi';
export {projectBytes,parseProject} from './src/project.mjs';
export {createPartsWorkspace,standalonePartProject} from './src/parts-workspace.mjs';
export {instrumentDefinition} from './src/instruments.mjs';
export {planPractice,practicePosition,performedScoreTiming} from './src/practice.mjs';
export {scoreTempoPoints,tempoAt,tempoSeconds,tempoBeatAtSeconds,expandTempoMap} from './src/tempo-model.mjs';`,resolveDir:root,sourcefile:'feedback-024-runtime-entry.mjs'},
  outfile,bundle:true,platform:'node',format:'cjs',target:'node22',treeShaking:true,
  // These optional readers/audio engines are not used by this entry point.
  // Their imports must be removed by tree shaking, checked below.
  external:['@coderline/alphatab','fflate','spessasynth_lib'],
  metafile:true,logLevel:'silent',legalComments:'none',
});
const output=Object.values(result.metafile.outputs).find(output=>output.entryPoint);
assert.ok(output,'The acceptance runtime has one bundled entry point.');
assert.deepEqual(output.imports,[],'The acceptance runtime must be self-contained, including its XML parser.');
const runtime=createRequire(import.meta.url)(outfile);
for(const name of ['parseMusicXml','parseMidi','Midi','projectBytes','planPractice','practicePosition','scoreTempoPoints','tempoAt','tempoSeconds','tempoBeatAtSeconds','expandTempoMap'])assert.equal(typeof runtime[name],'function',name);
const fixture={title:'Runtime self-check',tempo:60,tempoMap:[{beat:4,bpm:120,transition:'linear'}],
  measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),
  parts:[{id:'g',name:'Guitar',instrument:'guitar',notes:[{beat:0,duration:1,midi:64},{beat:4,duration:1,midi:67}],chords:[]}]};
const plan=runtime.planPractice(fixture,{lastMeasure:2,tempoPercent:80,countInBars:1});
assert.ok(Math.abs(plan.duration-(4*Math.log(2)+2)/.8)<1e-9);
assert.equal(plan.countInDuration,5);assert.equal(runtime.practicePosition(plan,-5).countIn,true);
assert.equal(JSON.parse(new TextDecoder().decode(runtime.projectBytes(fixture,'g',{},{}))).kind,'guitarist-companion');
const parsed=await runtime.parseMusicXml(`<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="60"/></direction><note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`);
assert.equal(parsed.parts[0].notes[0].midi,64);assert.equal(parsed.tempo,60);
console.log(`Acceptance runtime built and checked: ${path.relative(root,outfile)} (${(await stat(outfile)).size} bytes; no external imports).`);
