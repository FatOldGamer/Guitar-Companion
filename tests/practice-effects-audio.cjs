'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {installPlaybackCapture, pcmWindow, recordedClickFrame, writeStereoWave} = require('./multitrack-playback.cjs');

const bpm = 200;
const beatSeconds = 60 / bpm;
const barSeconds = 4 * beatSeconds;
const midi = 69;
const variants = [
  {id:'bend', label:'Twee halve tonen opbuigen', expression:{bend:{semitones:2}}},
  {id:'vibrato', label:'Breed vibrato', expression:{techniques:['wide-vibrato']}},
  {id:'tremolo', label:'Tremolo met drie strepen', expression:{tremolo:{strokes:3}}},
  {id:'dynamic', label:'Pianissimo', expression:{dynamic:'pp'}},
  {id:'chord', label:'Eén toon van het akkoord opbuigen', expression:{bend:{semitones:2}}},
  {id:'whammy', label:'Tremolohendel · twee halve tonen omlaag', expression:{whammy:{semitones:-2}}},
  {id:'fade-out', label:'Volume laten afnemen'},
  {id:'release', label:'Bend loslaten', expression:{bend:{semitones:2}}},
  {id:'fade-in', label:'Volume laten opkomen', expression:{techniques:['fade-in']}},
  {id:'palm-mute', label:'Palm mute', expression:{techniques:['palm-mute']}},
  {id:'staccato', label:'Staccato', expression:{articulations:['staccato']}},
  {id:'grace', label:'Voorslag blijft hoorbaar bij fade-in', plain:{grace:{midi:67,placement:'before',slash:true}},
    expression:{techniques:['fade-in']}},
  {id:'hairpin', label:'Crescendo met nieuw piano op eindtel', plain:{dynamic:'p'},
    expression:{hairpin:{kind:'crescendo',beats:3,toDynamic:'f'}}},
  {id:'arpeggio', label:'Arpeggio omhoog', expression:{techniques:['arpeggio-up']}},
  {id:'grace-overlap', label:'Voorslag over een aangehouden gelijke toon',
    expression:{grace:{midi:69,placement:'on',slash:true}}},
  {id:'let-ring', label:'Laat dezelfde snaar uitklinken tot de volgende aanslag',
    expression:{articulations:['let-ring']}},
];
const indexById = new Map(variants.map(({id},index)=>[id,index]));
const pitchWindows=[.49,.535,.65,.685];
const cents = (actual,reference) => 1200 * Math.log2(actual / reference);
const rounded = (value,places=1) => Number(value.toFixed(places));

function scoreFor(affected) {
  const measures = variants.map((_,index)=>({start:index*4,length:4,numerator:4,denominator:4}));
  const notes = variants.flatMap(({id,expression,plain},index)=>{
    const beat=index*4;
    const selected=affected&&expression?{...plain,...expression}:plain;
    const main={midi,beat,duration:2.5,velocity:88,...(selected?{expression:selected}:{})};
    if(id==='chord')return [main,{midi:45,beat,duration:2.5,velocity:88}];
    if(id==='hairpin')return [{...main,duration:.78},...Array.from({length:3},(_,n)=>({
      midi,beat:beat+n+1,duration:.72,velocity:88,...(n===2?{expression:{dynamic:'p'}}:{}),
    }))];
    if(id==='arpeggio')return [main,...[57,61].map(midi=>({midi,beat,duration:2.5,velocity:88}))];
    if(id==='grace-overlap')return [{midi:69,beat,duration:2.5,velocity:107,voice:'1'},
      {...main,midi:72,beat:beat+1,duration:.75,voice:'2'}];
    if(id==='let-ring')return [{...main,string:1,duration:.5},{midi:71,beat:beat+3,string:1,duration:.5,velocity:88}];
    return [main];
  });
  return {title:`Oefenen opnamen · ${affected?'met effecten':'zonder effecten'}`,key:'A',tempo:bpm,measures,
    parts:[{id:'guitar',name:'Klassieke gitaar',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],notes,chords:[]}]};
}

function meanSquare(data) {
  return data.reduce((sum,sample)=>sum+sample*sample,0) / data.length;
}

