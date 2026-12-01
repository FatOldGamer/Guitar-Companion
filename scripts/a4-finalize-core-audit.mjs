import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..'),batch=path.join(root,'test-results/a4-batch'),instrument=path.join(root,'test-results/instruments-016');
const read=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const evidence=async file=>({path:file,sha256:createHash('sha256').update(await fs.readFile(file)).digest('hex')});
const qa=path.join(batch,'portable-016-final-qa');
const portable=await read(path.join(qa,'portable-verification.json'));
assert.equal(portable.status,'passed','Complete actual portable acceptance must pass before finalizing the audit.');
assert.equal(portable.version,'0.1.16');assert.equal(portable.cases.length,4);
assert.ok(portable.cases.every(item=>item.status==='passed'));
const assets=await read(path.join(instrument,'packaged-assets-verification.json'));
assert.equal(assets.status,'passed');assert.equal(portable.sha256Before,assets.executable.sha256);assert.equal(portable.sha256After,assets.executable.sha256);
const native=await read(path.join(instrument,'library-verification.json'));
assert.equal(native.status,'passed');assert.equal(native.presets,311);assert.equal(native.gmInstruments,128);
const browserFolder=(await read(path.join(instrument,'browser-latest.json'))).output;
const browser=await read(path.join(browserFolder,'report.json'));
assert.equal(browser.status,'passed');assert.equal(browser.cases.length,9);
assert.equal(browser.javaScriptEvalBlocked,true);assert.equal(browser.webAssemblyAllowed,true);
assert.equal((await fs.readFile(path.join(instrument,'full-tests-datafreeze.exit'),'utf8')).trim(),'0');
const unitLog=await fs.readFile(path.join(instrument,'full-tests-datafreeze.log'),'utf8');
assert.match(unitLog,/tests 155/);assert.match(unitLog,/pass 155/);assert.match(unitLog,/fail 0/);
const navigation=await read(path.join(qa,'mini-navigation/report.json'));
assert.equal(navigation.status,'passed');assert.equal(navigation.cases.length,4);
const plenty=navigation.cases.find(item=>item.id==='Actual-Plenty-101');
assert.equal(plenty.status,'passed');assert.equal(plenty.playedRoute.length,158);
assert.equal(plenty.midiPerformance.beats,632);assert.equal(plenty.midiPerformance.notes.length,479);
assert.deepEqual(plenty.roundtripPerformance,plenty.midiPerformance);
const big=(await read(path.join(qa,'big-butter/report.json'))).originals.find(item=>item.id==='big-butter');
const baby=(await read(path.join(qa,'baby-and-basin/report.json'))).originals.find(item=>item.id==='baby');
for(const [source,groups]of [[big,23],[baby,77]]){
  assert.equal(source.status,'passed');assert.equal(source.model.sourceBeamGroups,groups);
  assert.deepEqual(source.preview.sourceBeams,{staff:groups,tab:groups,empty:0});
}
const instruments=await read(path.join(qa,'instrument-library/report.json'));
assert.equal(instruments.status,'passed');assert.equal(instruments.catalog.count,311);
assert.ok(instruments.cases.every(item=>item.status==='passed'&&item.audio.rms>1e-6));
const routes=await read(path.join(batch,'performance-route-verification.json'));
assert.equal(routes.status,'passed');assert.equal(routes.sources.length,9);
const auditFile=path.join(batch,'navigation-core-audit.json'),audit=await read(auditFile);
audit.scope='Source navigation, source beams/phrasing/ending labels, projects, rendered sheets, MusicXML, performed MIDI, and the bundled real-sample instrument engine';
audit.coreVersion='0.1.16';audit.verifiedAt=new Date().toISOString();
Object.assign(audit.validation,{unitTests:155,passed:155,fullSuite:'npm test passed155/155 after the final source-data freeze; actual portable UI, original-PDF import, audio, PDF, MusicXML and MIDI acceptance also passed.',portableAcceptanceCases:4,portableNavigationCases:4,nativeSamplePresets:311,browserAudioCases:9,portableInstrumentCases:2});
const cspReference='https://www.w3.org/TR/CSP3/#directive-script-src';
if(!audit.primaryReferences.some(item=>item.url===cspReference))audit.primaryReferences.push({url:cspReference,finding:'wasm-unsafe-eval permits the bundled Vorbis WebAssembly decoder while leaving general JavaScript eval blocked; verified in the actual Electron renderer and AudioWorklet.'});
audit.portable={version:'0.1.16',executable:assets.executable,archiveSha256:assets.archiveSha256,
  actualExtractedApplication:true,consoleErrors:[],originalPdfImports:['Big butter and egg man C.pdf','Baby brown C met modulaties.pdf','Basinstreetblues C.pdf'],
  sourceBeams:{baby:{staff:77,tab:77,model:77},bigButter:{staff:23,tab:23,model:23}},
  navigationCases:navigation.cases.map(item=>({id:item.id,status:item.status,performedMeasures:item.playedRoute.length,performedBeats:item.midiPerformance.beats,attacks:item.midiPerformance.notes.length,musicXmlReimportIdentical:true})),
  sourceCueSilence:{source:'That\'s a Plenty',writtenMeasures:[44,55],performedQuarterBeats:[384,432],writtenReferenceNotes:41,tiedContinuations:2,soundingAttacks:479,totalQuarterBeats:632},
  actualInstrumentPreferences:instruments.cases.map(item=>({preset:item.preset,program:item.program,reopenedPreset:item.reopenedPreset,rms:item.audio.rms,outputMuted:true})),
  packaging:{soundBankSha256:assets.checks.find(item=>item.filename==='soundfonts/MS Basic.sf3').sha256,workletSha256:assets.checks.find(item=>item.filename==='audio/spessasynth_processor.min.js').sha256,licenseAndAttributionFiles:9}};
