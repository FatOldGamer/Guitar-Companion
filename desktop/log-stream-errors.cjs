'use strict';

const guards=new WeakMap();

/** A launcher may close its log pipe after a console write has started.
 * Keep only that EPIPE event from becoming an unrelated application crash.
 * Other errors keep their existing handlers, or throw when unhandled.
 */
function installEpipeGuards(streams=[process.stdout,process.stderr]){
  const subscriptions=[];
  for(const stream of new Set(streams)){
    if(!stream||typeof stream.on!=='function'||typeof stream.removeListener!=='function')continue;
    let guard=guards.get(stream);
    if(!guard){
      guard={users:0,listener:error=>{
        if(error?.code==='EPIPE')return;
        if(typeof stream.listenerCount!=='function'||stream.listenerCount('error')===1)throw error;
      }};
      // Run before an existing once-listener removes itself during this event.
      if(typeof stream.prependListener==='function')stream.prependListener('error',guard.listener);
      else stream.on('error',guard.listener);
      guards.set(stream,guard);
    }
    guard.users++;
    subscriptions.push({stream,guard});
  }
  let disposed=false;
  return ()=>{
    if(disposed)return;disposed=true;
    for(const {stream,guard}of subscriptions){
      if(--guard.users===0){stream.removeListener('error',guard.listener);guards.delete(stream);}
    }
  };
}

module.exports={installEpipeGuards};
