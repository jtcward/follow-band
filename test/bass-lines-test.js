// node test/bass-lines-test.js
const B=require('../bass-lines.js'),fs=require('fs'),assert=require('assert');
const N=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],nm=m=>N[m%12]+(Math.floor(m/12)-1);
const C=s=>{const m=/^([A-G]#?)(.*)$/.exec(s);return {root:40+(N.indexOf(m[1])+8)%12,type:m[2]};};
const html=fs.readFileSync(__dirname+'/../index.html','utf8'),P=eval('({'+/const P=\{([\s\S]*?)\n\};/.exec(html)[1]+'})');
for(const p of Object.values(P)){p.b=[].concat(p.b);p.n=[].concat(p.k)[0].length;}
let seed=7;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const beatOf=s=>/6\/8/.test(s)?6:4,bar=(s,...c)=>Array.from({length:P[s].n},(_,i)=>C(c[Math.floor(i*c.length/P[s].n)]));
const SONG=[['G'],['C'],['D','C'],['Em']];
// every style, many times: playable range, in time, says each new chord's root on its first beat, walks end next to the target
for(const s in P)for(let k=0;k<60;k++){
  const bars=SONG.map(c=>bar(s,...c)),l=B.line({style:s,rows:P[s].b,beat:beatOf(s),key:7,rnd,hits:k%3===0?[0,6,P[s].n-4]:null},bars);
  l.bars.forEach((notes,b)=>{let was=-1;
    for(const x of notes){assert(x.i>was&&x.i<P[s].n,s+' order');was=x.i;assert(x.m>=28&&x.m<=50,s+' range '+x.m);assert(x.x||x.n>0&&x.i+x.n<=P[s].n+1e-9);}
    bars[b].forEach((c,i)=>{if(i&&B.same(c,bars[b][i-1]))return;const x=notes.find(x=>x.i===i);assert(x&&!x.x&&x.m%12===c.root%12,s+' root on change');});
    const last=notes[notes.length-1],to=l.bars[(b+1)%4][0].m;if(last.lead&&b<3)assert([1,2,3,5,7].includes(Math.abs(last.m-to)),s+' lands '+nm(last.m)+'>'+nm(to));
  });
}
assert.equal(B.keyOf(['G','C','D','G'].map(C)),7);assert.equal(B.keyOf(['Am','F','C','G'].map(C)),0);assert.equal(B.keyOf(['A','D','E7'].map(C)),9);
// a progression is guessed on its second time round, and not before
const h=(...c)=>c.map(x=>{const p=x.split('/');return [C(p[0]),C(p[1]||p[0])];});
assert.equal(B.guess(h('G','C','D','G')),null);assert(B.same(B.guess(h('G','C','D','Em','G','C','D','Em'))[0],C('G')));
assert(B.same(B.guess(h('G','G','C','C','G','G','C','C','G','G'))[0],C('C')));assert.equal(B.guess(h('G','G','G','G','G')),null);
assert(B.same(B.guess(h('G/D','C','G/D','C'))[1],C('D')));assert.equal(B.guess(h('G','C','D','Em','G','C','D','A')),null);
// planning part way through a bar, with nothing known about what comes next
{const p=B.plan({style:'Classic rock',rows:P['Classic rock'].b,beat:4,chords:bar('Classic rock','D'),next:null,from:6,rnd});assert(p.notes.every(x=>x.i>=6)&&p.land===null);}
// does teaching work? A pretend listener with a fixed hidden taste answers, then judges pairs it was not taught on.
{const s='Country two-step',bars=SONG.map(c=>bar(s,...c));let before=0,after=0,gain=0;const people=16,M=20;
  for(let q=0;q<people;q++){
    const like=Object.fromEntries(B.TAUGHT.map(k=>[k,(rnd()-0.5)*5])),judge=f=>B.TAUGHT.reduce((a,k)=>a+like[k]*f[k],0),t=B.newTaste(),o={style:s,rows:P[s].b,beat:4,key:7,rnd};
    const avg=t=>{let a=0;for(let i=0;i<M;i++)a+=judge(B.line({...o,taste:t},bars).f)/M;return a;};
    const test=Array.from({length:M},()=>B.pair({...o},bars)),right=()=>test.filter(([a,b])=>(judge(a.f)>judge(b.f))===(B.says(t,'country',a.f)>B.says(t,'country',b.f))).length/M;
    before+=right()/people;const a0=avg(null);
    for(let i=0;i<20;i++){const [a,b]=B.pair({...o,taste:t},bars);const [w,l]=judge(a.f)>judge(b.f)?[a,b]:[b,a];B.learn(t,s,w.f,l.f);}
    after+=right()/people;gain+=(avg(t)>a0)/people;}
  console.log(`taste: agrees with the listener ${(before*100).toFixed()}% before, ${(after*100).toFixed()}% after 20 choices; its lines got better for ${(gain*100).toFixed()}% of listeners`);
  assert(after>0.75&&gain>0.85);}
if(process.argv[2]==='show')for(const s of ['Country two-step','Classic rock','70s soft rock','Memphis soul (Let\'s Stay Together feel)','Rock shuffle (Statesboro Blues feel)','Bossa nova'])for(let v=0;v<2;v++){
  const l=B.line({style:s,rows:P[s].b,beat:4,key:7,rnd},[['G'],['C'],['D'],['G']].map(c=>bar(s,...c)));
  console.log(s.padEnd(18).slice(0,18),l.bars.map(b=>b.map(x=>x.i+':'+(x.x?'x':nm(x.m))+(x.lead?'*':'')).join(' ')).join(' | '));}
{const o={style:'Classic rock',rows:P['Classic rock'].b,beat:4,key:7,chords:bar('Classic rock','G'),next:C('C')},t=process.hrtime.bigint();for(let i=0;i<200;i++)B.plan(o);console.log('one bar takes',(Number(process.hrtime.bigint()-t)/2e8).toFixed(2),'ms');}
console.log('ok');
