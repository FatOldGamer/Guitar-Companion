'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {attackSample} = require('./playback-sync-app026.cjs');

const scope = '.transport-bar select[name="playbackScope"]';
const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
const digest = value => createHash('sha256').update(value).digest('hex');
const currentPresets=run=>[...new Map(run.presets.map(row=>[row.channel,row])).values()];
const leadPreset=(run,program)=>currentPresets(run).find(row=>row.channel<4&&row.program===program);
const recordedPresetName=/.+/;
const antibesBanks=['alto-sax-eb','classical-nylon-guitar','tenor-trombone','trumpet-bb'];

function soloBrassPresets(run){
  assert.ok(run.banks.includes('trumpet-bb'),'De opname gebruikt de eigen Bes-trompet.');
  assert.ok(run.banks.includes('tenor-trombone'),'De opname gebruikt de eigen tenortrombone.');
  const presets=[leadPreset(run,56),leadPreset(run,57)];
  assert.deepEqual(presets.map(preset=>[preset?.bankMSB,preset?.bankLSB,preset?.program]),[[111,0,56],[111,0,57]]);
  assert.notEqual(presets[0].channel,presets[1].channel);
  const sounding=new Set(run.renderedNotes.map(note=>note.channel));
  assert.ok(currentPresets(run).filter(preset=>sounding.has(preset.channel)&&preset.bankMSB===111&&[56,57].includes(preset.program)).every(preset=>
    presets.some(solo=>preset.bankLSB===solo.bankLSB&&preset.program===solo.program&&preset.channel===solo.channel)),
  'Elke koperpartij gebruikt precies één klank op één kanaal.');
  return presets;
}

function pcmWindow(run,from,to){
  const origin=Math.max(0,Math.floor(from*run.rate)),end=Math.ceil(to*run.rate);
  const signals=Array.from({length:run.blocks[0]?.data.length??6},()=>new Float32Array(end-origin));
  for(const block of run.blocks){
    const first=Math.max(origin,block.frame),last=Math.min(end,block.frame+128);
    if(first>=last)continue;
    block.data.forEach((samples,channel)=>signals[channel].set(samples.slice(first-block.frame,last-block.frame),first-origin));
  }
  return {origin,signals};
}

function clickInMix(reference,mix,start,rate){
  let power=0,aligned=0,background=0;
  for(let i=Math.max(0,start);i<Math.min(reference.length,start+Math.round(rate*.021));i++){
    const click=reference[i]*.55;
    power+=click**2;
    aligned+=click*mix[i];
    background+=(mix[i]-click)**2;
  }
  return {relativeGain:aligned/power,signalToBackgroundDb:10*Math.log10(power/Math.max(1e-10,background))};
}

// A waveform match rejects tiny pre-ringing at the leading edge of a buffer.
// The click's independent audio track can then be compared on the sample grid.
function recordedClickFrame(signal,expected,template,diagnostics){
  const level=template.reduce((energy,sample)=>energy+sample**2,0);
  let bestFrame=expected,bestMatch=-1;
  for(let shift=-6;shift<=6;shift++){
    const from=expected+shift;
    let energy=0,match=0;
    for(const [index,sample] of template.entries()){
      const actual=signal[from+index]??0;
      energy+=actual**2;
      match+=actual*sample;
    }
    const score=energy?match/Math.sqrt(energy*level):0;
    if(score>bestMatch){bestMatch=score;bestFrame=from;}
  }
  if(bestMatch<=.98&&diagnostics){
    diagnostics.push({expected,bestFrame,bestMatch,reference:template,
      actual:Array.from(signal.subarray(expected-64,expected+template.length+64))});
  }
  assert.ok(bestMatch>.98,`De gemeten klik op sample ${expected} bevat de verwachte volle golfvorm (correlatie ${bestMatch}).`);
  return bestFrame;
}

// Separate the new note from the release of a different preceding note.
// Narrow windows around upper harmonics give a usable estimate for the
// Antibes chromatic figures even when two adjacent notes have no silence.
function pitchedAttack(signal,at,rate,midi,{lookBack=.052,lookAhead=.10}={}){
  const half=Math.round(rate*.014),width=2*half+1,step=Math.max(1,Math.round(rate*.002));
  const hz=440*2**((midi-69)/12),kernels=[2,3,4].map(harmonic=>{
    const sine=new Float32Array(width),cosine=new Float32Array(width);
    for(let j=0;j<width;j++){
      const angle=j*2*Math.PI*hz*harmonic/rate,weight=.5-.5*Math.cos(j*2*Math.PI/(width-1));
      sine[j]=Math.sin(angle)*weight;
      cosine[j]=Math.cos(angle)*weight;
    }
    return {sine,cosine};
  });
  const trail=[];
  for(let center=at-Math.round(rate*lookBack);center<=at+Math.round(rate*lookAhead);center+=step){
    let power=0;
    for(const {sine,cosine} of kernels){
      let a=0,b=0;
      for(let j=0;j<width;j++){
        const sample=signal[center-half+j]??0;
        a+=sample*sine[j]; b+=sample*cosine[j];
      }
      power+=a*a+b*b;
    }
    trail.push({center,level:Math.sqrt(power)/width});
  }
  const baseline=Math.max(...trail.filter(row=>row.center<at-lookBack*.54*rate).map(row=>row.level));
  const peak=Math.max(...trail.filter(row=>row.center>=at).map(row=>row.level));
  if(peak<.00015||peak<2.4*baseline)return null;
  return trail.find(row=>row.level>=baseline+.32*(peak-baseline))?.center??null;
}

