'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {installPlaybackCapture,pcmWindow,writeStereoWave} = require('./multitrack-playback.cjs');

const q=selector=>`document.querySelector(${JSON.stringify(selector)})`;
const control=(partId,field)=>`#practice-mixer [data-mixer-row="${partId}"] [data-mix-field="${field}"]`;
const toggle=partId=>`[data-action="mix-mute:${encodeURIComponent(partId)}"]`;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const percent='[name="transportTempoPercent"]';
const pause='#transport-pause';
const countdown='#transport-countdown';
const countValue=countdown+' b';

function fixture() {
  const tempo=120, bars=5;
  const measures=Array.from({length:bars},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4}));
  const notes=(midi,duration)=>Array.from({length:bars*4},(_,beat)=>({midi,beat,duration,velocity:88}));
  const score={title:'Mixerproef · gitaar en trombone',key:'C',tempo,measures,parts:[
    {id:'guitar',name:'Nylongitaar',instrument:'guitar',program:24,tuning:[40,45,50,55,59,64],notes:notes(69,.7),chords:[]},
    {id:'brass',name:'Tenortrombone',instrument:'trombone',program:57,notes:notes(51,.8),chords:[]},
  ]};
  const practice={mode:'score',firstMeasure:1,lastMeasure:bars,bpm:tempo,followTempo:false,
    tempoPercent:100,click:true,backing:true,loops:1,countInBars:1,clickOffsetMs:0};
  return {score,practice};
}

