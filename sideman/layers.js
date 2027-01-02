// More instruments, built on the band in index.html. No saved data and no screen in here.
//  - four that answer your guitar: a Moog-style lead, a Rhodes, a hard-driven 70s electric piano, and a small combo organ
//  - four that stay under the chords: a Moog-style pad, a string machine, and the two electric pianos playing the chords
//  - percussion on top of whichever drums are playing: tambourine, shaker, congas and guiro
// The synthesizers are made from oscillators; the pianos, tambourine and guiro are recordings (sounds/*.json). Nothing is built until it is first used.
const Layers=(()=>{
const R=Math.random,now=()=>ctx.currentTime,gain=(v=1)=>{const g=ctx.createGain();g.gain.value=v;return g;},filt=(type,f,q=0.7,db=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=db;return b;};
const chain=(...n)=>{for(let k=1;k<n.length;k++)n[k-1].connect(n[k]);return n[0];},pan=v=>{const p=ctx.createStereoPanner();p.pan.value=v;return p;};
const made={},once=(k,make)=>made[k]||(made[k]=make());
const lfo=(rate,depth,to,phase=0)=>{const o=ctx.createOscillator(),p=phase*2*Math.PI;if(phase)o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,Math.sin(p)]),new Float32Array([0,Math.cos(p)])));o.frequency.value=rate;const g=gain(depth);o.connect(g).connect(to);o.start();};
const drive=(k,lean=0)=>{const w=ctx.createWaveShaper(),c=new Float32Array(2049),z=Math.tanh(lean);for(let i=0;i<2049;i++)c[i]=(Math.tanh(k*(i/1024-1)+lean)-z)/Math.tanh(k);w.curve=c;return w;};
const nearest=(l,m)=>l.reduce((a,b)=>Math.abs(b.m-m)<Math.abs(a.m-m)?b:a);