async function installPlaybackCapture(evaluate,{stereo=false}={}) {
  await evaluate(`(() => {
    const NativeWorklet = window.AudioWorkletNode;
    const NativeAudio = window.AudioContext;
    const capture = window.multitrackQa = {runs:[]};
    window.AudioContext = class extends NativeAudio {
      constructor(...args) {
        ${stereo?'super({sampleRate:48000});':'super(...args);'}
        const windows=capture.nextWindows;
        capture.nextWindows=null;
        const run = {worklets:0, closed:false, midi:[], renderedNotes:[], clicks:[], clickShapes:[], clickShapeOf:[],
          rate:this.sampleRate, banks:[], presets:[], blocks:[], captureEnd:0};
        this.qaRun = run;
        this.clickShapeIds=new WeakMap();
        capture.runs.push(run);
        this.recorderReady = (async()=>{
          await this.audioWorklet.addModule(new URL('audio/gc-sync-recorder-qa.js',document.baseURI).href);
          const tap = new NativeWorklet(this,'gc-sync-recorder-qa',{numberOfInputs:6,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{captureChannels:6,batch:16${stereo?',stereoMixInput:5':''}}});
          this.tap = tap;
          const mute = super.createGain();
          mute.gain.value = 0;
          tap.connect(mute);
          mute.connect(this.destination);
          tap.port.onmessage = event => {
            run.captureEnd=event.data.at(-1).frame+128;
            for(const block of event.data){
              const at=block.frame/run.rate-(run.clicks[0]??0);
              if(!windows||windows.some(([begin,end])=>at>=begin&&at<=end))run.blocks.push(block);
            }
          };
        })();
      }
      async resume() { await this.recorderReady; return super.resume(); }
      async close() { this.qaRun.closed = true; return super.close(); }
      createGain() {
        const node=super.createGain(),connect=node.connect.bind(node);
        node.connect=(destination,...args)=>{
          if(destination===this.destination)connect(this.tap,0,5);
          return connect(destination,...args);
        };
        return node;
      }
      createBufferSource() {
        const node = super.createBufferSource();
        const start = node.start.bind(node);
        const connect = node.connect.bind(node);
        node.start = (time, ...args) => {
          const run=this.qaRun;
          run.clicks.push(time);
          if(!this.clickShapeIds.has(node.buffer)){
            this.clickShapeIds.set(node.buffer,run.clickShapes.length);
            run.clickShapes.push(Array.from(node.buffer.getChannelData(0).subarray(0,Math.round(run.rate*.012))));
          }
          run.clickShapeOf.push(this.clickShapeIds.get(node.buffer));
          return start(time, ...args);
        };
        node.connect = (destination, ...args) => { connect(this.tap,0,4); return connect(destination,...args); };
        return node;
      }
    };
    window.AudioWorkletNode = class extends NativeWorklet {
      constructor(context,name,options) {
        super(context,name,options);
        context.qaRun.worklets++;
        const connect = this.connect.bind(this);
        this.connect = (destination,...args) => {
          // Register audio taps before the very first note. Preset events flow
          // back on the UI thread and may arrive after the sound has begun.
          if(args[0]===0)for(let channel=0;channel<4;channel++)connect(context.tap,channel+2,channel);
          return connect(destination,...args);
        };
        const post = this.port.postMessage.bind(this.port);
        this.port.addEventListener('message',event=>{
          for(const message of Array.isArray(event.data)?event.data:[event.data]){
            if(message?.type==='eventCall'&&message.data?.type==='programChange')context.qaRun.presets.push(message.data.data);
            if(message?.type==='eventCall'&&message.data?.type==='noteOn'){
              const {channel,midiNote}=message.data.data;
              context.qaRun.renderedNotes.push({channel,midi:midiNote,frame:Math.round(message.currentTime*context.sampleRate)});
            }
          }
        });
        this.port.start();
        this.port.postMessage = (data,...args) => {
          if(data?.type === 'soundBankManager' && data.data?.type==='addSoundBank')context.qaRun.banks.push(data.data.data.id);
          if (data?.type === 'midiMessage') {
            const [status,value,velocity] = data.data.messageData;
            context.qaRun.midi.push({kind:status & 240, channel:(status & 15)+(data.data.channelOffset ?? 0), value, velocity, time:data.data.options.time});
          }
          return post(data,...args);
        };
      }
    };
    return true;
  })()`);
}