const rms = data => Math.sqrt(meanSquare(data));
const dbRatio = (actual,reference) => 20*Math.log10(actual/reference);

function spectralAmplitude(data,rate,hz) {
  let real=0,imaginary=0;
  for(const [index,sample] of data.entries()){
    const value=sample*(.5-.5*Math.cos(2*Math.PI*index/(data.length-1)));
    const angle=2*Math.PI*hz*index/rate;
    real+=value*Math.cos(angle);
    imaginary+=value*Math.sin(angle);
  }
  return Math.hypot(real,imaginary)/data.length;
}

// A known A4 is isolated in the fixture. Use the actual periodic waveform,
// excluding the metronome clicks, rather than trying to infer pitch from MIDI.
function pitchFrom(data,rate) {
  const lowLag = Math.floor(rate / 530);
  const highLag = Math.ceil(rate / 370);
  const length = data.length - highLag - 1;
  const scores = [];
  for (let lag=lowLag-1;lag<=highLag+1;lag++) {
    let correlation=0, power=0, shiftedPower=0;
    for (let i=0;i<length;i++) {
      const a=data[i], b=data[i+lag];
      correlation+=a*b;
      power+=a*a;
      shiftedPower+=b*b;
    }
    scores.push(correlation/Math.sqrt(power*shiftedPower));
  }
  let index=1;
  for(let candidate=2;candidate<scores.length-1;candidate++){
    if(scores[candidate]>scores[index])index=candidate;
  }
  assert.ok(scores[index]>.70,`De gitaar bevat een stabiele grondtoon (correlatie ${scores[index]}).`);
  const [left,peak,right]=scores.slice(index-1,index+2);
  const fractional=.5*(left-right)/(left+right-2*peak);
  return rate/(lowLag-1+index+(Number.isFinite(fractional)?Math.max(-.5,Math.min(.5,fractional)):0));
}

// The extra measure has an A2 and A4. Narrow-band projection isolates A2
// from either octave of the upper note while it bends.
function lowNoteFrom(data,rate) {
  const attenuated = data.map((sample,index)=>sample*(.5-.5*Math.cos(2*Math.PI*index/(data.length-1))));
  let strongest = {power:0,hz:110};
  for(let hz=104;hz<=130;hz+=.25){
    let real=0,imaginary=0;
    for(const [index,sample] of attenuated.entries()){
      const angle=2*Math.PI*hz*index/rate;
      real+=sample*Math.cos(angle);
      imaginary+=sample*Math.sin(angle);
    }
    const power=real*real+imaginary*imaginary;
    if(power>strongest.power)strongest={power,hz};
  }
  assert.ok(strongest.power>.01,'De lage A van het akkoord is hoorbaar.');
  return strongest.hz;
}

