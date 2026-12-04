import {playbackPreset} from './instruments.mjs';
import {RECORDED_TECHNIQUES,recordingAddress,recordingBank,recordingTechnique} from './recording-library.mjs';
import {recordingGain} from './recording-gain.mjs';
import {tenorSlideEvents,tromboneTransitions} from './trombone-transitions.mjs';
import {EFFECT_WHEEL_RANGE,practiceToneAutomation,practiceToneEffects} from './practice-tone-effects.mjs';
import {PRACTICE_EQ_FREQUENCIES,practiceMix} from './practice-mix.mjs';

const recentRecordings = new Map();
const cacheLimit = 64 * 1024 * 1024;
const msBasic = Object.freeze({id:'ms-basic',name:'MS Basic',file:'MS Basic.sf3',bytes:51278610});

function playbackBank(preset) {
  if (!preset.generic) return recordingBank(preset);
  return {...preset,name:preset.label,sourceBank:msBasic,range:[0,127],pitch:preset.isDrum?'unpitched':'pitched'};
}

const loadSource = bank => bank.sourceBank ?? bank;

async function recordingData(bank) {
  let cached = recentRecordings.get(bank.id);
  if (!cached) {
    cached = {bytes:bank.bytes, ready:fetch(new URL(`soundfonts/${bank.file}`,document.baseURI)).then(async response=>{
      if (!response.ok) throw Error(`De opname van ${bank.name} is niet beschikbaar.`);
      const data = await response.arrayBuffer();
      if (data.byteLength !== bank.bytes) throw Error(`De opname van ${bank.name} is onvolledig.`);
      return data;
    }).catch(error=>{
      if (recentRecordings.get(bank.id) === cached) recentRecordings.delete(bank.id);
      throw error;
    })};
  }
  recentRecordings.delete(bank.id);
  recentRecordings.set(bank.id,cached);
  let size = [...recentRecordings.values()].reduce((total,item)=>total+item.bytes,0);
  for (const [id,item] of recentRecordings) {
    if (size <= cacheLimit) break;
    recentRecordings.delete(id);
    size -= item.bytes;
  }
  // The AudioWorklet receives ownership of the buffer supplied to it.
  return (await cached.ready).slice(0);
}

function noteKey(bank,midi) {
  if (bank.keys && !bank.keys.includes(midi)) return bank.playbackKey;
  if (midi < bank.range[0] || midi > bank.range[1]) return bank.playbackKey;
  return midi;
}
const playableKey=(bank,note)=>noteKey(bank,note.midi)??noteKey(bank,note.originalMidi);

const marksFor = note => [...(note.expression?.articulations??[]),...(note.expression?.techniques??[])];
const effectTail = .26;
const nylonRecordingId = 'classical-nylon-guitar';
export const NYLON_RECORDING_GAIN_DB = 16;

function equalizerUpdate(settings,previous) {
  const {eq,lowDb,midDb,highDb,preampDb=0}=settings;
  if (!previous) {
    if (!preampDb && !(eq ? eq.some(Boolean) : lowDb || midDb || highDb)) return;
  } else if ((previous.preampDb??0)===preampDb) {
    if (eq && previous.eq && eq.every((gain,index)=>gain===previous.eq[index])) return;
    if (!eq && !previous.eq && lowDb===previous.lowDb && midDb===previous.midDb && highDb===previous.highDb) return;
  }
  return eq ? {eq,frequencies:PRACTICE_EQ_FREQUENCIES,preampDb} : {lowDb,midDb,highDb,preampDb};
}

export function recordingNoteVelocity(note,bank) {
  const value = Math.max(1,Math.min(127,note.velocity==null?88:note.velocity<=1?note.velocity*127:note.velocity));
  // The fingerstyle bank has one recorded layer. Keep a smooth rise between
  // soft levels and preserve medium and full-strength attacks as recorded.
  return Math.round(bank.id===nylonRecordingId&&value<78?value+.8*value*(1-value/78):value);
}