// ---- Electric pianos
// The Rhodes: a little drive, a slow phaser, and the sound drifting from side to side
const suitcase=(to,level)=>{
  const d=drive(1.5),top=filt('highshelf',3200,0.7,2),p=pan(0);let x=d;
  for(const f of [300,620,1100,1900]){const a=filt('allpass',f,0.6);lfo(0.33,f*0.55,a.frequency);x.connect(a);x=a;}
  chain(d,gain(0.7),top);chain(x,gain(0.55),top);lfo(4.6,0.28,p.pan);chain(top,p,gain(level),to);return chain(gain(3.2),filt('highpass',90),d);
};
// The 70s electric piano: a Wurlitzer struck hard and plugged straight into the desk, pushed in the middle, no tremolo.
// Beside it a copy of itself a few cents flat and a moment late, like the harmonizers studios used.
const desk=(to,level)=>{
  const i=gain(1),out=gain(level),d=drive(2.6,0.18);chain(i,filt('highpass',140),d,filt('peaking',950,0.9,5),filt('peaking',2500,0.9,5),filt('lowpass',6800,0.5),out,to);
  return i;
};
function keys(name,t,m,len,v,to,amp){
  const ep=name==='epiano',all=players[ep?'wurli':'rhodes'],x=nearest(ep?all.filter(x=>!!x.soft===v<0.34):all.filter(x=>x.take===(v<0.44?'soft':v<0.6?'mid':'hard')),m),g=gain(0),f=filt('lowpass',ep?2600+6500*v:1800+5200*v,0.3);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp*Math.pow(v,1.2)/x.rms,t+0.002);g.gain.setTargetAtTime(0,t+Math.max(0.03,len),ep?0.06:0.09);f.connect(g).connect(to);
  const copies=ep&&Layers.double?[[0,1,0],[-9,0.55,0.013]]:[[0,1,0]];
  copies.forEach(([cents,a,late],k)=>{const n=ctx.createBufferSource();n.buffer=x.buf;n.playbackRate.value=Math.pow(2,(m-x.m+cents/100)/12);if(a===1)n.connect(f);else n.connect(gain(a)).connect(f);n.start(t+late,x.at);n.stop(t+len+0.7);if(k===copies.length-1)n.onended=()=>g.disconnect();});
}
// ---- Moog lead: two saws a hair apart and a square an octave down, one note at a time, sliding from note to note
const moogOut=()=>{const o=gain(1),e=ctx.createDelay(1),again=gain(0.28);e.delayTime.value=0.34;o.connect(bus.lead);chain(o,gain(0.17),e,again,e);e.connect(bus.lead);return o;};
let was=null;
function moog(t,m,len,v,slide){
  const join=was&&t>was.at&&t-was.end<0.16,from=join?was.m:m-(slide>0?slide:0),go=join?0.05:0.06,end=t+len;
  if(was&&was.end>t-0.05){was.g.gain.cancelScheduledValues(t);was.g.gain.setTargetAtTime(0,t,0.008);} // one voice: the new note takes over
  const a=filt('lowpass',800,0.54),b=filt('lowpass',800,1.9),g=gain(0),mix=gain(0.33),f0=hz(m),open=Math.min(9000,f0*2.2+4200*Math.pow(v,1.5)),rest=Math.min(5000,f0*1.7+900*v);
  for(const f of [a.frequency,b.frequency]){f.setValueAtTime(join?rest:f0*1.3,t);f.linearRampToValueAtTime(open,t+0.025);f.setTargetAtTime(rest,t+0.03,0.22);f.setTargetAtTime(f0*1.25,end,0.06);}
  const wob=ctx.createOscillator(),deep=gain(0);wob.frequency.value=5.3+R()*0.4;deep.gain.setValueAtTime(0,t);if(len>0.4)deep.gain.linearRampToValueAtTime(15,t+Math.min(len,0.95));wob.connect(deep);wob.start(t);wob.stop(end+0.7);
  for(const [type,oct,cents,amt] of [['sawtooth',1,-4,0.8],['sawtooth',1,5,0.7],['square',0.5,0,0.42]]){const o=ctx.createOscillator();o.type=type;o.detune.value=cents+(R()-0.5)*3;deep.connect(o.detune);
    o.frequency.setValueAtTime(hz(from)*oct,t);if(from!==m){o.frequency.setValueAtTime(hz(from)*oct,t+(join?0:0.02));o.frequency.exponentialRampToValueAtTime(hz(m)*oct,t+go+(join?0:0.03));}
    o.connect(gain(amt)).connect(mix);o.start(t);o.stop(end+0.7);if(oct===0.5)o.onended=()=>g.disconnect();}
  const amp=0.34*Math.pow(v,1.1);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+(join?0.012:0.007));g.gain.setTargetAtTime(amp*0.78,t+0.05,0.2);g.gain.setTargetAtTime(0,end,len>0.5?0.13:0.05);
  chain(mix,a,b,drive(1.6),g,once('moog',moogOut));was={m,at:t,end,g};
}
// ---- Combo organ, the small transistor kind: thin and reedy, a fast shake, and a ribbon that bends into the notes
const comboOut=()=>chain(gain(1),filt('highpass',260),drive(1.5),filt('lowpass',5600,0.5),bus.lead);
const reed=()=>{const im=new Float32Array(24);for(let h=1;h<24;h++)im[h]=(h%2?1/h:0.1/h)+(h%2?0:0.385*((h/2)%2?2/h:0.1))+(h%4?0:0.72/h);return ctx.createPeriodicWave(new Float32Array(24),im);};
let before=null;
function combo(t,m,len,v,slide,cry){
  const join=before&&t>before.at&&t-before.end<0.08,up=slide>0?slide:0,bend=!join&&(up||len>0.5),from=join&&R()<0.45?before.m:bend?m-(up||1):m,end=t+len,g=gain(0),o=ctx.createOscillator(),w=ctx.createOscillator(),amp=0.1*Math.pow(v,0.4);
  o.setPeriodicWave(once('reed',reed));o.frequency.setValueAtTime(hz(from),t);if(from!==m){const wait=join?0:0.03;o.frequency.setValueAtTime(hz(from),t+wait);o.frequency.exponentialRampToValueAtTime(hz(m),t+wait+(join?0.06:0.13));}
  if(cry&&len>0.6){o.frequency.setValueAtTime(hz(m),t+len*0.4);o.frequency.linearRampToValueAtTime(hz(m-0.9),t+len*0.4+0.12);o.frequency.linearRampToValueAtTime(hz(m),t+len*0.4+0.26);}
  w.frequency.value=6.4;w.connect(gain(11)).connect(o.detune);w.start(t);w.stop(end+0.1);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+0.004);g.gain.setValueAtTime(amp,Math.max(t+0.005,end-0.01));g.gain.linearRampToValueAtTime(0,end+0.012);
  o.connect(g).connect(once('combo',comboOut));o.start(t);o.stop(end+0.1);o.onended=()=>g.disconnect();before={m,at:t,end};
}
// one note on one of the instruments that answer. false: not one of these, or its recordings are not here yet
function note(kind,t,m,len,v,slide,how){
  if(kind==='moog')moog(t,m,len,v,slide);
  else if(kind==='combo')combo(t,m,len,v,slide,how&&how.cry);
  else if(kind==='rhodes'&&players.rhodes)keys(kind,t,m,len,v,once('rhodes',()=>suitcase(bus.lead,0.3)),0.15);
  else if(kind==='epiano'&&players.wurli)keys(kind,t,m,len,v,once('epiano',()=>desk(bus.lead,0.17)),0.24);
  else return false;
  return true;
}
// ---- Moog pad: four voices, each sliding to its note of the next chord, behind a filter that opens on the change and breathes
let pad=null,padOn=null;
function moogPad(t,c){
  if(!c){if(padOn){pad.out.gain.cancelScheduledValues(t);pad.out.gain.setTargetAtTime(0,t,0.2);padOn=null;const p=pad;pad=null;for(const o of p.all)o.stop(t+2);p.all[0].onended=()=>p.out.disconnect();}return;}
  if(padOn&&Answer.same(padOn.c,c))return;
  const m=Answer.drone(c,padOn&&padOn.m),fresh=!pad;
  if(!pad){pad={f1:filt('lowpass',500,0.6),f2:filt('lowpass',500,1.3),out:gain(0),v:[],all:[]};
    const shake=(rate,depth,...to)=>{const o=ctx.createOscillator();o.frequency.value=rate;const g=gain(depth);o.connect(g);for(const x of to)g.connect(x);o.start(t);pad.all.push(o);};
    for(let k=0;k<4;k++){const g=gain(k?0.2:0.17);pad.v.push([-6,6].map((cents,j)=>{const o=ctx.createOscillator();o.type='sawtooth';o.detune.value=cents;shake(0.13+0.05*k+0.03*j,3.5,o.detune);o.frequency.setValueAtTime(hz(m[k]),t);o.connect(g);o.start(t);pad.all.push(o);return o;}));chain(g,pan([0,-0.45,0.1,0.5][k]),pad.f1);}
    chain(pad.f1,pad.f2,drive(1.2),pad.out,bus.moogpad);shake(0.09,150,pad.f1.frequency,pad.f2.frequency);pad.out.gain.setTargetAtTime(0.38,t,0.35);}
  if(!fresh)pad.v.forEach((v,k)=>v.forEach(o=>o.frequency.setTargetAtTime(hz(m[k]),t,0.045+0.01*k)));
  for(const f of [pad.f1.frequency,pad.f2.frequency]){f.cancelScheduledValues(t);f.setTargetAtTime(1500,t,0.28);f.setTargetAtTime(620,t+0.9,0.9);}
  padOn={c,m};
}
// ---- String machine: plain saws through three short delays that waver against each other, which is what makes it shimmer
let stringsOn=null;const ringing=new Map();
const ensemble=()=>{const i=gain(0.3),lp=filt('lowpass',4600,0.4);chain(i,filt('highpass',220),lp);[0,1/3,2/3].forEach((ph,k)=>{const d=ctx.createDelay(0.05);d.delayTime.value=0.009;lfo(0.62,0.0022,d.delayTime,ph);lfo(6.1,0.00022,d.delayTime,ph);chain(lp,d,pan([-0.75,0,0.75][k]),bus.machine);});return i;};
function stringMachine(t,c){
  if(c?stringsOn&&Answer.same(stringsOn.c,c):!stringsOn)return;
  const m=c?Answer.hold(c,stringsOn&&stringsOn.m):null,all=m?[...m.slice(1),...m.slice(1).map(x=>x+12)]:[],to=once('machine',ensemble);stringsOn=c?{c,m}:null;
  for(const [k,x] of ringing)if(!all.includes(k)){ringing.delete(k);const p=x.g.gain;if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);p.setTargetAtTime(0,t,c?0.18:0.22);x.o.stop(t+2);}
  for(const k of all)if(!ringing.has(k)){const o=ctx.createOscillator(),g=gain(0);o.type='sawtooth';o.frequency.value=hz(k);g.gain.setValueAtTime(0,t);g.gain.setTargetAtTime(m.includes(k)?0.2:0.13,t,0.16);o.connect(g).connect(to);o.start(t);o.onended=()=>g.disconnect();ringing.set(k,{o,g});}
}
// ---- Chords on the electric pianos: third, fifth, seventh and ninth (the bass has the root). Each entry: 16th: [how long, how hard]
const COMP={
  rhodeskeys:{straight:[{0:[5,0.66],6:[1.5,0.42],10:[5,0.56]},{0:[3,0.62],3:[6,0.5],10:[2,0.4],14:[2,0.52]},{0:[6,0.66],7:[2,0.4],10:[5,0.58]},{0:[3,0.6],6:[6,0.55],14:[1.6,0.44]}]},
  epkeys:{straight:[{0:[3,0.8],4:[1.2,0.45],6:[3,0.68],10:[1.3,0.5],12:[2.5,0.66]},{0:[2,0.78],3:[2.6,0.64],8:[1.3,0.48],10:[3,0.72],14:[2,0.66]}]}};