async function runPracticeEffectsAudio({output,report,step,evaluate,until,action,click,openProject,projectBytes,screenshot}) {
  const practice = {mode:'score',firstMeasure:1,lastMeasure:variants.length,bpm,followTempo:false,
    tempoPercent:100,click:true,backing:true,loops:1,countInBars:0,clickOffsetMs:0};
  const seconds = variants.length*barSeconds;
  await installPlaybackCapture(evaluate,{stereo:true});
  const captures=[];
  for (const affected of [false,true]) {
    const name=affected?'Met-effecten':'Zonder-effecten';
    const filename=path.join(output,`${name}.guitarist`);
    await fs.writeFile(filename,projectBytes(scoreFor(affected),'guitar',{mode:'original',notation:'staff'},practice));
    await step(`Gitaar op ${bpm} BPM opnemen in Oefenen · ${name.toLowerCase()}`,async()=>{
      await openProject(filename);
      if(affected){
        await action('ribbon:compose');
        const clearSelection='[data-action="clear-selection"]';
        for(const [noteId,group,tool] of [[7,'dynamics','fade-out'],[8,'string-techniques','release']]){
          await click(`#sheet [data-note-id="source:${noteId}"][role="button"]`);
          await action(`composition-group:${group}`);
          const control=`dialog[open] [data-composition-tool="${tool}"]`;
          await click(control);
          await until(`document.querySelector(${JSON.stringify(control)})?.getAttribute("aria-pressed")==="true"`,
            `Arrangement heeft ${tool} toegevoegd aan de geselecteerde noot`);
          await click('dialog[open] button[value="close"]');
          if(await evaluate(`Boolean(document.querySelector(${JSON.stringify(clearSelection)}))`))await action('clear-selection');
        }
      }
      await until('document.querySelector("#transport-play:not([disabled])")!==null','Spelen in de onderbalk is klaar');
      if(affected&&screenshot)await screenshot('Effecten-in-Oefenen.png');
      const index=await evaluate('multitrackQa.runs.length');
      await evaluate(`multitrackQa.nextWindows=[[-.05,${seconds}]]`);
      await action('transport-play');
      await until(`multitrackQa.runs[${index}]?.closed===true`,'de gitaaropname is voltooid',45000);
      const run=await evaluate(`multitrackQa.runs[${index}]`);
      assert.deepEqual(run.banks,['classical-nylon-guitar']);
      assert.equal(run.rate,48000);
      assert.equal(run.worklets,1);
      assert.equal(run.clicks.length,variants.length*4);
      const first=run.clicks[0], firstFrame=Math.round(first*run.rate);
      const {origin,signals}=pcmWindow(run,first-.03,first+seconds-.04);
      const notesAt = bar => {
        const begin=firstFrame+Math.round(bar*barSeconds*run.rate);
        const end=begin+Math.round(barSeconds*run.rate);
        return run.renderedNotes.filter(note=>note.frame>=begin&&note.frame<end).map(note=>({...note,relativeFrame:note.frame-begin}));
      };
      assert.deepEqual(run.clicks.map(time=>Math.round(time*run.rate)-firstFrame),
        run.clicks.map((_,beat)=>Math.round(beat*beatSeconds*run.rate)));
      const clickOffsets=run.clicks.map((time,index)=>{
        const expected=Math.round(time*run.rate)-origin;
        return recordedClickFrame(signals[4],expected,run.clickShapes[run.clickShapeOf[index]])-expected;
      });
      assert.ok(clickOffsets.every(offset=>Math.abs(offset)<=1),`Opgenomen klik wijkt af van het sampleraster: ${clickOffsets}`);
      for (const [bar,{id}] of variants.entries()) {
        const firstMidi=affected&&id==='arpeggio'?57:midi;
        assert.ok(notesAt(bar).some(note=>note.midi===firstMidi&&note.relativeFrame===0),
          `De gitaar begint in maat ${bar+1} exact op de tel.`);
      }
      assert.ok(notesAt(4).some(note=>note.midi===45&&note.relativeFrame===0),'De lage akkoordnoot begint op dezelfde tel.');
      const audio=signals[5].map((sample,frame)=>(sample+signals[6][frame])*.5);
      function slice(bar,from,to) {
        const position=((from%beatSeconds)+beatSeconds)%beatSeconds;
        assert.ok(position>.035&&position+to-from<=beatSeconds+1e-7,
          'Elk analysevenster blijft tussen de kliksignalen.');
        const start=firstFrame-origin+Math.round((bar*barSeconds+from)*run.rate);
        const end=firstFrame-origin+Math.round((bar*barSeconds+to)*run.rate);
        return audio.subarray(start,end);
      }
      const pitches=(bar,positions)=>positions.map(at=>pitchFrom(slice(bar,at,at+.032),run.rate));
      const levels=(id,windows)=>windows.map(([from,to])=>rms(slice(indexById.get(id),from,to)));
      const file=`${name}-${bpm}-BPM.wav`;
      const preRoll=firstFrame-origin;
      const peak=await writeStereoWave(path.join(output,file),signals[5].subarray(preRoll),signals[6].subarray(preRoll),run.rate);
      assert.ok(peak>0&&peak<1,'De mix klinkt zonder oversturing.');
      captures.push({file,rate:run.rate,peak,clickOffsets,notes:variants.map((_,bar)=>notesAt(bar)),
        bend:pitches(0,pitchWindows),
        vibrato:pitches(1,[.065,.105,.145,.185,.225,.365,.405,.445,.485,.525,.655,.695]),
        tremoloIntensity:Math.sqrt(meanSquare(slice(2,.35,.565))),
        intensity:rms(slice(3,.041,.149)),
        chordLow:lowNoteFrom(slice(4,.36,.565),run.rate),
        whammy:pitches(5,pitchWindows),
        fade:levels('fade-out',[[.041,.15],[.65,.73]]),
        release:pitches(indexById.get('release'),[.41,.435,.699,.713]),
        fadeIn:levels('fade-in',[[.041,.11],[.64,.71]]),
        palmMute:levels('palm-mute',[[.041,.14],[.54,.59]]),
        staccato:levels('staccato',[[.041,.14],[.54,.59]]),
        pickup:levels('grace',[[-.028,-.006]]),
        hairpin:levels('hairpin',[.041,.341,.641,.941].map(start=>[start,start+.073])),
        strum:[[.037,.066],[.16,.22]].map(([from,to])=>spectralAmplitude(slice(indexById.get('arpeggio'),from,to),run.rate,440)),
        overlap:levels('grace-overlap',[[.65,.71]]),
        letRing:levels('let-ring',[[.041,.13],[.46,.56]]),
      });
      await evaluate(`multitrackQa.runs[${index}].blocks=[]`);
    });
  }
  await step('Frequentie, aanslagen en dynamiek vergelijken met dezelfde partij zonder effecten',async()=>{
    const [plain,affected]=captures;
    const bendDelta=affected.bend.map((pitch,index)=>cents(pitch,plain.bend[index]));
    const vibratoDelta=affected.vibrato.map((pitch,index)=>cents(pitch,plain.vibrato[index]));
    const vibratoSpread=Math.max(...vibratoDelta)-Math.min(...vibratoDelta);
    const tremoloFrames=affected.notes[2].filter(note=>note.midi===midi).map(note=>note.relativeFrame);
    const tremoloDb=dbRatio(affected.tremoloIntensity,plain.tremoloIntensity);
    const chordLowDelta=cents(affected.chordLow,plain.chordLow);
    const whammyDelta=affected.whammy.map((pitch,index)=>cents(pitch,plain.whammy[index]));
    const releaseDelta=affected.release.map((pitch,index)=>cents(pitch,plain.release[index]));
    const dbOf=name=>affected[name].map((level,index)=>rounded(dbRatio(level,plain[name][index])));
    const [earlyFadeDb,lateFadeDb]=dbOf('fade');
    const [earlyFadeIn,lateFadeIn]=dbOf('fadeIn');
    const arpeggioEvents=affected.notes[indexById.get('arpeggio')];
    const [held,grace]=affected.notes[indexById.get('grace-overlap')].filter(note=>note.midi===69);
    report.audio={bpm,sampleRate:affected.rate,recordingOffsetSeconds:0,files:captures.map(({file})=>file),
      timing:'Aanslagen en daadwerkelijk opgenomen klikgolven vergeleken met hetzelfde sampleraster.',
      largestClickErrorSamples:Math.max(...captures.flatMap(run=>run.clickOffsets.map(Math.abs))),
      guitarRmsDbfs:{windowSeconds:[.041,.149],ordinary:rounded(dbRatio(plain.intensity,1),2),pianissimo:rounded(dbRatio(affected.intensity,1),2)},
      mixPeakDbfs:{ordinary:rounded(dbRatio(plain.peak,1),2),effects:rounded(dbRatio(affected.peak,1),2)},
      effects:variants.map(({id,label})=>({id,label,...(id==='release'?{pitchMidi:69,pitchBeats:2.5}:{})})),bendDeltaCents:bendDelta.map(x=>rounded(x)),
      vibratoDeltaCents:vibratoDelta.map(x=>rounded(x)),vibratoSpreadCents:rounded(vibratoSpread),
      tremoloFrames,tremoloDb:rounded(tremoloDb),pianissimoDb:rounded(dbRatio(affected.intensity,plain.intensity)),
      unmarkedChordNoteDeltaCents:rounded(chordLowDelta),whammyDeltaCents:whammyDelta.map(x=>rounded(x)),
      authoredFadeOut:{earlyDb:earlyFadeDb,lateDb:lateFadeDb},
      releaseCents:releaseDelta.map(x=>rounded(x)),fadeInDb:dbOf('fadeIn'),palmMuteDb:dbOf('palmMute'),
      staccatoDb:dbOf('staccato'),pickupDb:dbOf('pickup')[0],crescendoDb:dbOf('hairpin'),
      arpeggio:{db:dbOf('strum'),midi:arpeggioEvents.map(note=>note.midi),milliseconds:arpeggioEvents.map(note=>rounded(note.relativeFrame/affected.rate*1000))},
      overlap:{lateDb:dbOf('overlap')[0],normalChannel:held?.channel,pickupChannel:grace?.channel},
      letRingDb:dbOf('letRing'),
    };
    const checks=[
      [bendDelta.every(delta=>Math.abs(delta-200)<15),'De bend stijgt twee halve tonen',report.audio.bendDeltaCents],
      [vibratoSpread>65&&vibratoSpread<145,'Breed vibrato beweegt rond de grondtoon',report.audio.vibratoSpreadCents],
      [tremoloFrames.length===20&&tremoloFrames.every((frame,index)=>frame===index*1800)&&tremoloDb>1,'Tremolo geeft twintig hoorbare aanslagen om de 37,5 ms',tremoloFrames],
      [report.audio.pianissimoDb<-5,'Pianissimo klinkt zachter',report.audio.pianissimoDb],
      [Math.abs(chordLowDelta)<15,'Ongemarkeerde akkoordnoot blijft op toon',report.audio.unmarkedChordNoteDeltaCents],
      [whammyDelta.every(delta=>Math.abs(delta+200)<15),'Tremolohendel daalt twee halve tonen',report.audio.whammyDeltaCents],
      [earlyFadeDb>-4&&lateFadeDb<earlyFadeDb-12,'Fade-out uit Arrangement sterft uit',report.audio.authoredFadeOut],
      [releaseDelta.slice(0,2).every(delta=>Math.abs(delta-200)<15)&&releaseDelta.slice(2).every(delta=>Math.abs(delta)<16),'Bend loslaten keert terug naar de grondtoon',report.audio.releaseCents],
      [earlyFadeIn<-14&&lateFadeIn>earlyFadeIn+12,'Fade-in komt hoorbaar op',report.audio.fadeInDb],
      [report.audio.palmMuteDb[1]<-5,'Palm mute dempt de uitklank',report.audio.palmMuteDb],
      [Math.abs(report.audio.staccatoDb[0])<1&&report.audio.staccatoDb[1]<-8,'Staccato behoudt de aanslag en verkort de uitklank',report.audio.staccatoDb],
      [Math.abs(report.audio.pickupDb)<1,'Fade-in laat de voorslag ongemoeid',report.audio.pickupDb],
      [report.audio.crescendoDb[1]<report.audio.crescendoDb[2]&&Math.abs(report.audio.crescendoDb[3])<1,'Na crescendo wint de expliciete piano',report.audio.crescendoDb],
      [report.audio.arpeggio.midi.join(',')==='57,61,69'&&report.audio.arpeggio.milliseconds.join(',')==='0,67.5,135'&&report.audio.arpeggio.db[0]<-4&&report.audio.arpeggio.db[1]>0,'Arpeggio zet de drie stemmen hoorbaar laag naar hoog in',report.audio.arpeggio],
      [held&&grace&&held.channel!==grace.channel&&Math.abs(report.audio.overlap.lateDb)<1,'Voorslag verkort de aangehouden gelijke toon niet',report.audio.overlap],
      [Math.abs(report.audio.letRingDb[0])<1&&report.audio.letRingDb[1]>8,'Laat uitklinken verlengt de hoorbare snaartrilling',report.audio.letRingDb],
    ];
    report.audio.checks=checks.map(([passed,what,value])=>({passed:Boolean(passed),what,value}));
    const failures=report.audio.checks.filter(check=>!check.passed);
    assert.equal(failures.length,0,JSON.stringify(failures));
  });
}

module.exports = {runPracticeEffectsAudio};
