// Isolated acceptance-test tap. The application does not create this processor.
class GuitaristSyncRecorder extends AudioWorkletProcessor {
  constructor(options) {
    super(); this.blocks=[];
    this.channels=options.processorOptions?.captureChannels??2;
    this.batch=options.processorOptions?.batch??64;
    this.stereoMixInput=options.processorOptions?.stereoMixInput;
  }
  process(inputs,outputs) {
    const stereo=Number.isInteger(this.stereoMixInput),width=this.channels+Number(stereo);
    const quantum=outputs[0]?.[0]?.length??128;
    if(!this.buffer)this.buffer=new Float32Array(this.batch*width*quantum);
    const blockOffset=this.blocks.length*width*quantum;
    const data=Array.from({length:width},(_,index)=>{
      const from=blockOffset+index*quantum;
      const result=this.buffer.subarray(from,from+quantum);
      const source=index===this.channels?(inputs[this.stereoMixInput]?.[1]??inputs[this.stereoMixInput]?.[0]):inputs[index]?.[0];
      if(source)result.set(source);
      return result;
    });
    this.blocks.push(this.channels===2?{frame:currentFrame,a:data[0],b:data[1]}:{frame:currentFrame,data});
    if(this.blocks.length===this.batch){
      this.port.postMessage(this.blocks,[this.buffer.buffer]);
      this.blocks=[];
      this.buffer=null;
    }
    for(const channel of outputs[0]??[])channel.fill(0);
    return true;
  }
}
registerProcessor('gc-sync-recorder-qa',GuitaristSyncRecorder);
