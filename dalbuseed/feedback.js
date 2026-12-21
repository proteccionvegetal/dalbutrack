(() => {
'use strict';
const actionable='button:not(:disabled), summary, a[href]';
const choice='select:not(:disabled), input[type="checkbox"]:not(:disabled), input[type="radio"]:not(:disabled)';
let ctx, lastTouch=-Infinity, introBus;
function ready(){
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)return null;
 try{
  ctx??=new Audio();
  if(ctx.state==='suspended')ctx.resume()?.catch(()=>{});
  return ctx.state==='closed'?null:ctx;
 }catch{return null;}
}
function note(output,at,seconds,from,to,volume,shape='sine'){
 const oscillator=ctx.createOscillator(), gain=ctx.createGain();
 oscillator.type=shape;
 oscillator.frequency.setValueAtTime(from,at);
 if(to!==from)oscillator.frequency.exponentialRampToValueAtTime(to,at+seconds);
 gain.gain.setValueAtTime(.0001,at);
 gain.gain.exponentialRampToValueAtTime(volume,at+Math.min(.016,seconds/4));
 gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
 oscillator.connect(gain);gain.connect(output);
 oscillator.addEventListener('ended',()=>{oscillator.disconnect();gain.disconnect();},{once:true});
 oscillator.start(at);oscillator.stop(at+seconds+.01);
}
function tap(saved=false){
 if(!ready())return;
 try{
  const t=ctx.currentTime;
  if(saved){
   note(ctx.destination,t,.14,659,659,.038);
   note(ctx.destination,t+.07,.20,988,988,.029);
  }else note(ctx.destination,t,.065,670,435,.032,'triangle');
 }catch{}
}
function haptic(event){
 const touch=event.pointerType==='touch'||performance.now()-lastTouch<500;
 const coarseSelection=event.type==='change'&&window.matchMedia('(pointer: coarse)').matches;
 if(!touch&&!coarseSelection)return;
 try{if(typeof navigator.vibrate==='function')navigator.vibrate(22);}catch{}
}
document.addEventListener('pointerup',event=>{
 if(event.isTrusted&&event.pointerType==='touch')lastTouch=performance.now();
},true);
document.addEventListener('click',event=>{
 const el=event.target.closest?.(actionable);
 if(!event.isTrusted||!el||el.matches('[aria-disabled="true"]'))return;
 haptic(event);
 if(el.id==='save')ready();else tap();
},true);
document.addEventListener('change',event=>{
 if(!event.isTrusted||!event.target.matches?.(choice))return;
 haptic(event);tap();
},true);
function stopIntro(){
 if(!introBus||!ctx)return;
 try{
  const t=ctx.currentTime, bus=introBus;
  bus.gain.cancelScheduledValues(t);
  bus.gain.setValueAtTime(bus.gain.value,t);
  bus.gain.linearRampToValueAtTime(0,t+.055);
  setTimeout(()=>bus.disconnect(),100);
 }catch{}
 introBus=null;
}
window.EspomeroFeedback={
 saved:()=>tap(true),
 intro(){
  if(!ready())return;
  stopIntro();
  try{
   const t=ctx.currentTime, bus=ctx.createGain();
   introBus=bus;
   bus.gain.value=.72;bus.connect(ctx.destination);
   note(bus,t+.12,.34,360,760,.037,'triangle');
   note(bus,t+1.53,.32,560,800,.027);
   note(bus,t+2.24,.45,523.25,523.25,.036);
   note(bus,t+2.27,.54,659.25,659.25,.028);
   note(bus,t+2.33,.64,783.99,783.99,.026);
   note(bus,t+4.02,.33,655,340,.021,'triangle');
  }catch{stopIntro();}
 },
 stopIntro
};
})();