const PLAIN={swung:[{0:[3,0.7],6:[2,0.5],8:[3,0.64]},{0:[3,0.7],4:[2,0.46],6:[3,0.58],12:[2,0.5],14:[2,0.6]}],fast:[{0:[5,0.66],8:[5,0.58]},{0:[3,0.64],6:[4,0.52],12:[3,0.5]}],waltz:[{0:[4,0.66],4:[2.5,0.46],8:[2.5,0.5]}],six:[{0:[5,0.66],6:[3.5,0.52],10:[1.8,0.44]}]};
const hands={};
function voicing(k,c,key){
  const min=c.type[0]==='m'&&c.type!=='maj7',sev=c.type.includes('7'),r=c.root%12,nine=(r+2)%12,t=[(r+(min?3:4))%12,(r+7)%12,...(sev?[(r+(c.type==='maj7'?11:10))%12,Answer.scale(c,key).has(nine)?nine:r]:[r])],hand=hands[k];let best=null,top=1e9;
  for(let a=0;a<t.length;a++)for(let low=52;low<=63;low++)if(low%12===t[a]){const v=[low];for(let j=1;j<t.length;j++){let m=v[j-1]+1;while(m%12!==t[(a+j)%t.length])m++;v.push(m);}
    let s=Math.abs(v.reduce((a,b)=>a+b)/v.length-62)*1.5;if(hand)v.forEach((m,j)=>s+=Math.abs(m-hand[Math.min(j,hand.length-1)]));if(v[1]-v[0]<2&&v[0]<57)s+=5;if(s<top){top=s;best=v;}}
  return hands[k]=best;
}
const lastComp={};
function comp(k,x){
  const {t,i,len,six,c,o,beat,swung,bar,power}=x,set=beat===6?PLAIN.six:len===12?PLAIN.waltz:swung?PLAIN.swung:six<0.105?PLAIN.fast:COMP[k].straight,next=o&&o.next&&o.next.root!==null&&o.next.type!=='N.C.'?o.next:null;
  let hit=set[bar%set.length][i];if(hit&&power.calm>0.5&&hit[1]<0.5)hit=null;const moved=!lastComp[k]||!Answer.same(lastComp[k],c);if(!hit&&moved)hit=[4,0.56];if(!hit)return; // a new chord is always played
  const early=i>=len-2&&next&&!Answer.same(next,c),c2=early?next:c;let n=hit[0];
  if(!early&&o)for(let j=1;j<n;j++){const y=i+j<len?o.now[i+j]:next||c;if(y&&!Answer.same(y,c)){n=j;break;}} // let go when the chord moves on
  const ep=k==='epkeys',v0=hit[1]*(1-0.3*power.calm)*(1+0.15*power.drive),to=once(k,()=>ep?desk(bus.epkeys,0.19):suitcase(bus.rhodeskeys,0.42));if(!players[ep?'wurli':'rhodes'])return;
  voicing(k,c2,o?o.key:null).forEach((m,j,a)=>keys(ep?'epiano':'rhodes',Math.max(now(),t+0.005*j+R()*0.005),m,six*n,Math.min(1,v0*(0.93+R()*0.12)*(j===a.length-1?1.08:0.95)),to,ep?0.16:0.085));
  lastComp[k]=c2;
}
// ---- Percussion. It reads the drum pattern that is playing: the tambourine leans where the snare does, and everything follows its swing.
function tap(file,take,t,v,to,side,len){
  if(!players[file]||t<now()-0.04)return;const l=players[file].filter(x=>x.take===take),x=l[Math.floor(R()*l.length)],n=ctx.createBufferSource(),g=gain(v*(0.92+R()*0.16));
  n.buffer=x.buf;n.playbackRate.value=0.985+R()*0.03;t=Math.max(t,now());if(len)g.gain.setTargetAtTime(0,t+len,0.03);chain(n,g,once('pan'+file,()=>{const p=pan(side);p.connect(to);if(roomSend)p.connect(roomSend);return p;}));n.onended=()=>g.disconnect();n.start(t,x.at);
}
const HAND={4:{0:['l',0.5],3:['z',0.3],4:['z',0.55],6:['l',0.34],10:['c',0.6],12:['z',0.42],14:['c',0.62],15:['c',0.5]},waltz:{0:['l',0.55],4:['z',0.5],6:['c',0.36],8:['c',0.58],10:['c',0.5]},6:{0:['l',0.55],4:['c',0.45],6:['z',0.55],8:['l',0.3],10:['c',0.58]}};
function percussion(x){
  const {t,i,len,six,beat,swung,bar,power,back,on}=x,even=i%2===0,size=beat===6?6:len===12?'waltz':4,slow=six>0.155,loud=(1-0.35*power.calm)*(1+0.15*power.drive)*(0.96+0.05*Math.sin(bar*1.3+i)),at=()=>t+0.003+gauss()*0.0035;
  if(on.tamb&&(even||slow&&!swung)){const strong=back>=7,v=strong?0.86:i%beat===0?0.34:even?0.25:0.14;tap('tamb',strong||i%4===0?'down':'up',at()-0.014,v*loud,bus.tamb,0.38,strong?0:0.11);}
  if(on.shaker&&(even||!swung&&beat===4&&six>0.1))strike('q',at(),(i%beat===0?0.5:even?0.42:0.24)*loud,bus.shaker);
  if(on.congas){const h=HAND[size][i];if(h&&(even||!swung&&six>0.1)&&(i<15||bar%2))strike(h[0],at(),h[1]*loud,bus.congas);}
  if(on.guiro){
    const long=size===4?i%8===0:size===6?i%6===0:i===0,short=size===4?[4,6,12,14].includes(i):size===6?i%6===4:i===4||i===8;
    if(long)tap('guiro','scrape',at(),0.3*loud,bus.guiro,-0.42,six*3);if(short)tap('guiro','tick',at(),(i%4?0.2:0.26)*loud,bus.guiro,-0.42);}
}
// a style's own tambourine, shaker or congas make way for the layer of the same kind
const TAKEN={t:'tamb',q:'shaker',c:'congas',z:'congas',l:'congas'};
// one 16th. x: t, i, len, six, c (the chord, or null), o (what is known ahead), beat, swung, bar, power, back (how hard the snare is written here)
function step(x){
  const on=k=>$(k).checked;x.on={tamb:on('tamb'),shaker:on('shaker'),congas:on('congas'),guiro:on('guiro')};
  moogPad(x.t,on('moogpad')?x.c:null);stringMachine(x.t,on('machine')?x.c:null);
  for(const k in COMP)if(on(k)&&x.c)comp(k,x);else lastComp[k]=null;
  percussion(x);
}
function hush(t){moogPad(t,null);stringMachine(t,null);for(const k in lastComp)lastComp[k]=null;}
return {note,step,hush,TAKEN,double:true};
})();
