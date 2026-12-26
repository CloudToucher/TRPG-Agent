// ============================================================================
// AUDIO — procedural sound design for the alabaster field.
// Everything is synthesised with Web Audio at call time: no files, no network,
// no CSP changes. Palette: porcelain clicks, air whooshes, filtered noise
// impacts, sine/triangle "cores" with gentle reverb. The engine is silent until
// the first user gesture (browser policy) and remembers volume/mute.
//
//   import { sfx } from './audio.js';
//   sfx.play('hit', {intensity:1.3});          // one-shot
//   sfx.ambient(true);                         // room tone
//   sfx.volume = .6; sfx.muted = true;
// ============================================================================

const STORE='trpg_audio_v1';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const rnd=(a,b)=>a+Math.random()*(b-a);

class Engine{
  constructor(){
    this.ctx=null;this.master=null;this.bus={};this.unlocked=false;this._ambient=null;this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saved=JSON.parse(localStorage.getItem(STORE)||'{}');this._volume=saved.volume??.7;this._muted=saved.muted??false;
    const unlock=()=>{this.unlock();if(this.unlocked)for(const ev of ['pointerdown','keydown','touchstart'])window.removeEventListener(ev,unlock);};
    for(const ev of ['pointerdown','keydown','touchstart'])window.addEventListener(ev,unlock,{passive:true});
    this.lastPlayed=new Map();
  }
  get volume(){return this._volume;}set volume(v){this._volume=clamp(v,0,1);this.apply();this.save();}
  get muted(){return this._muted;}set muted(v){this._muted=!!v;this.apply();this.save();}
  save(){try{localStorage.setItem(STORE,JSON.stringify({volume:this._volume,muted:this._muted}));}catch{}}
  apply(){if(!this.master)return;const target=this._muted?0:this._volume*this._volume;this.master.gain.setTargetAtTime(target,this.ctx.currentTime,.03);}
  unlock(){
    if(this.unlocked)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    this.ctx=new AC({latencyHint:'interactive'});const c=this.ctx;
    this.master=c.createGain();this.limiter=c.createDynamicsCompressor();this.limiter.threshold.value=-10;this.limiter.knee.value=12;this.limiter.ratio.value=8;this.limiter.attack.value=.003;this.limiter.release.value=.12;
    this.master.connect(this.limiter);this.limiter.connect(c.destination);
    // Buses: dry SFX, reverb send, ambient bed, UI (quieter, no reverb).
    this.bus.sfx=c.createGain();this.bus.sfx.connect(this.master);
    this.bus.ui=c.createGain();this.bus.ui.gain.value=.55;this.bus.ui.connect(this.master);
    this.bus.amb=c.createGain();this.bus.amb.gain.value=.0;this.bus.amb.connect(this.master);
    this.reverb=c.createConvolver();this.reverb.buffer=this.impulse(1.8,2.4);this.bus.verb=c.createGain();this.bus.verb.gain.value=.35;this.bus.verb.connect(this.reverb);this.reverb.connect(this.master);
    this.noiseBuffer=this.noise(2);
    this.unlocked=true;this.apply();if(this._ambientWanted)this.ambient(true);
    if(c.state==='suspended')c.resume();
  }
  // ---- buffers --------------------------------------------------------------
  noise(seconds){const c=this.ctx,b=c.createBuffer(1,c.sampleRate*seconds,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b;}
  impulse(seconds,decay){const c=this.ctx,len=c.sampleRate*seconds,b=c.createBuffer(2,len,c.sampleRate);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,decay);}return b;}
  // ---- primitives -----------------------------------------------------------
  env(node,t,a,d,s=0,r=.05,peak=1){const g=node.gain;g.cancelScheduledValues(t);g.setValueAtTime(0,t);g.linearRampToValueAtTime(peak,t+a);g.exponentialRampToValueAtTime(Math.max(.0001,s>0?peak*s:peak*.02),t+a+d);g.exponentialRampToValueAtTime(.0001,t+a+d+r);}
  tone({type='sine',freq=440,to=null,glide=.1,a=.005,d=.15,s=0,r=.05,gain=.4,t=0,bus='sfx',verb=.0,detune=0,pan=0}){
    const c=this.ctx,now=c.currentTime+t,o=c.createOscillator(),g=c.createGain(),p=c.createStereoPanner();o.type=type;o.frequency.setValueAtTime(freq,now);if(to!=null)o.frequency.exponentialRampToValueAtTime(Math.max(20,to),now+glide);o.detune.value=detune;
    this.env(g,now,a,d,s,r,gain);p.pan.value=pan;o.connect(g);g.connect(p);p.connect(this.bus[bus]);if(verb){const v=c.createGain();v.gain.value=verb;p.connect(v);v.connect(this.bus.verb);}o.start(now);o.stop(now+a+d+r+.05);return o;}
  hiss({a=.002,d=.12,s=0,r=.05,gain=.3,t=0,type='bandpass',freq=1800,to=null,q=.8,bus='sfx',verb=.0,pan=0}){
    const c=this.ctx,now=c.currentTime+t,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner();src.buffer=this.noiseBuffer;src.loop=true;f.type=type;f.frequency.setValueAtTime(freq,now);if(to!=null)f.frequency.exponentialRampToValueAtTime(Math.max(40,to),now+a+d);f.Q.value=q;
    this.env(g,now,a,d,s,r,gain);p.pan.value=pan;src.connect(f);f.connect(g);g.connect(p);p.connect(this.bus[bus]);if(verb){const v=c.createGain();v.gain.value=verb;p.connect(v);v.connect(this.bus.verb);}src.start(now);src.stop(now+a+d+r+.05);}
  // ---- public ---------------------------------------------------------------
  play(name,opts={}){
    if(!this.unlocked||this._muted||!SOUNDS[name])return;
    // Debounce identical sounds inside 35ms so burst effects don't comb-filter.
    const last=this.lastPlayed.get(name)||0,now=performance.now();if(now-last<35)return;this.lastPlayed.set(name,now);
    try{SOUNDS[name](this,{intensity:1,pan:0,...opts});}catch(e){console.warn('sfx',name,e);}
  }
  ambient(on){
    this._ambientWanted=on;if(!this.unlocked)return;const c=this.ctx;
    if(!on){if(this._ambient){this.bus.amb.gain.setTargetAtTime(0,c.currentTime,.6);setTimeout(()=>{this._ambient?.forEach(n=>{try{n.stop();}catch{}});this._ambient=null;},1500);}return;}
    if(this._ambient)return;
    // Room tone: two slow detuned sines far below + a very soft filtered noise bed with LFO on the filter.
    const nodes=[];const bed=c.createBufferSource();bed.buffer=this.noiseBuffer;bed.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=380;f.Q.value=.4;const bg=c.createGain();bg.gain.value=.05;bed.connect(f);f.connect(bg);bg.connect(this.bus.amb);bed.start();nodes.push(bed);
    const lfo=c.createOscillator();lfo.frequency.value=.07;const lg=c.createGain();lg.gain.value=160;lfo.connect(lg);lg.connect(f.frequency);lfo.start();nodes.push(lfo);
    for(const [fr,g] of [[55,.045],[82.4,.03]]){const o=c.createOscillator();o.type='sine';o.frequency.value=fr;o.detune.value=rnd(-6,6);const og=c.createGain();og.gain.value=g;o.connect(og);og.connect(this.bus.amb);o.start();nodes.push(o);}
    this._ambient=nodes;this.bus.amb.gain.setTargetAtTime(this.reduced?.4:1,c.currentTime,1.2);
  }
}

