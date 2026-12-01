import assert from 'node:assert/strict';
import test from 'node:test';
import {bindRibbonDisclosureScroll,revealRibbonElement} from '../src/ribbon-disclosure-scroll.mjs';

function ribbonGeometry(group){
  const scroller={
    scrollTop:200,
    clientTop:0,
    clientHeight:320,
    currentCSSZoom:1.25,
    getBoundingClientRect:()=>({top:100}),
  };
  const ribbon={
    closest:()=>scroller,
    querySelector:()=>({getBoundingClientRect:()=>({bottom:220})}),
  };
  const element={isConnected:true,closest:()=>ribbon,getBoundingClientRect:()=>group};
  return {element,scroller};
}

test('expanded ribbon content clears the sticky header at scaled sizes',()=>{
  const {element,scroller}=ribbonGeometry({top:445,bottom:690});
  revealRibbonElement(element);
  assert.equal(scroller.scrollTop,356,'scroll only until the whole short group is visible');

  const tall=ribbonGeometry({top:445,bottom:900});
  revealRibbonElement(tall.element);
  assert.equal(tall.scroller.scrollTop,376,'leave the heading visible if the group is taller than the pane');
});

test('opening via a summary reveals the group while closing and state restores do not move it',t=>{
  const {element,scroller}=ribbonGeometry({top:445,bottom:690});
  const frames=[];
  globalThis.requestAnimationFrame=callback=>frames.push(callback);
  t.after(()=>delete globalThis.requestAnimationFrame);
  let click;
  bindRibbonDisclosureScroll({addEventListener:(type,handler)=>{
    assert.equal(type,'click');
    click=handler;
  }});
  const event={target:{closest:()=>({parentElement:element})},defaultPrevented:false};

  element.open=true;
  click(event);
  assert.equal(frames.length,0);
  assert.equal(scroller.scrollTop,200);

  element.open=false;
  click(event);
  assert.equal(scroller.scrollTop,200);
  element.open=true;
  frames.shift()();
  assert.equal(scroller.scrollTop,356);
});