async function runMultitrackPlayback({report,step,evaluate,until,action,click,fill,openProject,switchPart,screenshot,tabCount,parseProject}) {
  const projectPath = process.argv.find(arg=>arg.startsWith('--multitrack-project='))?.slice('--multitrack-project='.length);
  assert.ok(projectPath && path.isAbsolute(projectPath),'Gebruik --multitrack-project met het absolute pad naar de Antibes-werkmap.');
  const bytes = await fs.readFile(projectPath);
  const source = parseProject(new Uint8Array(bytes));
  const parts = source.score.parts.map(part=>({id:part.id,name:part.name,program:part.program,pitch:part.notes[0].midi}));
  assert.equal(parts.length,4);
  assert.deepEqual(parts.map(({program,pitch})=>[program,pitch]),[[24,65],[56,77],[57,65],[65,77]]);
  report.workmap = {file:projectPath,sha256:digest(bytes),parts};
  report.audio = [];
  await installPlaybackCapture(evaluate);

  const selectFirstMeasure = async() => {
    await click('#sheet .music-bar[data-measure="1"] [data-select-measure]');
    await until(`${q('.transport-range')}?.textContent.includes('Maat 1')`,'alleen maat 1 geselecteerd');
  };
  async function play(expectedParts,active) {
    const countIn='.transport-bar [data-action="tempo-countin"]';
    if(await evaluate(`${q(countIn)}?.getAttribute('aria-pressed')==='true'`))await click(countIn);
    const index = await evaluate('multitrackQa.runs.length');
    await action('transport-play');
    await until(`Boolean(${q('#sheet [data-playing]')}) && (()=>{const run=multitrackQa.runs[${index}];return run?.blocks.at(-1)?.frame>run?.rate*(run?.clicks[0]+.145);})()`,'afspeelcursor en eerste opgenomen aanslagen');
    const played = await evaluate(`multitrackQa.runs[${index}]`);
    const programs = new Map(played.midi.filter(event=>event.kind===192).map(({channel,value})=>[channel,value]));
    const attacks = played.midi.filter(event=>event.kind===144 && event.velocity>0);
    const first = played.clicks[0];
    const opening = attacks.filter(event=>Math.abs(event.time-first)<.055);
    assert.equal(played.worklets,1,'Alle partijen gebruiken één geluidsbibliotheek op één klok.');
    assert.equal(new Set(opening.map(event=>event.channel)).size,expectedParts.length,'Elke partij heeft een eigen kanaal.');
    assert.deepEqual(opening.map(event=>[programs.get(event.channel),event.value]).sort((a,b)=>a[0]-b[0]),expectedParts.map(({program,pitch})=>[program,pitch]));
    assert.deepEqual([...played.banks].sort(),expectedParts.map(part=>({24:'classical-nylon-guitar',56:'trumpet-bb',57:'tenor-trombone',65:'alto-sax-eb'})[part.program]).sort());
    const {signals}=pcmWindow(played,0,played.captureEnd/played.rate);
    const clickSample=attackSample(signals[4],first*played.rate,played.rate,{lookBack:.02,lookAhead:.02});
    assert.ok(clickSample!==null,'De eerste metronoomtik is hoorbaar in de opname.');
    const measured=opening.map(({channel,value,time})=>{
      const sample=attackSample(signals[channel],first*played.rate,played.rate);
      assert.ok(sample!==null,`Partij ${channel+1} is hoorbaar in de opname.`);
      const preset=played.presets.findLast(event=>event.channel===channel);
      assert.equal(preset?.program,programs.get(channel),'De sampler meldt de ingestelde klank op dit kanaal.');
      assert.match(preset.name,recordedPresetName,'De akoestische preset wordt werkelijk gebruikt.');
      return {channel,program:preset.program,preset:preset.name,midi:value,time,sample,deltaMs:(sample-clickSample)*1000/played.rate};
    });
    assert.ok(measured.every(({deltaMs})=>Math.abs(deltaMs)<=20),`Hoorbare aanslagen moeten rond dezelfde tel vallen: ${JSON.stringify(measured)}`);
    await click('#transport-stop');
    await until(`${q('#transport-stop')}?.disabled===true && multitrackQa.runs[${index}].closed`,'afspelen en audioklok gestopt');
    report.audio.push({active,scope:'all',attacks:measured,firstClick:first,clickSample,sampleRate:played.rate,banks:played.banks,samplers:played.worklets});
  }

  await step('Alle vier partijen spelen meteen op dezelfde tel met hun eigen klank',async()=>{
    await until(`Boolean(${q('#transport-play')})`,'lege werkruimte');
    assert.equal(await tabCount(),1);
    assert.equal(await evaluate(`Boolean(${q(scope)})`),false);
    await openProject(projectPath);
    assert.equal(await tabCount(),4);
    assert.equal(await evaluate(`Boolean(${q(scope)})`),false);
    await switchPart(parts[0].id);
    await selectFirstMeasure();
    await screenshot('01-antibes-alle-partijen.png');
    await play(parts,parts[0].name);
  });

  await step('Partij wisselen behoudt samenspel',async()=>{
    await switchPart(parts[3].id);
    await selectFirstMeasure();
    await play(parts,parts[3].name);
    assert.equal(digest(await fs.readFile(projectPath)),report.workmap.sha256,'De afgepeelde werkmap blijft ongewijzigd.');
  });

  if(process.argv.includes('--antibes-playback-extended'))await step('Kwarttellen, achtsten en herhaling door het echte Antibes-geluidsmengsel',async()=>{
    const leader=source.score.parts.toSorted((a,b)=>b.performanceOrder.length-a.performanceOrder.length)[0];
    const sequence=leader.performanceOrder,repeat=sequence.findIndex((measure,index)=>index>0&&measure<sequence[index-1]);
    assert.equal(sequence[repeat-1],20);
    assert.equal(sequence[repeat],5);
    const tempo=90,beatSeconds=60/tempo,repeatTime=repeat*4*beatSeconds;
    const windows=[[-.05,5.5],[repeatTime-.8,repeatTime+1.5]];
    await switchPart(parts[0].id);
    if(await evaluate(`Boolean(${q('[data-action="clear-selection"]')})`))await action('clear-selection');
    await action('ensemble-view');
    const index=await evaluate('multitrackQa.runs.length');
    await evaluate(`(() => {
      multitrackQa.nextWindows=${JSON.stringify(windows)};
      multitrackQa.visibleRoute=[];
      const root=document.querySelector('#ensemble-sheet');
      const observer=new MutationObserver(()=>{
        const measure=Number(root.querySelector('[data-playing]')?.dataset.ensembleMeasure);
        const route=multitrackQa.visibleRoute;
        if(measure&&route.at(-1)!==measure)route.push(measure);
      });
      observer.observe(root,{subtree:true,attributes:true,attributeFilter:['data-playing']});
      return true;
    })()`);
    await action('transport-play');
    await until(`(() => {const run=multitrackQa.runs[${index}];return run?.captureEnd>run?.rate*(run?.clicks[0]+${repeatTime+1.25});})()`,'aanslagen over de sprong van maat 20 naar maat 5',70000);
    const played=await evaluate(`multitrackQa.runs[${index}]`);
    const visible=await evaluate('multitrackQa.visibleRoute');
    await click('#transport-stop');
    assert.deepEqual(visible.slice(0,repeat+1),sequence.slice(0,repeat+1),'De afspeellijn volgt de oorspronkelijke herhaling.');
    const start=played.clicks[0];
    const attacks=played.midi.filter(event=>event.kind===144&&event.velocity>0);
    const matches=[];
    for(const visit of [0,1,repeat]){
      const measure=sequence[visit];
      for(const part of source.score.parts){
        const {program}=part,{channel}=leadPreset(played,program);
        const bar=part.measures[measure-1];
        const written=part.notes.filter(note=>note.beat>=bar.start&&note.beat<bar.start+bar.length&&!note.tieStop);
        for(const note of written){
          const beat=note.beat-bar.start,musicalTime=start+(visit*4+beat)*beatSeconds;
          if(musicalTime>start+repeatTime+1.1)continue;
          const emitted=attacks.find(event=>event.channel===channel&&event.value===note.midi&&Math.abs(event.time-musicalTime)<.06);
          assert.ok(emitted,`Maat ${measure}, tel ${beat+1}: ${part.name} ontbreekt op zijn geschreven positie.`);
          const {origin,signals}=pcmWindow(played,musicalTime-.07,musicalTime+.12);
          const at=Math.round(musicalTime*played.rate)-origin;
          const hit=pitchedAttack(signals[channel],at,played.rate,note.midi);
          matches.push({visit,measure,beat,program,midi:note.midi,queuedOffsetMs:(emitted.time-musicalTime)*1000,pcmAttackOffsetMs:hit===null?null:(hit-at)/played.rate*1000});
        }
      }
    }
    const clickMetrics=[];
    for(let quarter=0;quarter<=4*repeat+1;quarter++){
      const offset=quarter*beatSeconds,expected=start+offset;
      assert.ok(Math.abs(played.clicks[quarter]-expected)<.0001,`Kwarttik ${quarter+1} ligt op zijn eigen tel.`);
      if(!windows.some(([from,to])=>offset>from+.03&&offset<to-.05))continue;
      const {origin,signals}=pcmWindow(played,expected-.025,expected+.07);
      const at=Math.round(expected*played.rate)-origin;
      const sample=attackSample(signals[4],at,played.rate,{lookBack:.02,lookAhead:.02});
      assert.ok(sample!==null,'De kwarttik is bruikbaar in de geluidsopname.');
      const deltaMs=(sample-at)/played.rate*1000;
      assert.ok(Math.abs(deltaMs)<=8,`Kwarttik ${quarter+1} klinkt ${deltaMs} ms naast de muzikale tel.`);
      const mix=clickInMix(signals[4],signals[5],at,played.rate);
      assert.ok(mix.relativeGain>.60&&mix.relativeGain<1.4,`Kwarttik ${quarter+1} moet herkenbaar zijn in het echte mengsel.`);
      clickMetrics.push({quarter,measure:sequence[Math.floor(quarter/4)],pulse:quarter%4+1,deltaMs,...mix});
    }
    const secondAttack=matches.filter(row=>row.measure===1&&row.beat===1.5);
    assert.equal(secondAttack.length,4,'Alle achtste noten op tel 2-en behouden hun halve tel afstand van de kwartklik.');
    const discernible=matches.filter(row=>row.pcmAttackOffsetMs!==null);
    assert.ok(discernible.filter(row=>row.beat%1).length>=8,'Meerdere achtsten zijn afzonderlijk herkenbaar in de opgenomen instrumentklanken.');
    assert.ok(discernible.filter(row=>row.visit===repeat).length>=2,'Er zijn aanslagen herkenbaar in PCM na de werkelijke herhaling.');
    assert.ok(discernible.every(row=>Math.abs(row.pcmAttackOffsetMs)<75),`Een hoorbare aanslag valt buiten zijn tel: ${JSON.stringify(discernible.filter(row=>Math.abs(row.pcmAttackOffsetMs)>=75))}`);
    report.extended={bpm:tempo,firstClick:start,repeatTime,visible,notes:matches,clicks:clickMetrics};
  });

  if(process.argv.includes('--antibes-playback-high-tempo')){
    const tempoInput='.transport-bar [name="transportBpm"]';
    const diagnostic=process.argv.includes('--antibes-playback-baseline');
    report.highTempo=[];
    await switchPart(parts[0].id);
    if(await evaluate(`Boolean(${q('[data-action="clear-selection"]')})`))await action('clear-selection');
    for(const bpm of [90,180,240,320])await step(`De vier partijen bij ${bpm} BPM, inclusief de lage trombone-inzet`,async()=>{
      await fill(tempoInput,String(bpm),'Enter');
      assert.equal(await evaluate(`Number(${q(tempoInput)}.value)`),bpm);
      const seconds=60/bpm,limit=16*seconds+.075;
      const index=await evaluate('multitrackQa.runs.length');
      await evaluate(`multitrackQa.nextWindows=${JSON.stringify([[-.07,limit+.06]])}`);
      await action('transport-play');
      await until(`(()=>{const run=multitrackQa.runs[${index}];return run?.captureEnd>run?.rate*(run?.clicks[0]+${limit});})()`,'vier maten gemeten');
      const run=await evaluate(`multitrackQa.runs[${index}]`);
      await click('#transport-stop');
      const start=run.clicks[0],{origin,signals}=pcmWindow(run,start-.07,start+limit);
      const expected=beat=>Math.round((start+beat*seconds)*run.rate)-origin;
      const clicks=Array.from({length:16},(_,beat)=>{
        assert.ok(Math.abs(run.clicks[beat]-start-beat*seconds)<.0001,`De kwartklik op tel ${beat+1} behoudt het gekozen tempo.`);
        const at=expected(beat),sample=attackSample(signals[4],at,run.rate,{lookBack:.012,lookAhead:.021});
        assert.ok(sample!==null,`De hoorbare klik op tel ${beat+1} is aanwezig.`);
        return {beat,delayMs:(sample-at)/run.rate*1000,...clickInMix(signals[4],signals[5],at,run.rate)};
      });
      const channel=leadPreset(run,57)?.channel;
      assert.ok(Number.isInteger(channel),'De trombone is een afzonderlijke audiopartij.');
      const trombone=source.score.parts.find(part=>part.program===57);
      const low=trombone.notes.find(note=>note.beat===14&&note.midi===48);
      assert.ok(low,'De lage C op tel 3 van maat 4 hoort bij deze bron.');
      const at=expected(low.beat),attack=attackSample(signals[channel],at,run.rate,{lookBack:.03,lookAhead:Math.min(.12,low.duration*seconds*.75)});
      assert.ok(attack!==null,'De lage trombone-inzet is aanwezig in de audiomix.');
      const lowNoteDelayMs=(attack-at)/run.rate*1000-clicks[low.beat].delayMs;
      const noteOns=run.midi.filter(event=>event.kind===144&&event.velocity>0);
      const noteCounts=[];
      for(const part of source.score.parts){
        const {channel}=leadPreset(run,part.program);
        const written=part.notes.filter(note=>note.beat<16&&!note.tieStop);
        const emitted=noteOns.filter(note=>note.channel===channel);
        for(const note of written){
          const time=start+note.beat*seconds;
          assert.ok(emitted.some(event=>event.value===note.midi&&event.time>=time-.17&&event.time<=time+.006),`Inzet ontbreekt bij ${part.name} op tel ${note.beat+1}.`);
        }
        noteCounts.push({program:part.program,attacks:written.length});
      }
      report.highTempo.push({bpm,openingMeasures:4,lowNoteDelayMs,clicks,noteCounts});
      assert.ok(clicks.every(row=>Math.abs(row.delayMs)<=8&&row.relativeGain>.58&&row.relativeGain<1.42),'Iedere kwartklik blijft hoorbaar en op zijn tel.');
      if(!diagnostic)assert.ok(Math.abs(lowNoteDelayMs)<=25,`De lage trombone-inzet wijkt ${lowNoteDelayMs.toFixed(1)} ms af van de hoorbare klik bij ${bpm} BPM.`);
    });
    if(!diagnostic)await step('De afspeelbalk toont het hoorbare tempo bij een schaal van 80%',async()=>{
      await action('ribbon:tempo');
      await action('tempo-percent:80');
      await fill(tempoInput,'240','Enter');
      await until(`${q('#effective-transport-bpm')}?.textContent.endsWith('= 192 BPM')`,'192 BPM in de afspeelbalk zichtbaar');
      const index=await evaluate('multitrackQa.runs.length');
      await action('transport-play');
      await until(`multitrackQa.runs[${index}]?.clicks.length>=4`,'vier kwartklikken aangestuurd');
      const first=await evaluate(`multitrackQa.runs[${index}].clicks.slice(0,4)`);
      await click('#transport-stop');
      assert.ok(first.every((time,beat)=>Math.abs(time-first[0]-beat*60/192)<.0001));
      report.scaledTempo={base:240,percent:80,bpm:192,quarterIntervalMs:(first[1]-first[0])*1000};
    });
    assert.equal(digest(await fs.readFile(projectPath)),report.workmap.sha256,'De oorspronkelijke werkmap is ongewijzigd.');
  }
}

