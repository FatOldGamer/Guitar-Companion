const abortError = () => new DOMException('De microfooncontrole is gestopt.','AbortError');

/** A level check requests audio only when explicitly started by its caller. */
export async function startInputCheck({onLevel = ()=>{},onError = ()=>{},signal,dependencies = {}} = {}) {
  if (signal?.aborted) throw abortError();
  const getUserMedia = dependencies.getUserMedia ??
    globalThis.navigator?.mediaDevices?.getUserMedia?.bind(globalThis.navigator.mediaDevices);
  const AudioContext = dependencies.AudioContext ?? globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const every = dependencies.setInterval ?? globalThis.setInterval;
  const cancel = dependencies.clearInterval ?? globalThis.clearInterval;
  if (!getUserMedia || !AudioContext) throw new Error('Microfooncontrole is op deze computer niet beschikbaar.');

  let stream,context,source,analyser,timer,closed = false,rejectAbort;
  const cancelled = new Promise((_,reject)=>{rejectAbort=reject;});
  const stopTracks = media => {
    for (const track of media?.getTracks() ?? []) {
      try { track.stop(); } catch { /* Continue releasing the other tracks. */ }
    }
  };
  function stop() {
    if (closed) return;
    closed = true;
    signal?.removeEventListener('abort',aborted);
    if (timer !== undefined) cancel(timer);
    try { source?.disconnect(); } catch { /* A failed startup may leave no connection. */ }
    try { analyser?.disconnect(); } catch { /* The analyser has no output destination. */ }
    stopTracks(stream);
    if (context) {
      try { Promise.resolve(context.close()).catch(()=>{}); } catch { /* Already closed. */ }
    }
  }
  function aborted() {
    rejectAbort(abortError());
    stop();
  }
  function report(error) {
    try { onError(error); } catch { /* A reporting callback cannot retain the microphone. */ }
  }
  signal?.addEventListener('abort',aborted,{once:true});

  try {
    const requested = Promise.resolve().then(()=>getUserMedia({audio:true,video:false})).then(media=>{
      if (closed) {
        stopTracks(media);
        throw abortError();
      }
      return media;
    });
    stream = await Promise.race([requested,cancelled]);
    if (closed) throw abortError();
    context = new AudioContext();
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    if (context.state === 'suspended') await Promise.race([context.resume(),cancelled]);
    if (closed) throw abortError();
    const samples = new Float32Array(analyser.fftSize);
    const sampleLevel = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0,peak = 0;
      for (const sample of samples) {
        sum += sample*sample;
        peak = Math.max(peak,Math.abs(sample));
      }
      const rms = Math.sqrt(sum/samples.length);
      if (!Number.isFinite(rms) || !Number.isFinite(peak)) throw new Error('Het microfoonsignaal kon niet worden gemeten.');
      onLevel({rms,peak,clipping:peak >= .98,active:rms >= .008});
    };
    sampleLevel();
    if (closed) throw abortError();
    timer = every(() => {
      if (closed) return;
      try { sampleLevel(); }
      catch (error) {
        stop();
        report(error);
      }
    },80);
    return {stop};
  } catch (error) {
    stop();
    if (error.name !== 'AbortError') report(error);
    throw error;
  }
}