// ---- sound palette ----------------------------------------------------------
// Each entry receives (engine e, {intensity, pan}) and schedules its voices.
const SOUNDS={
  // UI
  'ui.hover':(e,o)=>{e.tone({type:'sine',freq:1800,to:2200,glide:.02,a:.002,d:.03,gain:.05*o.intensity,bus:'ui'});},
  'ui.click':(e,o)=>{e.tone({type:'triangle',freq:900,to:600,glide:.04,a:.001,d:.05,gain:.16*o.intensity,bus:'ui'});e.hiss({freq:4200,d:.03,gain:.06,bus:'ui'});},
  'ui.confirm':(e,o)=>{e.tone({type:'sine',freq:660,a:.004,d:.12,gain:.14,bus:'ui'});e.tone({type:'sine',freq:990,a:.004,d:.16,gain:.12,t:.07,bus:'ui'});},
  'ui.cancel':(e,o)=>{e.tone({type:'triangle',freq:520,to:300,glide:.1,a:.003,d:.1,gain:.12,bus:'ui'});},
  'ui.deny':(e,o)=>{e.tone({type:'square',freq:220,a:.002,d:.07,gain:.08,bus:'ui'});e.tone({type:'square',freq:200,a:.002,d:.07,gain:.08,t:.09,bus:'ui'});},
  'ui.open':(e,o)=>{e.hiss({type:'highpass',freq:900,to:3000,a:.01,d:.14,gain:.1,bus:'ui'});e.tone({type:'sine',freq:420,to:640,glide:.12,a:.01,d:.14,gain:.08,bus:'ui'});},
  'ui.close':(e,o)=>{e.hiss({type:'lowpass',freq:3000,to:600,a:.005,d:.12,gain:.1,bus:'ui'});e.tone({type:'sine',freq:600,to:380,glide:.1,a:.005,d:.12,gain:.08,bus:'ui'});},
  'ui.mode.move':(e,o)=>{e.tone({type:'sine',freq:523,a:.004,d:.1,gain:.1,bus:'ui'});e.tone({type:'sine',freq:784,a:.004,d:.14,gain:.08,t:.06,bus:'ui'});},
  'ui.mode.attack':(e,o)=>{e.tone({type:'sawtooth',freq:180,to:120,glide:.12,a:.003,d:.12,gain:.1,bus:'ui'});e.hiss({freq:2600,d:.06,gain:.08,bus:'ui'});},
  'ui.toast':(e,o)=>{e.tone({type:'sine',freq:880,a:.003,d:.1,gain:.1,bus:'ui'});e.tone({type:'sine',freq:1174,a:.003,d:.14,gain:.08,t:.05,bus:'ui'});},
  'turn.yours':(e,o)=>{for(const [i,f] of [523,659,784,1046].entries())e.tone({type:'sine',freq:f,a:.01,d:.3,gain:.14,t:i*.09,verb:.5});e.hiss({type:'highpass',freq:2000,a:.05,d:.5,gain:.05,verb:.4});},
  'turn.round':(e,o)=>{e.tone({type:'triangle',freq:110,a:.01,d:.9,gain:.22,verb:.6});e.tone({type:'sine',freq:220,a:.01,d:.6,gain:.1,verb:.6});e.hiss({type:'lowpass',freq:800,to:200,a:.02,d:.6,gain:.14,verb:.5});},
  'turn.victory':(e,o)=>{for(const [i,f] of [523,659,784,1046,1318].entries())e.tone({type:'triangle',freq:f,a:.02,d:.6,gain:.14,t:i*.11,verb:.7});e.tone({type:'sine',freq:261,a:.05,d:1.6,gain:.14,t:.4,verb:.8});},
  'turn.defeat':(e,o)=>{for(const [i,f] of [392,349,311,261].entries())e.tone({type:'triangle',freq:f,a:.03,d:.7,gain:.13,t:i*.22,verb:.7});e.hiss({type:'lowpass',freq:400,to:80,a:.1,d:1.6,gain:.12,verb:.6});},

  // Movement
  'step':(e,o)=>{e.hiss({type:'bandpass',freq:rnd(600,900),q:1.2,a:.002,d:.05,gain:.12*o.intensity,pan:o.pan});e.tone({type:'sine',freq:rnd(140,180),to:80,glide:.05,a:.001,d:.06,gain:.08*o.intensity,pan:o.pan});},
  'land':(e,o)=>{e.tone({type:'sine',freq:120,to:60,glide:.08,a:.001,d:.12,gain:.18*o.intensity,pan:o.pan});e.hiss({type:'lowpass',freq:1200,to:300,a:.002,d:.1,gain:.1,pan:o.pan});},
  'hover.whoosh':(e,o)=>{e.hiss({type:'bandpass',freq:500,to:2200,q:.9,a:.03,d:.18,gain:.09*o.intensity,pan:o.pan});},

  // Melee / impacts
  'swing':(e,o)=>{e.hiss({type:'bandpass',freq:900,to:3200,q:1.4,a:.01,d:.14,gain:.2*o.intensity,pan:o.pan});},
  'hit':(e,o)=>{const k=o.intensity;e.tone({type:'sine',freq:160*k,to:50,glide:.09,a:.001,d:.14,gain:.32*k,pan:o.pan});e.hiss({type:'lowpass',freq:2600,to:400,a:.001,d:.09,gain:.22*k,pan:o.pan});e.tone({type:'triangle',freq:2400,to:900,glide:.03,a:.001,d:.04,gain:.08,pan:o.pan});},
  'crit':(e,o)=>{e.tone({type:'sine',freq:220,to:40,glide:.16,a:.001,d:.3,gain:.42,verb:.4});e.hiss({type:'lowpass',freq:3400,to:300,a:.001,d:.2,gain:.3});e.tone({type:'sawtooth',freq:1800,to:400,glide:.12,a:.001,d:.12,gain:.08});for(let i=0;i<3;i++)e.tone({type:'triangle',freq:rnd(2000,3600),a:.001,d:.05,gain:.05,t:.02+i*.03});},
  'evade':(e,o)=>{e.hiss({type:'bandpass',freq:1800,to:600,q:1.5,a:.005,d:.14,gain:.14,pan:o.pan});e.tone({type:'sine',freq:900,to:1400,glide:.1,a:.005,d:.1,gain:.06,pan:o.pan});},
  'collapse':(e,o)=>{e.tone({type:'sine',freq:90,to:35,glide:.3,a:.005,d:.45,gain:.3,verb:.5});for(let i=0;i<5;i++)e.hiss({type:'bandpass',freq:rnd(300,1200),q:2,a:.002,d:.06,gain:.12,t:.05+i*.06});},
  'debris':(e,o)=>{for(let i=0;i<4;i++)e.hiss({type:'bandpass',freq:rnd(700,2200),q:3,a:.001,d:.05,gain:.08,t:i*.04});},

  // Firearms
  'shot.rifle':(e,o)=>{e.hiss({type:'lowpass',freq:5000,to:500,a:.0005,d:.08,gain:.5,pan:o.pan,verb:.5});e.tone({type:'square',freq:140,to:60,glide:.04,a:.0005,d:.06,gain:.3,pan:o.pan});e.hiss({type:'highpass',freq:3000,a:.0005,d:.03,gain:.25,pan:o.pan});},
  'shot.pistol':(e,o)=>{e.hiss({type:'lowpass',freq:4000,to:600,a:.0005,d:.06,gain:.4,pan:o.pan,verb:.4});e.tone({type:'square',freq:200,to:80,glide:.03,a:.0005,d:.05,gain:.22,pan:o.pan});},
  'shot.sniper':(e,o)=>{e.hiss({type:'lowpass',freq:6000,to:300,a:.0005,d:.14,gain:.6,pan:o.pan,verb:.7});e.tone({type:'square',freq:90,to:40,glide:.08,a:.0005,d:.12,gain:.4,pan:o.pan});e.tone({type:'sine',freq:60,a:.01,d:.4,gain:.2,verb:.6});},
  'ricochet':(e,o)=>{e.tone({type:'sine',freq:rnd(2400,3400),to:rnd(600,900),glide:.12,a:.001,d:.12,gain:.09,pan:o.pan});},
  'reload':(e,o)=>{e.hiss({type:'bandpass',freq:1500,q:4,a:.001,d:.04,gain:.14});e.tone({type:'square',freq:420,a:.001,d:.03,gain:.08,t:.12});e.hiss({type:'bandpass',freq:2600,q:4,a:.001,d:.04,gain:.14,t:.22});},

  // Abilities — elemental vocabulary
  'cast.charge':(e,o)=>{e.tone({type:'sine',freq:220,to:880,glide:.35,a:.02,d:.35,gain:.12,verb:.5});e.hiss({type:'bandpass',freq:400,to:3000,q:1.2,a:.05,d:.35,gain:.08,verb:.4});},
  'thunder':(e,o)=>{e.hiss({type:'highpass',freq:1800,a:.0005,d:.05,gain:.35,pan:o.pan});e.tone({type:'sawtooth',freq:rnd(1800,2600),to:200,glide:.08,a:.0005,d:.1,gain:.18,pan:o.pan});e.tone({type:'sine',freq:70,to:40,glide:.2,a:.001,d:.5,gain:.25,verb:.7});e.hiss({type:'lowpass',freq:900,to:150,a:.02,d:.7,gain:.18,verb:.6});},
  'thunder.jump':(e,o)=>{e.hiss({type:'highpass',freq:2500,a:.0005,d:.04,gain:.22,pan:o.pan});e.tone({type:'sawtooth',freq:rnd(2400,3200),to:400,glide:.05,a:.0005,d:.06,gain:.12,pan:o.pan});},
  'flame':(e,o)=>{e.hiss({type:'lowpass',freq:1200,to:2600,q:.7,a:.03,d:.5,s:.3,r:.3,gain:.28,verb:.3});e.tone({type:'sawtooth',freq:90,to:60,glide:.4,a:.02,d:.5,gain:.08});for(let i=0;i<6;i++)e.hiss({type:'bandpass',freq:rnd(2000,5000),q:2,a:.001,d:.03,gain:.06,t:.1+i*.07});},
  'frost':(e,o)=>{e.hiss({type:'highpass',freq:3000,to:8000,a:.01,d:.3,gain:.18,verb:.6});for(let i=0;i<7;i++)e.tone({type:'sine',freq:rnd(2200,4800),a:.001,d:.12,gain:.06,t:i*.04,verb:.6});e.tone({type:'sine',freq:180,to:90,glide:.3,a:.01,d:.4,gain:.12});},
  'meteor.fall':(e,o)=>{e.hiss({type:'bandpass',freq:300,to:1800,q:.8,a:.05,d:.5,gain:.22,verb:.4});e.tone({type:'sawtooth',freq:60,to:220,glide:.5,a:.05,d:.5,gain:.1});},
  'meteor.impact':(e,o)=>{e.tone({type:'sine',freq:120,to:28,glide:.25,a:.001,d:.7,gain:.55,verb:.7});e.hiss({type:'lowpass',freq:4000,to:200,a:.001,d:.45,gain:.45,verb:.6});e.hiss({type:'lowpass',freq:600,to:100,a:.05,d:1.2,gain:.2,verb:.8});},
  'heal':(e,o)=>{for(const [i,f] of [523,659,784,1046,1318].entries())e.tone({type:'sine',freq:f,a:.02,d:.35,gain:.08,t:i*.07,verb:.7});e.hiss({type:'highpass',freq:4000,a:.1,d:.8,gain:.05,verb:.6});},
  'heal.rain':(e,o)=>{e.hiss({type:'bandpass',freq:3500,q:.6,a:.2,d:1.2,s:.4,r:.5,gain:.1,verb:.5});for(let i=0;i<10;i++)e.tone({type:'sine',freq:rnd(1800,4200),a:.002,d:.08,gain:.04,t:.1+i*.09,verb:.6,pan:rnd(-.6,.6)});},
  'shield':(e,o)=>{e.tone({type:'sine',freq:330,to:660,glide:.2,a:.02,d:.5,gain:.14,verb:.6});e.tone({type:'triangle',freq:990,a:.05,d:.6,gain:.06,t:.15,verb:.7});e.hiss({type:'highpass',freq:2500,a:.02,d:.3,gain:.06,verb:.5});},
  'void':(e,o)=>{e.tone({type:'sine',freq:400,to:40,glide:.6,a:.02,d:.7,gain:.25,verb:.7});e.hiss({type:'lowpass',freq:2000,to:150,a:.05,d:.7,gain:.18,verb:.6});e.tone({type:'sawtooth',freq:55,a:.1,d:.8,gain:.08,detune:rnd(-15,15)});},
  'void.pull':(e,o)=>{e.hiss({type:'bandpass',freq:200,to:1200,q:1.5,a:.1,d:.4,gain:.14,verb:.4});},
  'blink.out':(e,o)=>{e.tone({type:'sine',freq:1200,to:3000,glide:.08,a:.002,d:.1,gain:.12,pan:o.pan});e.hiss({type:'highpass',freq:3000,a:.002,d:.08,gain:.1,pan:o.pan});},
  'blink.in':(e,o)=>{e.tone({type:'sine',freq:3000,to:900,glide:.1,a:.002,d:.14,gain:.14,pan:o.pan,verb:.4});e.hiss({type:'bandpass',freq:2200,q:1,a:.002,d:.1,gain:.1,pan:o.pan});},
  'blade.storm':(e,o)=>{for(let i=0;i<6;i++)e.hiss({type:'bandpass',freq:rnd(1200,3200),q:1.6,a:.005,d:.1,gain:.16,t:i*.07,pan:Math.sin(i*1.1)*.7});e.tone({type:'sine',freq:140,to:70,glide:.3,a:.01,d:.4,gain:.14});},
  'time':(e,o)=>{for(let i=0;i<8;i++)e.tone({type:'sine',freq:880,a:.001,d:.03,gain:.07,t:i*.09,verb:.6});e.tone({type:'sine',freq:220,to:440,glide:.6,a:.05,d:.8,gain:.08,verb:.7});e.hiss({type:'highpass',freq:5000,a:.1,d:.9,gain:.04,verb:.7});},
  'shadow':(e,o)=>{e.hiss({type:'bandpass',freq:300,to:1500,q:1.2,a:.01,d:.25,gain:.2,verb:.4});e.tone({type:'sawtooth',freq:110,to:55,glide:.25,a:.005,d:.3,gain:.1});},
  'mist':(e,o)=>{e.hiss({type:'lowpass',freq:600,to:1400,a:.1,d:.9,s:.3,r:.6,gain:.14,verb:.6});e.tone({type:'sine',freq:98,a:.1,d:1,gain:.06,verb:.6});},
  'grenade.throw':(e,o)=>{e.hiss({type:'bandpass',freq:700,to:300,q:1,a:.01,d:.3,gain:.08});},
  'grenade.bounce':(e,o)=>{e.tone({type:'triangle',freq:700,to:300,glide:.05,a:.001,d:.06,gain:.12});},
  'explosion':(e,o)=>{e.tone({type:'sine',freq:150,to:30,glide:.2,a:.001,d:.6,gain:.55,verb:.7});e.hiss({type:'lowpass',freq:5000,to:250,a:.001,d:.4,gain:.5,verb:.6});e.hiss({type:'lowpass',freq:800,to:100,a:.03,d:1,gain:.2,verb:.8});},
  'molotov':(e,o)=>{e.hiss({type:'highpass',freq:3000,a:.001,d:.08,gain:.25});SOUNDS.flame(e,o);},

  // Boss
  'boss.quake':(e,o)=>{e.tone({type:'sine',freq:80,to:22,glide:.5,a:.005,d:1.2,gain:.6,verb:.8});e.hiss({type:'lowpass',freq:1500,to:120,a:.005,d:.9,gain:.4,verb:.7});for(let i=0;i<8;i++)e.hiss({type:'bandpass',freq:rnd(300,1500),q:2,a:.002,d:.08,gain:.12,t:.1+i*.08,pan:rnd(-.8,.8)});},
  'boss.breath':(e,o)=>{e.hiss({type:'lowpass',freq:600,to:3200,q:.6,a:.15,d:.9,s:.4,r:.4,gain:.4,verb:.5});e.tone({type:'sawtooth',freq:65,to:45,glide:.8,a:.1,d:.9,gain:.16,detune:rnd(-10,10)});e.tone({type:'sawtooth',freq:97,to:70,glide:.8,a:.1,d:.9,gain:.1,detune:rnd(-10,10)});},
  'boss.roar':(e,o)=>{e.tone({type:'sawtooth',freq:110,to:70,glide:.7,a:.05,d:.9,gain:.22,verb:.7});e.tone({type:'square',freq:55,to:40,glide:.7,a:.05,d:.9,gain:.14,verb:.7});e.hiss({type:'bandpass',freq:400,to:1600,q:.8,a:.05,d:.8,gain:.22,verb:.6});},
  'boss.drain':(e,o)=>{e.tone({type:'sine',freq:900,to:140,glide:.6,a:.02,d:.7,gain:.16,verb:.6});e.hiss({type:'bandpass',freq:1400,to:300,q:1.2,a:.05,d:.7,gain:.14,verb:.5});for(let i=0;i<6;i++)e.tone({type:'sine',freq:rnd(300,700),a:.002,d:.06,gain:.05,t:.1+i*.09});},
  'boss.phase':(e,o)=>{e.tone({type:'sine',freq:440,to:1760,glide:.4,a:.02,d:.5,gain:.1,verb:.7});e.hiss({type:'highpass',freq:2000,to:6000,a:.05,d:.5,gain:.08,verb:.7});},
  'boss.summon':(e,o)=>{e.tone({type:'sawtooth',freq:40,to:80,glide:1,a:.1,d:1.2,gain:.14,verb:.8});e.hiss({type:'bandpass',freq:200,to:2400,q:1,a:.2,d:1,gain:.16,verb:.7});for(let i=0;i<5;i++)e.tone({type:'triangle',freq:rnd(600,1400),to:rnd(200,400),glide:.2,a:.005,d:.25,gain:.07,t:.4+i*.15,verb:.6});},
  'fire.tick':(e,o)=>{for(let i=0;i<3;i++)e.hiss({type:'bandpass',freq:rnd(2000,5000),q:2,a:.001,d:.03,gain:.08,t:i*.05});e.tone({type:'sine',freq:200,to:90,glide:.1,a:.002,d:.15,gain:.12});},
};
export const SOUND_NAMES=Object.keys(SOUNDS);
export const sfx=new Engine();