async function writeStereoWave(filename,left,right,rate){
  assert.equal(left.length,right.length);
  const bytes=Buffer.alloc(44+left.length*4);
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*4,28);bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);
  bytes.write('data',36);bytes.writeUInt32LE(left.length*4,40);
  let peak=0;
  for(let frame=0;frame<left.length;frame++){
    const l=left[frame],r=right[frame];
    peak=Math.max(peak,Math.abs(l),Math.abs(r));
    bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,l))*32767),44+frame*4);
    bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,r))*32767),46+frame*4);
  }
  assert.ok(peak>0&&peak<1,'De opgenomen stereomix bevat audio zonder clipping.');
  await fs.writeFile(filename,bytes);
  return peak;
}

async function runQuarterPlayback({output,report,step,evaluate,until,action,fill,openProject,projectBytes}){
  const tracks=[
    {id:'nylon',name:'Nylongitaar',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],pitches:[60,64,67,62,65,69,64,60]},
    {id:'trumpet',name:'Trompet',instrument:'other',program:56,pitches:[72,76,79,74,77,81,76,72]},
    {id:'trombone',name:'Trombone',instrument:'other',program:57,pitches:[48,55,50,57,52,59,53,48]},
    {id:'alto',name:'Altsax',instrument:'other',program:65,pitches:[67,71,74,69,72,76,71,67]},
  ];
  const score={title:'Kwartnoten met metronoom',key:'C',tempo:60,measures:[0,4].map(start=>({start,length:4,numerator:4,denominator:4})),
    parts:tracks.map(({pitches,...part})=>({...part,notes:pitches.map((midi,beat)=>({midi,beat,duration:1,velocity:88,
      ...([56,57].includes(part.program)&&[1,6].includes(beat)?{expression:{articulations:['staccato']}}:{})})),chords:[]}))};
  const filename=path.join(output,'Kwartnoten.guitarist');
  await fs.writeFile(filename,projectBytes(score,tracks[0].id,{mode:'original',notation:'both'},
    {mode:'score',firstMeasure:1,lastMeasure:2,bpm:60,followTempo:false,tempoPercent:100,click:true,backing:true,countInBars:0,clickOffsetMs:0,loops:1}));
  await installPlaybackCapture(evaluate,{stereo:true});
  await openProject(filename);
  report.method={meter:'4/4',quarters:8,sampleRate:48000,clickOffsetMs:0,countInBars:0,
    click:'Verschuiving van de audiogolf ten opzichte van de klikbuffer in het afzonderlijk opgenomen kliksignaal.',
    note:'Eerste bereik van 32% van de lokale stijging in de harmonischen van de verwachte toonhoogte. Een aanslag met te veel overlap wordt als onbeslist gerapporteerd.',
    mix:'Onbewerkte stereomix uit de Windows-app, 16-bit PCM. Alleen de stilte rond het afspelen is bijgeknipt.'};
  report.recordings=[];
  for(const bpm of [60,200,600])await step(`Opname en analyse van acht gelijktijdige kwartnoten op ${bpm} BPM`,async()=>{
    await fill('.transport-bar [name="transportBpm"]',String(bpm),'Enter');
    const index=await evaluate('multitrackQa.runs.length');
    await action('transport-play');
    await until(`multitrackQa.runs[${index}]?.closed===true`,'de complete audio-opname');
    const run=await evaluate(`multitrackQa.runs[${index}]`);
    assert.deepEqual([...run.banks].sort(),antibesBanks,'Alleen de vier afzonderlijke, nieuw opgebouwde banken zijn geladen.');
    const period=60/bpm,periodSamples=run.rate*period,first=run.clicks[0];
    assert.equal(run.rate,48000);assert.equal(run.clicks.length,8);
    const {origin,signals}=pcmWindow(run,Math.max(0,first-.18),Math.min(run.captureEnd/run.rate,first+8*period));
    assert.equal(signals.length,7,'De opname bevat twee kanalen van de werkelijke mix.');
    const lastBeat=origin+signals[0].length;
    assert.ok(lastBeat>Math.round((first+7.5*period)*run.rate),'Ook de laatste aanslagen zitten in de opname.');
    const samples=run.clicks.map((time,index)=>{
      const sample=Math.round(time*run.rate)-origin;
      assert.ok(Math.abs(time-first-index*period)<1e-7,'Alle kwarttellen delen exact hetzelfde tijdraster.');
      return recordedClickFrame(signals[4],sample,run.clickShapes[run.clickShapeOf[index]]);
    });
    const intervals=samples.slice(1).map((sample,index)=>sample-samples[index]);
    assert.ok(intervals.every(interval=>Math.abs(interval-periodSamples)<=1),'De werkelijke klik herhaalt op de verwachte audiosamples.');
    assert.equal(run.renderedNotes.length,tracks.length*samples.length,'Elke partij heeft precies één aanslag per geschreven tel.');
    const brass=soloBrassPresets(run).map(({name,bankMSB,bankLSB,program,channel})=>{
      const notes=run.renderedNotes.filter(note=>note.channel===channel).sort((a,b)=>a.frame-b.frame);
      assert.deepEqual(notes.map(note=>note.frame),samples.map((_,beat)=>Math.round((first+beat*period)*run.rate)),`${name}: staccato behoudt de geschreven inzet.`);
      const noteOffs=run.midi.filter(event=>event.channel===channel&&(event.kind===128||(event.kind===144&&event.velocity===0))).sort((a,b)=>a.time-b.time);
      assert.equal(noteOffs.length,notes.length);
      const gateFrames=noteOffs.map(({time,value},beat)=>{
        assert.equal(value,notes[beat].midi);
        const duration=Math.round(time*run.rate)-notes[beat].frame;
        const expected=Math.round(periodSamples*([1,6].includes(beat) ? .45 : 1));
        assert.ok(Math.abs(duration-expected)<=1,`${name}: de noot op tel ${beat+1} behoudt de geschreven articulatie.`);
        return duration;
      });
      return {name,bankMSB,bankLSB,program,gateFrames};
    });
    const details=tracks.map(track=>{
      const preset=leadPreset(run,track.program);
      assert.match(preset?.name??'',recordedPresetName);
      const stem=signals[preset.channel];
      return {instrument:track.name,preset:preset.name,notes:track.pitches.map((pitch,beat)=>{
        const at=samples[beat],attack=pitchedAttack(stem,at,run.rate,pitch,{lookBack:.045,lookAhead:Math.min(.098,period*.72)});
        return {beat:beat+1,midi:pitch,clickSample:at,attackSample:attack,offsetMs:attack===null?null:(attack-at)*1000/run.rate};
      })};
    });
    const wav=`Kwartnoten-${bpm}-BPM.wav`;
    const peak=await writeStereoWave(path.join(output,wav),signals[5],signals[6],run.rate);
    report.recordings.push({bpm,file:wav,seconds:signals[5].length/run.rate,peak,periodSamples,intervals,brass,details});
    assert.ok(details.every(track=>track.notes.some(note=>note.offsetMs!==null)),'Van elk instrument is een hoorbare inzet meetbaar.');
    await evaluate(`multitrackQa.runs[${index}].blocks=[]`);
  });
}