async function runPracticeMixer({output,report,step,evaluate,until,action,click,drag,fill,key,project,openProject,screenshot,projectBytes}) {
  const {score,practice}=fixture();
  const filename=path.join(output,'Mixerproef.guitarist');
  await fs.writeFile(filename,projectBytes(score,'guitar',{mode:'original',notation:'staff'},practice));
  const value=selector=>evaluate(`${q(selector)}?.value`);
  const pressed=selector=>evaluate(`${q(selector)}?.getAttribute('aria-pressed')`);
  const visible=selector=>`${q(selector)}?.getClientRects().length>0`;
  const dialog='dialog[open]';
  const picker=`${dialog} [data-recording-selector]`;
  const list=level=>`${picker} [data-recording-list="${level}"]`;
  const choice=(level,id)=>`${list(level)} [data-recording-choice="${id}"]`;
  const selected=level=>`${list(level)} [data-recording-choice][aria-pressed="true"]`;
  const selection=level=>evaluate(`${q(selected(level))}?.dataset.recordingChoice`);
  const selectedLabel=level=>evaluate(`${q(selected(level))}?.innerText.trim()`);
  const instrument=`${picker} input[name="instrumentPreset"]`;
  const choose=async(level,id)=>{
    await click(choice(level,id));
    assert.equal(await selection(level),id);
  };
  const preamp=`${dialog} [data-eq-preamp]`;
  const node=index=>`${dialog} [data-eq-chart] [data-eq-node="${index}"]`;
  const allNodes=`${dialog} [data-eq-chart] [data-eq-node]`;
  const curve=`${dialog} [data-eq-curve]`;
  const eqValues=()=>evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(allNodes)}),node=>Number(node.getAttribute('aria-valuenow')))`);
  const savedEq=[3,0,0,0,-2,0,0,0,4,0];
  const range=async(partId,field,keyName,expected)=>{
    const selector=control(partId,field);
    await click(selector);
    await key(keyName);
    assert.equal(Number(await value(selector)),expected);
  };

  await step('Onderbalk bevat speeltempo en pauze. De mixer opent naast het blad',async()=>{
    await openProject(filename);
    assert.equal(await evaluate(`Boolean(${q('#tab-practice')})`),false);
    await until(visible(percent),'het tempo-percentage in de onderbalk');
    await until(visible(pause),'de pauzeknop in de onderbalk');
    await click('[data-action="mixer-toggle"]');
    await until(visible(control('guitar','volume')),'het gitaarvolume in de mixer');
    await until(visible(control('brass','volume')),'het trombonevolume in de mixer');
    assert.equal(await evaluate(`document.querySelectorAll('#practice-mixer [data-mixer-row]').length`),2);
    for(const id of ['guitar','brass']){
      assert.deepEqual(await evaluate(`[${q(control(id,'volume'))}.min,${q(control(id,'volume'))}.max]`),['0','200']);
      assert.deepEqual(await evaluate(`[${q(control(id,'pan'))}.min,${q(control(id,'pan'))}.max]`),['-100','100']);
    }
    await range('guitar','volume','End',200);
    await range('guitar','pan','Home',-100);
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'true');
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'false');
    await fill(percent,'80','Enter');
    assert.equal(await value(percent),'80');
    await screenshot('Mixer-onderbalk.png');
  });

  await step('Drie zichtbare lijsten filteren op categorie en type, en de grafische EQ blijft bewaard',async()=>{
    await action('mix-properties:guitar');
    await until(visible(list('recording')),'opnamelijst voor dit instrument');
    for(const level of ['category','type','recording']){
      assert.ok(await evaluate(visible(list(level))),`${level} is direct zichtbaar`);
      assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify(selected(level))}).length`),1);
      assert.ok(await evaluate(`Array.from(${q(list(level))}.querySelectorAll('[data-recording-choice]')).every(button=>{
        const icon=button.querySelector('svg[aria-hidden="true"]');
        return button.tagName==='BUTTON'&&icon?.getBoundingClientRect().width>0;
      })`),`Iedere keuze in ${level} toont een icoon op een knop`);
    }
    assert.equal(await evaluate(`${q(picker)}.querySelector('select')===null`),true);
    assert.ok(await evaluate(`(() => {
      const category=${q(list('category'))}.getBoundingClientRect();
      const type=${q(list('type'))}.getBoundingClientRect();
      const recording=${q(list('recording'))}.getBoundingClientRect();
      return category.right<=type.left&&type.right<=recording.left&&
        category.top===type.top&&type.top===recording.top;
    })()`),'De drie lijsten staan naast elkaar in het normale venster');
    assert.equal(await selection('category'),'strings');
    assert.equal(await selection('type'),'gitaar');
    assert.match(await selectedLabel('recording'),/Klassieke gitaar · nylon$/);
    await choose('category','wind');
    assert.equal(await evaluate(`${q(choice('type','gitaar'))}===null`),true);
    await choose('type','saxofoon');
    assert.equal(await evaluate(`${q(choice('recording','gc:classical-nylon-guitar'))}===null`),true);
    const vibrato='gc:alto-sax-eb-vibrato';
    const saxChoices=await evaluate(`Array.from(${q(list('recording'))}.querySelectorAll('[data-recording-choice]'),button=>button.dataset.recordingChoice)`);
    const defaultSax=await selection('recording');
    const vibratoIndex=saxChoices.indexOf(vibrato);
    assert.ok(vibratoIndex>=0);
    await key('Tab');
    assert.equal(await evaluate('document.activeElement.dataset.recordingChoice'),defaultSax);
    await key('Home');
    assert.equal(await evaluate('document.activeElement.dataset.recordingChoice'),saxChoices[0]);
    for(let index=0;index<vibratoIndex;index++)await key('ArrowDown');
    assert.equal(await evaluate('document.activeElement.dataset.recordingChoice'),vibrato);
    assert.equal(await selection('recording'),defaultSax);
    await key('Enter');
    assert.equal(await selection('recording'),vibrato);
    assert.match(await selectedLabel('recording'),/Altsaxofoon.*vibrato/);
    await choose('category','strings');
    await choose('type','gitaar');
    const candidate='gc:classical-nylon-guitar-pick';
    await choose('recording',candidate);
    assert.equal(await value(instrument),candidate);
    const eqSummary=`${dialog} [data-eq-disclosure]>summary`;
    const sampleButton=`${dialog} [data-sample-play]`;
    assert.equal(await evaluate(`${q(`${dialog} [data-eq-disclosure]`)}.open`),false,'Equalizer begint ingeklapt');
    await click(sampleButton);
    await until(`${q(sampleButton)}.getAttribute('aria-pressed')==='true'`,'Beluister de gekozen opname');
    await until(`${q(sampleButton)}.getAttribute('aria-pressed')==='false'`,'Het luistervoorbeeld is afgerond');
    assert.equal(await evaluate(`${q(`${dialog} [data-sample-status]`)}.textContent`),'');
    assert.equal(await value(instrument),candidate,'Beluisteren schrijft geen andere opname');
    await click(eqSummary);

    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(allNodes)}),node=>node.getAttribute('aria-label'))`),
      [70,180,320,600,1000,3000,6000,12000,14000,16000].map(value=>`${value} Hz`));
    const flat=await evaluate(`${q(curve)}.getAttribute('points')`);
    assert.equal(flat.trim().split(/\s+/).length,10);
    await drag(node(1),0,-28);
    const lifted=(await eqValues())[1];
    assert.ok(lifted>=3&&lifted<=5,`De muissleep verhoogt de 180 Hz-band ongeveer 4 dB (${lifted} dB gemeten).`);
    assert.notEqual(await evaluate(`${q(curve)}.getAttribute('points')`),flat);
    await key('Backspace');
    assert.equal((await eqValues())[1],0);
    assert.equal(await evaluate(`${q(curve)}.getAttribute('points')`),flat);
    for(const [index,level] of [[0,3],[4,-2],[8,4]]){
      await click(node(index));
      for(let press=0;press<Math.abs(level);press++)await key(level<0?'ArrowDown':'ArrowUp');
    }
    assert.deepEqual(await eqValues(),savedEq);
    assert.notEqual(await evaluate(`${q(curve)}.getAttribute('points')`),flat);
    await click(preamp);
    await key('End');
    assert.equal(await value(preamp),'12');
    await screenshot('Mixer-instrumenteigenschappen.png');
    await click(`${dialog} button[value="apply"]`);
    await until(`!${q(dialog)}`,'instrumenteigenschappen toegepast');
    const saved=await project('Mixerproef-opgeslagen.guitarist');
    assert.equal(saved.practice.tempoPercent,80);
    const guitarMix=saved.practice.mix;
    assert.equal(guitarMix.volume,200);
    assert.equal(guitarMix.pan,-100);
    assert.equal(saved.practice.instrumentPreset,candidate);
    assert.deepEqual(guitarMix.eq,savedEq);
    assert.equal(guitarMix.preampDb,12);
    const brassMix=saved.partStates.brass.practice.mix;
    assert.equal(brassMix.muted,false);
    await openProject(path.join(output,'Mixerproef-opgeslagen.guitarist'));
    assert.equal(await value(percent),'80');
    assert.equal(await value(control('guitar','volume')),'200');
    assert.equal(await value(control('guitar','pan')),'-100');
    await action('mix-properties:guitar');
    await until(visible(list('recording')),'eigenschappen na heropenen');
    assert.equal(await selection('recording'),candidate);
    assert.equal(await value(instrument),candidate);
    assert.deepEqual(await eqValues(),savedEq);
    assert.equal(await value(preamp),'12');
    await click(eqSummary);
    await click(`${dialog} [data-eq-reset]`);
    assert.deepEqual(await eqValues(),Array(10).fill(0));
    await click(preamp);
    await key('Home');
    assert.equal(await value(preamp),'-12');
    await choose('category','percussion');
    await choose('type','xylofoon');
    assert.equal(await value(instrument),'gc:xylophone');
    await click(`${dialog} button[value="cancel"]`);
    await until(`!${q(dialog)}`,'eigenschappendialoog geannuleerd');
    await action('mix-properties:guitar');
    await until(visible(list('recording')),'eigenschappen na annuleren');
    assert.equal(await selection('category'),'strings');
    assert.equal(await selection('type'),'gitaar');
    assert.equal(await selection('recording'),candidate);
    assert.equal(await value(instrument),candidate);
    assert.deepEqual(await eqValues(),savedEq);
    assert.equal(await value(preamp),'12');
    await key('Escape');
    await until(`!${q(dialog)}`,'eigenschappendialoog is gesloten');
  });

  await step('Aftellen, pauzeren en live dempen werken op dezelfde opnameklok',async()=>{
    await openProject(filename);
    await fill(percent,'80','Enter');
    await installPlaybackCapture(evaluate,{stereo:true});
    await evaluate(`(() => {
      const CaptureAudio=window.AudioContext;
      window.AudioContext=class extends CaptureAudio {
        constructor(...args){super(...args);window.mixerQaContext=this;}
      };
      return true;
    })()`);
    await action('transport-play');
    await until(`${visible(countdown)}&&/^[1-4]$/.test(${q(countValue)}.textContent.trim())`, 'zichtbaar aftelsymbool');
    const startingCount=await evaluate(`${q(countValue)}.textContent.trim()`);
    await click(pause);
    await until('window.mixerQaContext?.state==="suspended"','de audioklok is gepauzeerd');
    const frozen=await evaluate(`({time:mixerQaContext.currentTime,count:${q(countValue)}.textContent.trim()})`);
    await sleep(550);
    assert.deepEqual(await evaluate(`({time:mixerQaContext.currentTime,count:${q(countValue)}.textContent.trim()})`),frozen);
    await screenshot('Mixer-aftellen-gepauzeerd.png');
    await click(pause);
    await until('window.mixerQaContext?.state==="running"&&mixerQaContext.currentTime>'+frozen.time,'dezelfde audioklok is hervat');

    const origin=await evaluate('multitrackQa.runs[0].clicks[0]');
    const period=60/(120*.8),bar=period*4;
    const clock=()=>evaluate('mixerQaContext.currentTime');
    const at=seconds=>until(`mixerQaContext.currentTime>=${seconds}`,'de geplande audiostand');
    await at(origin+bar+.78);
    const beforeMute=await clock();
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'true');
    const mutedAt=await clock();
    await at(mutedAt+1.25);
    const beforeVolume=await clock();
    await range('guitar','volume','End',200);
    const raisedAt=await clock();
    await at(raisedAt+1.25);
    const beforePan=await clock();
    await range('guitar','pan','Home',-100);
    const pannedAt=await clock();
    await at(pannedAt+1.25);
    const beforeUnmute=await clock();
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'false');
    const unmutedAt=await clock();
    await at(unmutedAt+1.25);
    await action('practice-stop');
    const run=await evaluate('multitrackQa.runs[0]');
    assert.deepEqual([...run.banks].sort(),['classical-nylon-guitar','tenor-trombone']);
    assert.ok(run.clicks.every((time,index)=>Math.abs(time-(origin+period*index))<1/run.rate),
      'Het tempopercentage maakt 96 BPM en de klikinterval blijft ook over een pauze gelijk.');
    const last=run.captureEnd/run.rate;
    const {signals,origin:pcmStart}=pcmWindow(run,origin,last);
    const rms=(data,begin,end)=>{
      const samples=data.subarray(Math.round(begin*run.rate)-pcmStart,Math.round(end*run.rate)-pcmStart);
      return Math.sqrt(samples.reduce((sum,sample)=>sum+sample*sample,0)/samples.length);
    };
    const readBeat=(begin,end,track)=>{
      const pulse=run.clicks.find(time=>time>=begin&&time+.4<end);
      assert.ok(Number.isFinite(pulse),'Er is een volledige opgenomen tel in dit meetvenster.');
      return rms(signals[track],pulse+.14,pulse+.38);
    };
    const normal=readBeat(origin+bar-.001,beforeMute,1);
    const muted=readBeat(mutedAt+.05,beforeVolume,1);
    const restored=readBeat(unmutedAt+.05,last,1);
    const unmutedGuitar=readBeat(mutedAt+.05,beforeVolume,0);
    const raisedGuitar=readBeat(raisedAt+.05,beforePan,0);
    const guitarBoostDb=20*Math.log10(raisedGuitar/unmutedGuitar);
    const pannedLeft=readBeat(pannedAt+.05,beforeUnmute,5),pannedRight=readBeat(pannedAt+.05,beforeUnmute,6);
    const panDifferenceDb=20*Math.log10(pannedLeft/Math.max(pannedRight,1e-9));
    assert.ok(normal>.001&&restored>.001&&unmutedGuitar>.001,'Beide instrumenten zijn hoorbaar en de gitaar blijft spelen bij een gedempte trombone.');
    assert.ok(muted<normal*.02,'Live dempen zet het audiokanaal van de trombone stil.');
    assert.ok(Math.abs(20*Math.log10(restored/normal))<1.5,'De trombone keert na live ontdempen terug op hetzelfde niveau.');
    assert.ok(Math.abs(guitarBoostDb-6.02)<1,`Verdubbeld gitaarvolume meet ${guitarBoostDb.toFixed(2)} dB extra.`);
    assert.ok(panDifferenceDb>4,`L/R op links klinkt ${panDifferenceDb.toFixed(2)} dB sterker links.`);
    assert.equal(await pressed(toggle('brass')),'false');
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'true');
    await click(toggle('brass'));
    assert.equal(await pressed(toggle('brass')),'false');
    const audio='Mixer-live-96-BPM.wav';
    const peak=await writeStereoWave(path.join(output,audio),signals[5],signals[6],run.rate);
    assert.ok(peak>0&&peak<1,'De uiteindelijke stereomix blijft onder digitaal vol niveau.');
    report.audio={bpm:96,startingCount,pausedCount:frozen.count,pausedClock:frozen.time,
      rms:{brass:normal,brassMuted:muted,brassRestored:restored,guitarDuringMute:unmutedGuitar,pannedLeft,pannedRight},guitarBoostDb,panDifferenceDb,file:audio,peak};
  });
}

module.exports={runPracticeMixer};
