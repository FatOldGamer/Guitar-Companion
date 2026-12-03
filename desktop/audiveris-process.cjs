'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');

async function runAudiveris({job,input,selected,target,workload,home,profile,directory,executable,capture,continuous=false}){
  const signal=job.controller.signal;
  signal.throwIfAborted();
  const args=['-batch','-export',...(continuous?['-option','org.audiveris.omr.sheet.ProcessingSwitches.indentations=false']:[]),
    ...(selected.length?['-sheets',...selected.map(String)]:[]),'-output',target,'--',input];
  const heap=workload<=12?1536:Math.min(3072,1536+64*Math.ceil((workload-12)/8));
  const env = {
    ...process.env,
    APPDATA:profile,
    LOCALAPPDATA:profile,
    TESSDATA_PREFIX:path.join(home,'tessdata'),
    OMP_THREAD_LIMIT:'2',
    _JAVA_OPTIONS:`-XX:ActiveProcessorCount=2 -Xmx${heap}m -Duser.home="${profile}"`,
  };
  try{
    await new Promise((resolve,reject)=>{
      job.child=spawn(executable,args,{cwd:directory,env,windowsHide:true,signal});
      job.child.stdout.on('data',capture);
      job.child.stderr.on('data',capture);
      let processError;
      job.child.once('error',error=>{processError=error;});
      job.child.once('close',()=>processError?reject(processError):resolve());
    });
  }catch(error){throw signal.reason??error;}
  signal.throwIfAborted();
}

module.exports={runAudiveris};
