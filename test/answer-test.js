// The answer phrases: every note must fit the chord it is played over
const A=require('../sideman/answer.js');let bad=0;const ok=(n,c,x)=>{if(!c){bad++;console.log('FAIL',n,x||'');}else console.log('ok',n);};
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};const C=(root,type='')=>({root,type});
const songs=[[7,[C(7),C(2),C(0),C(7)]],[9,[C(9),C(6,'m'),C(2),C(4,'7')]],[0,[C(9,'m7'),C(5,'maj7'),C(0),C(7,'7')]],[null,[C(4,'7'),C(9,'7'),C(11,'7'),C(1,'m')]],[2,[C(4),C(9,'7'),C(10),C(11,'m')]]];
let clash=0,step=0,dull=0,range=0,none=0,land=0,count=0;const shown={};
for(const kind of ['piano','honky','wurli','bells','sax','trumpet','mandolin','steel','fiddle'])for(const [key,l] of songs)for(const [n,beat] of [[8,4],[12,6],[6,6]])for(const sec of [0.09,0.16])for(let r=0;r<12;r++){
  const a=l[r%4],b=l[(r+1)%4],next=r%5===4?null:l[(r+2)%4],chords=Array.from({length:n},(_,i)=>r%2&&i>=n/2?b:a),at=i=>i<n?chords[i]:next;
  const {notes}=A.phrase({kind,chords,next,key,beat,sec,last:r%3?70:0,rnd});count++;if(!notes.length){none++;continue;}
  notes.forEach((x,k)=>{const c=at(x.i),P=A.PLAYERS[kind],to=notes[k+1];if(x.m<P.low||x.m>P.high)range++;
    if(x.main&&!A.fits(x.m,c))clash++;if(x.pair&&!A.fits(x.pair,c)&&(x.main||x.n>2))clash++;
    if(!A.fits(x.m,c)&&!(to&&Math.abs(to.m-x.m)<=(kind==='sax'||kind==='trumpet'?3:2)&&x.n<=2))step++;});
  const e=notes[notes.length-1];if(next?e.i!==n:e.i>=n)land++;if(new Set(notes.map(x=>x.m)).size<2&&notes.length>2)dull++;
  if(r===1&&n===8&&sec===0.16)(shown[kind]=shown[kind]||[]).push(notes.map(x=>x.i+':'+x.m+(x.pair?'/'+x.pair:'')).join(' '));
}
console.log(shown);
ok('always finds a phrase',!none,none+' of '+count);ok('notes on the beat, long notes and second notes fit the chord',!clash,clash);ok('other notes step into the next one',!step,step);
ok('stays in range',!range,range);ok('ends on the next chord, or inside the bar',!land,land);ok('not stuck on one note',dull<count*0.02,dull+' of '+count);
const {rhythm}=A.phrase({kind:'fiddle',chords:Array(8).fill(C(7)),next:C(0),key:7,beat:4,sec:.12,rnd}),again=A.phrase({kind:'fiddle',chords:Array(8).fill(C(2)),next:C(7),key:7,beat:4,sec:.12,rhythm,rnd});ok('can repeat a rhythm',again.rhythm.join()===rhythm.join());
let far=0,wrong=0;for(const [,l] of songs){let p=null;for(const c of [...l,...l]){const h=A.hold(c,p);if(h.some(m=>!A.fits(m,c))||A.tones(c).some(t=>!h.some(m=>m%12===t)))wrong++;if(p&&h.some((m,k)=>Math.abs(m-p[k])>6))far++;p=h;}}
ok('strings hold the whole chord',!wrong,wrong);ok('strings move little',!far,far);
let off=0,jump=0;for(const [,l] of songs){let p=null;for(const c of [...l,...l]){const h=A.drone(c,p);if(h.length!==4||h.some(m=>!A.fits(m,c))||A.tones(c).some(t=>!h.some(m=>m%12===t))||(h[0]-c.root)%12)off++;if(p&&h.slice(1).some((m,k)=>Math.abs(m-p[k+1])>7))jump++;p=h;}}
ok('organ holds the whole chord over its root',!off,off);ok('no organ note leaps more than a fifth',!jump,jump);
let sour=0,leap=0;for(const [,l] of songs){let p=null;for(const c of [...l,...l]){const h=A.harmony(c,p);if(!h||h.some(m=>!A.fits(m,c)))sour++;else if(p&&h.some((m,k)=>Math.abs(m-p[k])>5))leap++;p=h;}}
ok('the singers stay in the chord',!sour,sour);ok('no singer leaps',!leap,leap);
console.log('bad',bad);process.exit(bad?1:0);