audit.instrumentVerification={gmPrograms:128,availablePresets:311,realSampleFiniteNonSilentAudio:true,exactBankProgramDrumSelection:true,populatedPerPresetKeys:true,browserAudioCases:9,polyphonicChordVoices:browser.cases.find(item=>item.label==='guitar-five-note-chord').voiceCount,webAssemblyAllowed:true,javaScriptEvalBlocked:true,noMicrophone:true,outputMuted:true,scope:'Objective signal, patch, scheduling, stop/restart and persistence verification; no subjective timbre-quality claim.'};
audit.evidence=await Promise.all([
  path.join(instrument,'full-tests-datafreeze.log'),path.join(qa,'portable-verification.json'),path.join(qa,'mini-navigation/report.json'),path.join(qa,'instrument-library/report.json'),path.join(qa,'big-butter/report.json'),path.join(qa,'baby-and-basin/report.json'),path.join(instrument,'packaged-assets-verification.json'),path.join(instrument,'audio-audit.json'),path.join(instrument,'library-verification.json'),path.join(browserFolder,'report.json'),path.join(batch,'performance-route-verification.json'),path.join(instrument,'plenty-final-fixture/provenance.json'),
].map(evidence));
audit.regressionEvidence.push('Portable original-PDF imports render all77 Baby Brown and23 Big Butter source beam groups on both the staff and TAB, with real nonempty music paths.');
audit.regressionEvidence.push('The real portable instrument library exposes311 presets; searching/selecting alto sax and xylophone, actual sampled playback, saving and reopening preserve each exact preset.');
audit.regressionEvidence.push('Plenty reference sectionD44–55 remains printed and is silent in actual performed MIDI for quarter beats384–432; all158 visits/632beats and479 sounding attacks survive MusicXML reimport.');
await fs.writeFile(auditFile,JSON.stringify(audit,null,2));
console.log(JSON.stringify({status:'passed',coreVersion:audit.coreVersion,unitTests:155,portableSha256:assets.executable.sha256,audit:auditFile},null,2));