async function runAntibesAudioAudit({output,report,step,evaluate,until,action,click,fill,openProject,screenshot,parseProject}){
  const project=process.argv.find(arg=>arg.startsWith('--multitrack-project='))?.slice('--multitrack-project='.length);
  assert.ok(project&&path.isAbsolute(project),'Geef het pad naar de originele Antibes-werkmap op.');
  const bytes=await fs.readFile(project);
  const {score}=parseProject(new Uint8Array(bytes));
  assert.equal(score.parts.length,4);
  const opening=score.measures.slice(0,8);
  assert.ok(opening.every((bar,index)=>bar.start===index*4&&bar.length===4&&bar.denominator===4));
  report.workmap={file:project,sha256:digest(bytes),parts:score.parts.map(({name,program})=>({name,program}))};
  report.measurement={rate:48000,clickOffsetMs:0,
    method:'De geplande MIDI-tijd en de daadwerkelijke noteOn in de worklet worden per audiostaal gecontroleerd. De eerste aanslagen worden ook in de opgenomen audiokanalen gemeten met 5 ms RMS (40%-drempel).'};
  report.recordings=[];
  await installPlaybackCapture(evaluate,{stereo:true});
  await openProject(project);
  const countIn='[data-action="tempo-countin"]';
  if(await evaluate(`${q(countIn)}?.getAttribute('aria-pressed')==='true'`))await action('tempo-countin');
  await action('ensemble-view');
  await screenshot('Antibes-alle-partijen.png');
  for(const [bpm,quarters] of [[200,30],[600,30],[60,8]])await step(`Origineel Antibes op ${bpm} BPM live meten`,async()=>{
    // At 60 BPM the full form with repeats would exceed the ten-minute
    // session limit. Select three written measures through the score UI.
    if(bpm===60){
      await click('[data-ensemble-select-measure="0"]');
      await click('[data-ensemble-select-measure="2"]',8);
      await until(`${q('[data-ensemble-select-measure="2"]')}?.getAttribute('aria-pressed')==='true'`,'het beginbereik is geselecteerd');
    }
    await fill('.transport-bar [name="transportBpm"]',String(bpm),'Enter');
    const period=60/bpm,limit=quarters*period,index=await evaluate('multitrackQa.runs.length');
    await evaluate(`multitrackQa.nextWindows=${JSON.stringify([[-.065,limit+.06]])}`);
    await action('transport-play');
    await until(`(()=>{const run=multitrackQa.runs[${index}];return run?.captureEnd>run?.rate*(run?.clicks[0]+${limit});})()`,'de live-mix en de vier audiokanalen zijn opgenomen',40000);
    await click('#transport-stop');
    const run=await evaluate(`multitrackQa.runs[${index}]`);
    assert.deepEqual([...run.banks].sort(),antibesBanks);
    const [,tenor]=soloBrassPresets(run);
    const rate=run.rate,periodFrames=period*rate,first=run.clicks[0];
    const {origin,signals}=pcmWindow(run,first-.05,first+limit);
    const startFrame=Math.round(first*rate);
    const firstAt=startFrame-origin;
    const sampleToMs=sample=>sample===null?null:(sample-firstAt)*1000/rate;
    const clickFrames=run.clicks.slice(0,quarters).map((time,index)=>{
      assert.equal(Math.round(time*rate),startFrame+index*periodFrames,'Elke kwartklik volgt het tempo en de maatindeling.');
      const wanted=Math.round(time*rate)-origin;
      const shape=run.clickShapes[run.clickShapeOf[index]],diagnostics=[];
      let hit;
      try{hit=recordedClickFrame(signals[4],wanted,shape,diagnostics);}
      catch(error){
        report.clickDiagnostic={bpm,index,...diagnostics[0],blocks:run.blocks.filter(block=>Math.abs(block.frame-origin-wanted)<=1024).map(block=>block.frame-origin)};
        throw error;
      }
      return hit+origin-startFrame;
    });
    assert.equal(clickFrames.length,quarters);
    const clickIntervals=clickFrames.slice(1).map((frame,index)=>frame-clickFrames[index]);
    // Compare the recorded waveform of every click to the fixed grid.
    const clickFrameErrors=clickFrames.map((frame,index)=>frame-clickFrames[0]-index*periodFrames);
    assert.ok(clickFrameErrors.every(error=>Math.abs(error)<=1),`Opgenomen kwartklikken lopen van het raster: ${clickFrameErrors.join(', ')} samples.`);
    const midi=run.midi.filter(event=>event.kind===144&&event.velocity>0&&event.time<first+limit-1/rate);
    const rendered=run.renderedNotes.filter(note=>note.frame<startFrame+quarters*periodFrames);
    const byFrame=(a,b)=>a.frame-b.frame||a.channel-b.channel||a.midi-b.midi;
    const sent=midi.map(event=>({channel:event.channel,midi:event.value,frame:Math.round(event.time*rate)})).sort(byFrame);
    assert.deepEqual(rendered.sort(byFrame),sent,'Iedere ingestuurde MIDI-aanslag bereikt exact het geplande audiostaal.');
    const tracks=score.parts.map(part=>{
      const preset=leadPreset(run,part.program);
      assert.match(preset?.name??'',recordedPresetName);
      const available=sent.filter(event=>event.channel===preset.channel);
      const written=part.notes.filter(note=>note.beat<quarters&&!note.tieStop);
      for(const note of written){
        const frame=startFrame+Math.round(note.beat*periodFrames);
        assert.ok(available.some(event=>event.frame===frame&&event.midi===note.midi),`Ontbrekende inzet voor ${part.name}: MIDI ${note.midi} op kwart ${note.beat}.`);
      }
      const stem=signals[preset.channel];
      const before=stem.subarray(0,firstAt);
      const prePeak=before.reduce((peak,value)=>Math.max(peak,Math.abs(value)),0);
      const firstSignal=stem.findIndex(value=>Math.abs(value)>1e-5);
      const strong=attackSample(stem,firstAt,rate,{lookBack:.008,lookAhead:.040,threshold:.40});
      assert.ok(prePeak<=1e-7,`${part.name} is stil vóór de eerste geschreven tel.`);
      assert.ok(firstSignal>=firstAt&&firstSignal<=firstAt+Math.round(rate*.002),`${part.name}: eerste meetbare signaal ${sampleToMs(firstSignal)} ms na de tel (maximaal 2 ms).`);
      assert.ok(strong!==null&&sampleToMs(strong)>=0&&sampleToMs(strong)<=8,`${part.name} hoofdaanslag op ${sampleToMs(strong)} ms.`);
      const sampledTakes=[{channel:preset.channel,name:preset.name,bankMSB:preset.bankMSB,bankLSB:preset.bankLSB,program:preset.program,attacks:available.length}];
      if([56,57].includes(part.program))assert.equal(available.length,written.length,`${part.name}: elke genoteerde noot heeft precies één aanslag.`);
      return {part:part.name,program:part.program,preset:preset.name,sampledTakes,writtenAttacks:written.length,measuredAttacks:available.length,
        prePeak,firstSignalOffsetMs:sampleToMs(firstSignal),strongAttackOffsetMs:sampleToMs(strong)};
    });
    let lowTrombone,tenorTransitions;
    if(bpm===200){
      // C3 starts after a full quarter rest. Measure the dry trombone signal
      // here instead of confusing an earlier note's tail with the new onset.
      const part=score.parts.find(part=>part.program===57);
      const low=part.notes.find(note=>note.beat===14&&note.midi===48&&!note.tieStop);
      assert.ok(low&&part.notes.filter(note=>note.beat<low.beat).every(note=>note.beat+note.duration<=low.beat-1));
      const expectedFrame=startFrame+Math.round(low.beat*periodFrames),at=expectedFrame-origin;
      assert.ok(rendered.some(note=>note.channel===tenor.channel&&note.midi===low.midi&&note.frame===expectedFrame));
      const stem=signals[tenor.channel];
      const prePeak=stem.subarray(at-Math.round(rate*.015),at).reduce((max,value)=>Math.max(max,Math.abs(value)),0);
      assert.ok(prePeak<=1e-7,'De afzonderlijke trombone is stil vlak vóór de lage C.');
      const firstSignal=stem.subarray(at,at+Math.round(rate*.002)+1).findIndex(value=>Math.abs(value)>1e-5);
      assert.ok(firstSignal>=0,'De eerste meetbare lage C klinkt binnen 2 ms.');
      const strong=attackSample(stem,at,rate,{lookBack:.008,lookAhead:.04,threshold:.40});
      const offsetMs=strong===null?null:(strong-at)*1000/rate;
      assert.ok(offsetMs!==null&&offsetMs>=0&&offsetMs<=8,`Lage C hoofdaanslag ${offsetMs} ms na het raster.`);
      lowTrombone={measure:4,beat:3,midi:low.midi,expectedFromStartMs:low.beat*period*1000,
        firstSignalOffsetMs:firstSignal*1000/rate,strongAttackOffsetMs:offsetMs,
        strongAfterRecordedClickMs:(strong+origin-startFrame-clickFrames[low.beat])*1000/rate};
      const wheels=run.midi.filter(event=>event.kind===224&&Number.isFinite(event.time)&&event.time>=first);
      assert.ok(wheels.every(event=>event.channel===tenor.channel),'De schuif stuurt alleen de tenortrombone aan.');
      const wheelAt=frame=>wheels.filter(event=>Math.round(event.time*rate)===frame);
      const around=relative=>{
        const boundary=startFrame+Math.round(relative*rate);
        return {boundary,curve:wheels.filter(event=>event.time>=(boundary-Math.round(rate*.018))/rate&&event.time<boundary/rate)
          .map(event=>({frame:Math.round(event.time*rate)-boundary,value:event.value+128*event.velocity})),
          reset:wheelAt(boundary).map(event=>event.value+128*event.velocity)};
      };
      const down=around(.300),lip=around(.450),up=around(.900),afterRest=around(4.200);
      assert.ok(down.curve.length>=4&&down.curve.every(({value})=>value<8192)&&down.curve.at(-1).frame===-1);
      assert.deepEqual(down.reset,[8192],'De schuif reset exact op de geschreven E4-inzet.');
      assert.deepEqual([lip.curve,lip.reset],[[],[]],'Wisseling van boventoon E4 naar D4: snelle overgang zonder glissando.');
      assert.ok(up.curve.length>=4&&up.curve.every(({value})=>value>8192)&&up.curve.at(-1).frame===-1);
      assert.deepEqual(up.reset,[8192]);
      assert.deepEqual([afterRest.curve,afterRest.reset],[[],[]],'De lage C krijgt een losse inzet na de rust.');
      for(const [point,midi] of [[down,64],[lip,62],[up,62],[afterRest,48]]){
        assert.ok(rendered.some(note=>note.channel===tenor.channel&&note.midi===midi&&note.frame===point.boundary));
      }
      const dryFile='Antibes-Tenortrombone-200-BPM.wav';
      await writeStereoWave(path.join(output,dryFile),stem,stem,rate);
      tenorTransitions={dryFile,down:{seconds:.300,...down},lip:{seconds:.450,...lip},up:{seconds:.900,...up}};
    }
    const side=signals[5].map((value,index)=>value-signals[6][index]);
    const mixAttack=attackSample(side,firstAt,rate,{lookBack:.008,lookAhead:.065,threshold:.40});
    const file=`Antibes-${bpm}-BPM.wav`;
    const peak=await writeStereoWave(path.join(output,file),signals[5],signals[6],rate);
    report.recordings.push({bpm,quarters,file,rate,clickIntervals,clickFrameErrors,peak,limitedToFirstMeasures:bpm===60?3:null,renderedAttacks:rendered.length,frameError:0,
      stereoSideAttackOffsetMs:sampleToMs(mixAttack),tracks,...(lowTrombone?{lowTrombone,tenorTransitions}:{})});
    await evaluate(`multitrackQa.runs[${index}].blocks=[]`);
  });
  assert.equal(digest(await fs.readFile(project)),report.workmap.sha256);
}

