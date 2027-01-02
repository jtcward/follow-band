// Writes the bass part one bar at a time, the way a player thinks: hold down the style, hear the next chord
// coming, and walk or step into it. It sketches a few dozen versions of the bar, scores each one, and plays one
// of the best. What you teach it on the "Teach the bass" page moves those scores.
// No audio and no screen in here, so it can be tested alone and moved to pedal hardware later.
const BassLines=(()=>{
const LOW=28,HIGH=50; // E on the low string, up to D on the G string
const mod=(x,n)=>((x%n)+n)%n;
const MAJOR=[0,2,4,5,7,9,11];
const minor=c=>c.type[0]==='m'&&c.type!=='maj7';
const same=(a,b)=>!!a&&!!b&&mod(a.root,12)===mod(b.root,12)&&minor(a)===minor(b);

// How each family of styles likes to move. unit is the note length it walks in, in 16ths.
// The rest are starting scores for the things a line can do (see measure).
const FAMILY={
  country:{unit:4,walk:1.1,step:0.5,chroma:-0.6,fifth:-0.4,down:-0.2,busy:-0.6,low:0.9,octave:-1.5,ghost:-1.2,short:0.5,colour:-0.1},
  shuffle:{unit:4,walk:1.2,step:0.4,chroma:0.3,fifth:-0.3,down:0,busy:0.2,low:0.2,octave:-0.6,ghost:-0.6,short:-0.2,colour:0.5},
  soft:{unit:2,walk:0.6,step:0.7,chroma:-0.6,fifth:-0.2,down:0.2,busy:-0.6,low:0.4,octave:-0.6,ghost:-0.8,short:-0.8,colour:0.1},
  rock:{unit:2,walk:0.7,step:0.5,chroma:-0.2,fifth:-0.1,down:0,busy:0,low:0.2,octave:-0.8,ghost:-0.9,short:-0.3,colour:0},
  soul:{unit:2,walk:0.6,step:0.7,chroma:0.6,fifth:-0.1,down:0,busy:0.3,low:0.2,octave:0.3,ghost:0.3,short:0.2,colour:0.4},
  // root and low fifth in steady eighths, hardly ever anything else
  funky:{unit:2,walk:0.2,step:0.2,chroma:-0.3,fifth:0,down:0,busy:2.4,low:1.4,octave:-1.5,ghost:-1.2,short:0.5,colour:-0.5},
  latin:{unit:2,walk:0,step:0.4,chroma:0,fifth:0.5,down:-0.2,busy:0,low:0.2,octave:0.2,ghost:-0.5,short:-0.2,colour:0}};
const TAUGHT=['walk','step','chroma','fifth','down','busy','low','octave','ghost','short','colour'];
function familyOf(style){
  if(/shuffle|western swing|jazz swing|laid-back blues/i.test(style))return 'shuffle';
  if(/country funk/i.test(style))return 'funky';
  if(/outlaw|country|bluegrass/i.test(style))return 'country';
  if(/bossa|latin|samba|cha-cha/i.test(style))return 'latin';
  if(/yacht|disco|memphis|motown|funk|smooth soul|blues groove|chugging/i.test(style))return 'soul';
  if(/heartland|classic|southern rock drive/i.test(style))return 'rock';
  return 'soft';
}

// The major key that holds the most of these chords (a minor key counts as its relative major). null if there is nothing to go on.
function keyOf(chords){
  let best=null,top=0;const list=chords.filter(c=>c&&c.root!==null);
  for(let k=0;k<12;k++){let s=0;
    list.forEach((c,i)=>{const d=mod(c.root-k,12),fit=minor(c)?{2:1,4:1,9:1}[d]:{0:1.15,5:1,7:c.type==='7'?1.1:1,10:0.5,2:0.3,4:0.2}[d];
      s+=(fit||-0.5)+(d===0&&!minor(c)&&(i===0||i===list.length-1)?0.3:0);});
    if(s>top){top=s;best=k;}}
  return best;
}
// notes that sound right while this chord is ringing: the key's scale, bent to fit the chord
function scaleOf(chord,key){
  const r=mod(chord.root,12),third=minor(chord)?3:4,set=new Set(key===null||key===undefined?(minor(chord)?[0,2,3,5,7,9,10]:[0,2,4,5,7,9,10]).map(x=>(r+x)%12):MAJOR.map(x=>(key+x)%12));
  set.delete((r+7-third)%12);set.add((r+third)%12);set.add(r);set.add((r+7)%12);if(chord.type==='7')set.delete((r+11)%12);
  return set;
}
// n scale notes leading to a pitch from below (dir 1) or above (dir -1), in playing order
function leadIn(to,dir,n,scale,chroma){
  const out=[];let m=to-dir;
  if(chroma){out.unshift(m);m-=dir;}
  while(out.length<n){if(scale.has(mod(m,12)))out.unshift(m);m-=dir;}
  return out;
}
const places=c=>{const out=[];for(let m=LOW;m<=43;m++)if(m%12===mod(c.root,12))out.push(m);return out;};
const UP=(c,d)=>({R:0,3:minor(c)?3:4,5:7,6:minor(c)?10:9,7:10,8:12})[d];

// One random version of the bar. o is described at plan().
function sketch(o,unit){
  const rnd=o.rnd,flip=p=>rnd()<p,pick=a=>a[Math.floor(rnd()*a.length)],n=o.chords.length,from=o.from||0,beat=o.beat;
  const low=flip(0.5),octave=flip(0.25),ghost=flip(0.25),short=flip(0.4),plain=flip(0.2);
  // rhythm: the style's own pattern, or your strum accents while it follows you
  const row=pick(o.rows);let on=[];
  if(o.hits)on=o.hits.map(i=>[i,i>=n/2&&!o.hits.some(x=>x>=n/2&&x<i)?'5':'R']);
  else for(let i=0;i<n;i++)if(row[i]!=='.')on.push([i,row[i]]);
  if(plain&&!o.hits)on=on.filter(([i])=>i%beat===0||i%(n/2)===0);
  // cut the bar where the chord changes
  const segs=[];for(let i=from;i<n;i++){const s=segs[segs.length-1];if(s&&same(s.c,o.chords[i]))s.b=i+1;else segs.push({c:o.chords[i],a:i,b:i+1});}
  const notes=[],marks={walk:0,step:0,chroma:0,fifth:0,down:0};let land=o.land,prev=o.prev;
  segs.forEach((s,k)=>{
    const home=places(s.c),near=prev===null||prev===undefined?home[0]:home.reduce((a,b)=>Math.abs(b-prev)<Math.abs(a-prev)?b:a);
    const root=land&&mod(land-s.c.root,12)===0?land:flip(0.7)?near:pick(home);land=null;
    const next=k<segs.length-1?segs[k+1].c:o.next,moving=next&&!same(next,s.c),room=s.b-s.a;
    // how to get to the next chord
    let lead=[],at=[];
    if(moving&&flip(0.8)){
      const to=pick(places(next)),kind=pick(['walk','walk','step','step','fifth']),gap=kind==='walk'?unit:flip(0.6)?unit:2;
      let count=kind==='walk'?(unit===2&&beat===4&&flip(0.25)?4:beat===6||n===12?2:flip(0.25)?3:2):1;
      while(count&&count*gap>room-Math.min(beat,4))count--;
      if(count){const dir=flip(0.6)?1:-1,chroma=flip(0.35);
        if(kind==='fifth'){const m=to-5>=LOW?to-5:to+7;lead=[m];marks.fifth=1;}
        else{lead=leadIn(to,dir,count,scaleOf(s.c,o.key),chroma);if(count>1)marks.walk=1;else marks.step=1;if(dir<0)marks.down=1;if(chroma)marks.chroma=1;}
        if(lead.some(m=>m<LOW||m>HIGH)||lead[0]===root&&count===1)return void(s.bad=true);
        at=lead.map((_,j)=>s.b-(lead.length-j)*gap);land=to;}
    }
    const stop=at.length?at[0]:s.b;
    const mine=on.filter(([i])=>i>=s.a&&i<stop);
    if((s.a>from||from===0)&&(!mine.length||mine[0][0]!==s.a))mine.unshift([s.a,'R']); // always say the new chord's name
    if(mine.length&&mine[0][0]===s.a&&(s.a>from||from===0))mine[0]=[s.a,'R'];
    let sprung=false;
    for(const [i,d] of mine){
      if(d==='x'){notes.push({i,m:root,x:true});continue;}
      let what=d;if(octave&&!sprung&&d==='R'&&i>s.a&&i%beat===beat/2){what='8';sprung=true;}
      let m=root+UP(s.c,what);if('567'.includes(what)&&low&&m-12>=LOW)m-=12;if(m>HIGH)m-=12;
      notes.push({i,m,d:what});
    }
    if(ghost&&!o.hits&&room>=8){const i=s.a+beat-1;if(i<stop&&!mine.some(x=>x[0]===i))notes.push({i,m:root,x:true});}
    lead.forEach((m,j)=>notes.push({i:at[j],m,lead:true}));
    const heard=notes.filter(x=>!x.x);if(heard.length)prev=heard[heard.length-1].m;
  });
  if(segs.some(s=>s.bad))return null;
  notes.sort((a,b)=>a.i-b.i);
  notes.forEach((x,j)=>{const gap=(j+1<notes.length?notes[j+1].i:n)-x.i;x.n=x.x?0:gap*(short&&!x.lead?0.55:gap>2?0.92:0.82);
    x.v=x.x?0.25:x.lead?0.66+0.05*(x.i>=n-2):x.i===0?0.92:x.i%beat===0?0.75:x.i%2===0?0.65:0.55;});
  return {notes,land,prev,marks,flags:{low,octave,ghost,short},body:[row,low,octave,ghost,short,plain].join()};
}
// what a version does, as numbers from about 0 to 1
function measure(s,o){
  const real=s.notes.filter(x=>!x.x),n=o.chords.length,f={...s.marks};
  f.busy=s.notes.length/(n/2);f.low=real.some(x=>'567'.includes(x.d)&&x.d&&x.m<33)||s.flags.low&&real.some(x=>x.d==='5')?1:0;
  f.octave=real.some(x=>x.d==='8')?1:0;f.ghost=s.notes.some(x=>x.x)?1:0;f.short=s.flags.short?1:0;
  f.colour=real.filter(x=>['3','6','7'].includes(x.d)).length/Math.max(1,real.length);
  return f;
}
function worth(s,f,o,w){
  let v=0;for(const k of TAUGHT)v+=w[k]*f[k];
  const real=s.notes.filter(x=>!x.x),line=real.map(x=>x.m);if(o.prev)line.unshift(o.prev);if(s.land)line.push(s.land);
  for(let i=1;i<line.length;i++){const j=Math.abs(line[i]-line[i-1]);if(j>7&&j!==12)v-=0.35;else if(j===12)v-=0.1;} // awkward jumps
  const lead=real.findIndex(x=>x.lead);if(lead>0)v-=Math.max(0,Math.abs(real[lead].m-real[lead-1].m)-4)*0.25; // a walk should start near where the hand is
  if(lead>0&&real[lead].m===real[lead-1].m)v-=0.6; // and not by repeating the note it is on
  v-=real.reduce((a,x)=>a+Math.max(0,x.m-41)+Math.max(0,30-x.m)*0.3,0)/Math.max(1,real.length)*0.3; // stay down low
  if(s.land&&s.land>40)v-=0.4;
  if(o.end)v+=(f.walk*0.9+f.step*0.4)*o.end; // the end of a phrase is where players walk
  if(o.was){if(o.was.body===s.body)v+=1.1;if(o.was.led&&f.walk&&!o.end)v-=0.5;} // keep a figure going, but don't walk every single bar
  return v;
}
// o: style, rows (patterns), beat (16ths in a beat), chords (one per 16th of this bar), next (the chord after this bar, or null),
// key, hits (your strum accents, or null), end (0, or 1 at the end of a phrase, 2 at the end of a section), from (16th to start at),
// land and prev and was (carried from the bar before), taste, rnd, heat (how adventurous the pick is)
function plan(o){
  o={rnd:Math.random,heat:0.35,...o};
  const fam=familyOf(o.style),base=FAMILY[fam],w={},t=o.taste;
  for(const k of TAUGHT)w[k]=base[k]+(t?((t.all[k]||0)+((t.by[fam]||{})[k]||0)):0);
  const unit=o.beat===6?2:base.unit,list=[];
  for(let i=0;i<90;i++){const s=sketch(o,unit);if(!s)continue;const f=measure(s,o);list.push({s,f,v:worth(s,f,o,w)});}
  const top=Math.max(...list.map(x=>x.v)),odds=list.map(x=>Math.exp((x.v-top)/o.heat));
  let r=o.rnd()*odds.reduce((a,b)=>a+b,0),k=0;while(k<list.length-1&&(r-=odds[k])>0)k++;
  const {s,f}=list[k];
  return {notes:s.notes,land:s.land||null,prev:s.prev,f,was:{body:s.body,led:!!f.walk}};
}
// a whole chart, bar by bar, going round at the end
function line(o,bars){
  let was=null,land=null,prev=null;const out=[],sum={};
  bars.forEach((chords,b)=>{const p=plan({...o,chords,next:bars[(b+1)%bars.length][0],end:b===bars.length-1?1:0,was,land,prev});
    was=p.was;land=p.land;prev=p.prev;out.push(p.notes);for(const k of TAUGHT)sum[k]=(sum[k]||0)+p.f[k]/bars.length;});
  return {bars:out,f:sum};
}

// ---- Learning your taste from "this one is better than that one"
const newTaste=()=>({n:0,all:{},by:{}});
const says=(t,fam,f)=>TAUGHT.reduce((s,k)=>s+((t.all[k]||0)+((t.by[fam]||{})[k]||0)+FAMILY[fam][k])*f[k],0);
function learn(t,style,won,lost){
  const fam=familyOf(style),by=t.by[fam]=t.by[fam]||{},p=1/(1+Math.exp(says(t,fam,lost)-says(t,fam,won))),rate=1.3/(1+t.n/40);
  for(const k of TAUGHT){const by_=(1-p)*(won[k]-lost[k])*rate;
    t.all[k]=clamp((t.all[k]||0)*0.995+by_*0.4);by[k]=clamp((by[k]||0)*0.995+by_*0.6);}
  t.n++;return t;
}
const clamp=x=>Math.max(-2.5,Math.min(2.5,x));
// two versions of the same chart that differ in a way worth asking about
function pair(o,bars){
  const pool=Array.from({length:14},()=>line({...o,heat:1.3},bars)),far=(a,b)=>TAUGHT.reduce((s,k)=>s+Math.abs(a.f[k]-b.f[k]),0);
  const fam=familyOf(o.style),t=o.taste||newTaste();let best=null,top=-1;
  for(let i=0;i<pool.length;i++)for(let j=0;j<i;j++){const v=far(pool[i],pool[j])-0.5*Math.abs(says(t,fam,pool[i].f)-says(t,fam,pool[j].f));if(v>top){top=v;best=[pool[i],pool[j]];}}
  return best;
}
const WORDS={walk:['walking into chord changes','walking into changes'],step:['one lead-in note before a change','lead-in notes'],chroma:['half-step slides into a chord','half-step lead-ins'],fifth:['jumping from the fifth','jumps from the fifth'],
  down:['coming down into a chord','coming down into chords'],busy:['more notes','busy lines'],low:['the low fifth','low fifths'],octave:['octave jumps','octave jumps'],ghost:['muted thumps','muted thumps'],short:['short, thumpy notes','short notes'],colour:['notes besides the root and fifth','notes besides the root and fifth']};
function describe(t,style){
  const fam=familyOf(style),all=TAUGHT.map(k=>[k,(t.all[k]||0)+((t.by[fam]||{})[k]||0)]).filter(x=>Math.abs(x[1])>0.35).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,4);
  return {more:all.filter(x=>x[1]>0).map(x=>WORDS[x[0]][0]),less:all.filter(x=>x[1]<0).map(x=>WORDS[x[0]][1])};
}

// ---- Hearing a progression come round again. bars is what you played, two chords a bar (first and second half).
// Returns the next bar's two chords once the last few bars match an earlier pass, or null.
function guess(bars){
  const n=bars.length,eq=(a,b)=>same(a[0],b[0])&&same(a[1],b[1]);let best=null,top=0;
  for(let size=1;size<=16&&size<n;size++){
    let run=0;const seen=[];
    while(run<n-size&&eq(bars[n-1-run],bars[n-1-run-size])){for(const c of bars[n-1-run])if(!seen.some(x=>same(x,c)))seen.push(c);run++;}
    if(run>=Math.max(2,Math.min(size,4))&&seen.length>1&&run>top){top=run;best=bars[n-size];}
  }
  return best;
}
return {plan,line,pair,learn,newTaste,describe,guess,keyOf,scaleOf,same,familyOf,TAUGHT,FAMILY,says};
})();
if(typeof module!=='undefined')module.exports=BassLines;