/** Sample playback shares its clock and note boundaries with the metronome. */
export async function createInstrumentPlayer(context,destination,program=24,{tracks,activePartId,notes=[],mix={},onLoadProgress,onRecordingNotice}={}) {
  const settingsOf=id=>Object.hasOwn(mix,id)?mix[id]:{};
  let instrument = playbackPreset(program);
  const parts = tracks?tracks.map(track=>({id:track.id,name:track.name,
    preset:track.id===activePartId?instrument:playbackPreset(track.instrumentPreset)})):[{id:undefined,preset:instrument}];
  const activeId = tracks?activePartId:undefined;
  const noteGroups = Map.groupBy(notes,note=>tracks?note.partId:undefined);
  const toneEffects=practiceToneEffects(notes), lanesByNote=new WeakMap();
  const routes = new Map(parts.map(({id,preset},channel)=>[id,{channel,preset,bank:playbackBank(preset),
    mix:practiceMix(settingsOf(tracks?id:activePartId)),techniques:new Map(),effects:new Map(),switchVersion:0}]));
  const unavailable = new Map();
  function setAvailability(id,message) {
    const partId = id ?? activePartId;
    if(message)unavailable.set(partId,message);
    else unavailable.delete(partId);
  }
  const reportAvailability = () => onRecordingNotice?.(new Map(unavailable));
  let requiredChannels = parts.length;
  for (const [id,route] of routes) {
    if (!route.bank && noteGroups.has(id)) {
      setAvailability(id,`Geen opname voor ${route.preset.label}.`);
    }
    for (const note of noteGroups.get(id)??[]) {
      const marks=marksFor(note).filter(mark=>RECORDED_TECHNIQUES.includes(mark));
      for (const technique of marks) {
        if (!route.techniques.has(technique)) {
          route.techniques.set(technique,{channel:requiredChannels++});
        }
      }
      const hasAutomation=toneEffects.has(note);
      // An auxiliary note may occupy the same MIDI key as a sustained voice.
      // The synth releases overlapping notes on a channel in attack order.
      if(!hasAutomation&&!(note.ornamental&&note.originalMidi!==undefined))continue;
      const group=`${hasAutomation?'automation':'auxiliary'}:${marks.join('|')}`;
      if(!route.effects.has(group))route.effects.set(group,[]);
      const lanes=route.effects.get(group);
      let lane=lanes.find(candidate=>candidate.available<=note.time);
      if(!lane){lane={channel:requiredChannels++,marks};lanes.push(lane);}
      lane.available=note.time+note.duration+(hasAutomation?effectTail:0);
      lanesByNote.set(note,lane);
    }
  }
  const needed = new Set(),bankGroups=[];
  for (const [id,route] of routes) {
    const {bank,techniques}=route;
    if(!bank||!noteGroups.has(id))continue;
    const sources=new Set([loadSource(bank)]);
    for (const technique of techniques.keys()) {
      const variant = recordingTechnique(bank,technique);
      if (variant) sources.add(variant);
    }
    bankGroups.push({id,route,sources:[...sources]});
    for(const source of sources)needed.add(source);
  }
  const initial = new Map([...needed].map(bank=>[bank,recordingData(bank).catch(()=>null)]));
  const [{WorkletSynthesizer}] = await Promise.all([import('spessasynth_lib'),
    context.audioWorklet.addModule(new URL('audio/spessasynth_processor.min.js',document.baseURI).href)]);
  if (context.state === 'closed') throw Error('Afspelen is gestopt.');
  const synth = new WorkletSynthesizer(context);
  const loaded = new Set(),loading = new Map();
  let timer,stopped = false,loadTail = Promise.resolve();
  let cancelLoads;
  const cancelled = new Promise(resolve=>{cancelLoads=resolve;});
  function stop() {
    if(stopped)return;
    stopped=true;
    cancelLoads();
    synth.stopAll(true);
    synth.destroy();
  }
  function load(presetBank) {
    const bank=loadSource(presetBank);
    if (loaded.has(bank)) return Promise.resolve();
    if (loading.has(bank)) return loading.get(bank);
    const data = initial.get(bank)??recordingData(bank).catch(()=>null);
    // The SoundFont manager acknowledges requests in order.
    const pending = loadTail.then(async()=>{
      const bytes = await Promise.race([data,cancelled]);
      if (stopped || context.state === 'closed') return;
      if (!bytes) throw Error(`De opname van ${bank.name} kon niet worden geladen.`);
      await Promise.race([synth.soundBankManager.addSoundBank(bytes,bank.id),cancelled]);
      if(!stopped)loaded.add(bank);
    }).finally(()=>{
      initial.delete(bank);
      loading.delete(bank);
    });
    loadTail = pending.catch(()=>{});
    loading.set(bank,pending);
    return pending;
  }
  let slides;
  const bentChannels = new Map();
  function applyMix(channel,bank,settings,previous) {
    const channelState = synth.midiChannels[channel];
    if(!previous||previous.volume!==settings.volume||previous.muted!==settings.muted){
      // A gain of zero retains the sustained note for a live unmute.
      channelState.setSystemParameter('gain',settings.muted?0:recordingGain(bank)*settings.volume/100);
    }
    if(!previous||previous.pan!==settings.pan) channelState.setSystemParameter('pan',settings.pan/100);
    const update=equalizerUpdate(settings,previous);
    if (update) synth.post({type:'guitaristPartEQ',channelNumber:channel,data:update});
  }
  function assign(channel,bank,route,expressive=false) {
    const tenor = bank.id==='tenor-trombone'&&!expressive;
    if (tenor||bentChannels.has(channel)) {
      for (const time of bentChannels.get(channel)??[]) if (time>=context.currentTime) synth.pitchWheel(channel,8192,{time});
      synth.pitchWheel(channel,8192);
      if (tenor) {
        slides??=tromboneTransitions(notes);
        bentChannels.set(channel,[]);
      } else bentChannels.delete(channel);
    }
    // Channel 10 has initial percussion state even when the first bank is
    // melodic. The off/on transition sets the expected patch mode explicitly.
    const channelState = synth.midiChannels[channel];
    channelState.setDrums(false);
    if (bank.isDrum) channelState.setDrums(true);
    const {bankMSB,bankLSB,program} = recordingAddress(bank);
    synth.controllerChange(channel,0,bankMSB);
    synth.controllerChange(channel,32,bankLSB);
    synth.programChange(channel,program);
    if(expressive)synth.pitchWheelRange(channel,EFFECT_WHEEL_RANGE);
    synth.controllerChange(channel,7,100);
    synth.controllerChange(channel,10,64);
    applyMix(channel,bank,route.mix);
  }
  const routeChannels = route => [route,...route.techniques.values(),...[...route.effects.values()].flat()];
  function prepareRoute(route) {
    if (!route.bank||!loaded.has(loadSource(route.bank))) return;
    assign(route.channel,route.bank,route);
    for (const [technique,variant] of route.techniques) {
      const recording=recordingTechnique(route.bank,technique);
      variant.bank = loaded.has(recording)?recording:undefined;
      assign(variant.channel,variant.bank??route.bank,route);
    }
    for(const lanes of route.effects.values())for(const lane of lanes){
      const mark=lane.marks.findLast(value=>route.techniques.get(value)?.bank);
      lane.bank=mark?route.techniques.get(mark).bank:route.bank;
      assign(lane.channel,lane.bank,route,true);
    }
  }
  function routeByPart(partId) {
    return routes.get(tracks?partId:partId===activePartId?undefined:partId);
  }
  function routeFor(note) {
    const route = routes.get(tracks?note.partId:undefined);
    const lane=lanesByNote.get(note);
    if(lane)return lane;
    const technique = note.expression&&marksFor(note).findLast(mark=>route?.techniques.get(mark)?.bank);
    return technique?route.techniques.get(technique):route;
  }
  try {
    synth.connect(destination);
    synth.setLogLevel(false,true,false);
    await Promise.race([
      (async()=>{
        await synth.isReady;
        let completed=0;
        onLoadProgress?.({completed,total:bankGroups.length});
        await Promise.all(bankGroups.map(async ({id,route,sources})=>{
          const [base] = await Promise.allSettled(sources.map(load));
          if(base.status==='rejected'){
            setAvailability(id,`De klank ${route.bank.name} kon niet worden geladen.`);
            route.bank=undefined;
          }
          if(!stopped&&context.state!=='closed')onLoadProgress?.({completed:++completed,total:bankGroups.length});
        }));
        const missing = requiredChannels-synth.midiChannels.length;
        if (missing>0) await new Promise(resolve=>{
          synth.eventHandler.addEvent('channelAdded','practice-channels',()=>{
            if (synth.midiChannels.length>=requiredChannels) resolve();
          });
          for(let count=0;count<missing;count++)synth.addNewChannel();
        });
      })(),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('De instrumentopnamen konden niet op tijd worden geladen.')),30000);}),
    ]);
    if (context.state==='closed') throw Error('Afspelen is gestopt.');
    for(const route of routes.values()) prepareRoute(route);
    if(unavailable.size)reportAvailability();
    const outsideRange=new Map();
    for(const note of notes){
      const bank=routeFor(note)?.bank;
      if(bank&&playableKey(bank,note)===undefined)outsideRange.set(bank.name,(outsideRange.get(bank.name)??0)+1);
    }
    return {
      instrument,synth,outsideRange,
      setPartMix(partId,settings) {
        const route=routeByPart(partId);
        if(stopped||!route?.bank)return false;
        const previous=route.mix;
        route.mix=practiceMix({...previous,...settings});
        for (const candidate of routeChannels(route)) applyMix(candidate.channel,candidate.bank??route.bank,route.mix,previous);
        return true;
      },
      setProgram(value) { return this.setPartProgram(activePartId,value); },
      async setPartProgram(partId,value) {
        const route=routeByPart(partId);
        if(stopped||!route)return false;
        const preset=playbackPreset(value),version=++route.switchVersion;
        const bank=playbackBank(preset);
        const id=tracks?partId:undefined;
        if(!bank){
          for(const candidate of routeChannels(route)){
            synth.controllerChange(candidate.channel,120,0);
            synth.midiChannels[candidate.channel].setSystemParameter('gain',0);
            candidate.bank=undefined;
          }
          route.preset=preset;
          if(route===routes.get(activeId)) this.instrument=instrument=preset;
          setAvailability(id,`Geen opname voor ${preset.label}.`);
          reportAvailability();
          return true;
        }
        const variants=[...route.techniques.keys()].map(mark=>recordingTechnique(bank,mark)).filter(Boolean);
        await load(bank);
        await Promise.allSettled(variants.map(load));
        if(stopped||version!==route.switchVersion)return false;
        for(const candidate of routeChannels(route))synth.controllerChange(candidate.channel,120,0);
        route.bank=bank;
        route.preset=preset;
        prepareRoute(route);
        if(route===routes.get(activeId)) this.instrument=instrument=preset;
        setAvailability(id,null);
        reportAvailability();
        return true;
      },
      schedule(note,onset,duration,scoreEnd,timeScale=1) {
        const route=routeFor(note);
        if(!route?.bank)return;
        const {channel,bank}=route,midi=playableKey(bank,note);
        if(midi===undefined)return;
        const rate=context.sampleRate;
        const end=scoreEnd??Math.round((onset+Math.min(duration,note.duration))*rate)/rate;
        if(onset<context.currentTime-1/rate)throw Error('Een instrumentinzet miste de audioklok. Start de passage opnieuw.');
        if(end<=onset+.005)return;
        const velocity=recordingNoteVelocity(note,bank);
        const effect=toneEffects.get(note);
        if(effect){
          const scaledEffect=timeScale!==1&&effect.practiceGain?{...effect,practiceGain:{...effect.practiceGain,seconds:effect.practiceGain.seconds*timeScale}}:effect;
          const {filter,events}=practiceToneAutomation(scaledEffect,end-onset,{recordedVibrato:bank.technique==='vibrato',
            percussion:bank.isDrum||bank.pitch==='unpitched',
            effectOffset:note.effectOffset===undefined?undefined:note.effectOffset*timeScale,
            effectDuration:note.effectDuration===undefined?undefined:note.effectDuration*timeScale});
          synth.controllerChange(channel,74,filter,{time:onset});
          for(const event of events){
            const time=Math.round((onset+event.time)*rate)/rate;
            if(event.pitch!==undefined)synth.pitchWheel(channel,event.pitch,{time});
            if(event.volume!==undefined)synth.controllerChange(channel,11,event.volume,{time});
          }
          if(effect.harmonic&&!bank.isDrum&&bank.pitch!=='unpitched'&&noteKey(bank,midi+12)===midi+12){
            synth.noteOn(channel,midi+12,Math.max(6,Math.round(velocity*.46)),{time:onset});
            synth.noteOff(channel,midi+12,{time:end});
          }
        }
        synth.noteOn(channel,midi,velocity,{time:onset});
        synth.noteOff(channel,midi,{time:end});
        const slide=!effect&&bank.id==='tenor-trombone'?slides?.get(note):undefined;
        if(slide&&duration>=note.duration*timeScale){
          const queued=bentChannels.get(channel).filter(time=>time>=context.currentTime);
          const transition=timeScale===1?slide:{...slide,seconds:slide.seconds*timeScale};
          for(const {time,value} of tenorSlideEvents(transition,end,rate)){
            synth.pitchWheel(channel,value,{time});
            queued.push(time);
          }
          bentChannels.set(channel,queued);
        }
      },
      stop,
    };
  } catch(error) {
    stop();
    throw error;
  } finally {
    clearTimeout(timer);
    synth.eventHandler.removeEvent('channelAdded','practice-channels');
  }
}