async function runRecordingLibraryAudit({output,report,step,evaluate,until,action,click,fill,openProject,projectBytes,screenshot}){
  await installPlaybackCapture(evaluate,{stereo:true});
  const score={title:'Opnamebibliotheek · vier aanslagen',key:'C',tempo:200,
    measures:[{start:0,length:4,numerator:4,denominator:4}],
    parts:[
      {id:'v',name:'Viool',instrument:'other',program:40,notes:[0,1,2,3].map((beat)=>({
        midi:69,beat,duration:.7,velocity:88,...(beat===1||beat===3?{expression:{techniques:['pizzicato']}}:{})})),chords:[]},
      {id:'d',name:'Jazzdrumstel',instrument:'drums',percussion:true,channel:9,program:0,
        notes:[36,46,42,38].map((midi,beat)=>({midi,beat,duration:.45,velocity:88})),chords:[]},
    ]};
  const file=path.join(output,'Bibliotheekproef.guitarist');
  const practice={mode:'score',firstMeasure:1,lastMeasure:1,bpm:200,followTempo:false,click:true,backing:true,loops:1,countInBars:0};
  await fs.writeFile(file,projectBytes(score,'v',{mode:'original',notation:'staff'},practice));
  await openProject(file);
  await step('Dezelfde viool wisselt strijkstok en pizzicato naast een fysiek jazzdrumstel',async()=>{
    await action('transport-play');
    await until('multitrackQa.runs.at(-1)?.closed===true','de opname van de vier kwartnoten',45000);
    const run=await evaluate('multitrackQa.runs.at(-1)');
    assert.deepEqual([...run.banks].sort(),['acoustic-jazz-drum-kit','violin','violin-pizzicato']);
    assert.equal(run.clicks.length,4);
    const start=run.clicks[0],frame=Math.round(start*run.rate),period=14400;
    for(const [beat,midi] of [36,46,42,38].entries()){
      assert.ok(run.renderedNotes.some(note=>note.channel===1&&note.midi===midi&&note.frame===frame+beat*period));
      assert.ok(run.renderedNotes.some(note=>note.channel===(beat%2?2:0)&&note.midi===69&&note.frame===frame+beat*period));
      assert.equal(Math.round(run.clicks[beat]*run.rate),frame+beat*period);
    }
    const {origin,signals}=pcmWindow(run,start-.03,start+1.2);
    const curve=(channel,beat)=>signals[channel].subarray(frame-origin+beat*period,frame-origin+beat*period+4800);
    for(const [channel,beat] of [[0,0],[2,1],[1,0],[1,1],[1,2],[1,3]]){
      assert.ok(curve(channel,beat).some(value=>Math.abs(value)>.0003),`Hoorbaar kanaal ${channel} op tel ${beat+1}`);
    }
    await writeStereoWave(path.join(output,'Viool-en-jazzdrumstel-200-BPM.wav'),signals[5],signals[6],run.rate);
    report.audio={banks:run.banks,notes:run.renderedNotes,clicks:run.clicks,sampleRate:run.rate};
  });
  await step('Opnamen per categorie, instrumenttype en speelwijze kiezen',async()=>{
    await action('ribbon:practice');
    await action('mix-properties:v');
    const picker='dialog[open] [data-recording-selector]';
    const list=level=>`${picker} [data-recording-list="${level}"]`;
    const options=level=>evaluate(`Array.from(${q(list(level))}.querySelectorAll('[data-recording-choice]'),button=>button.innerText.trim())`);
    const choose=(level,id)=>click(`${list(level)} [data-recording-choice="${id}"]`);
    const classes=await options('category'),violin=await options('recording');
    assert.deepEqual(classes,['Snaarinstrumenten','Blaasinstrumenten','Toetsinstrumenten','Slagwerk','Elektronische instrumenten']);
    assert.ok(violin.some(name=>name.includes('arco'))&&violin.some(name=>name.includes('pizzicato')));
    await choose('category','wind');
    await choose('type','klarinet');
    const clarinet=await options('recording');
    assert.ok(clarinet.some(name=>name.includes('Bes'))&&clarinet.some(name=>name.includes('Es')));
    await screenshot('Instrumentopnamen-klarinet.png');
    await choose('category','percussion');
    await choose('type','triangel');
    const triangle=await options('recording');
    assert.deepEqual(triangle,['Triangel']);
    assert.equal(await evaluate(`${q(`${picker} input[name="instrumentPreset"]`)}.value`),'gc:triangle');
    await screenshot('Instrumentopnamen.png');
    report.catalogue={classes,violin,clarinet,triangle};
  });
}

module.exports = {runMultitrackPlayback,runQuarterPlayback,runAntibesAudioAudit,runRecordingLibraryAudit,
  installPlaybackCapture,pcmWindow,recordedClickFrame,writeStereoWave};
