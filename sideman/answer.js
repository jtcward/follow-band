// Writes the short phrases an answer instrument plays between your lines, and the chords the strings hold.
// It sketches a few dozen phrases, throws out any that clash, and keeps the one that sings best.
// The rules: a note on the beat, a long note and the last note always belong to the chord under them. Notes in between may
// come from the key, but only on the way by step to the next note. When the next chord is known, the phrase ends on it.
// No audio and no screen in here. Test: node test/answer-test.js
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.Answer=make();})(this,function(){
const mod=(x,n)=>((x%n)+n)%n,isMinor=c=>c.type[0]==='m'&&c.type!=='maj7';
const tones=c=>[0,isMinor(c)?3:4,7,...(c.type==='maj7'?[11]:c.type.includes('7')?[10]:[])].map(x=>mod(c.root+x,12));
const same=(a,b)=>!!a&&!!b&&a.root!==null&&b.root!==null&&mod(a.root,12)===mod(b.root,12)&&a.type===b.type;
const fits=(m,c)=>tones(c).includes(mod(m,12));
// the key's scale, bent to fit the chord. With no key known: the five notes that are always safe over this chord, plus its own
function scale(c,key){
  const r=mod(c.root,12),own=tones(c);
  if(key===null||key===undefined)return new Set([...own,...(isMinor(c)?[0,3,5,7,10]:[0,2,4,7,9]).map(x=>(r+x)%12)]);
  const s=new Set([0,2,4,5,7,9,11].map(x=>(key+x)%12));
  for(const p of own){if(!s.has(p)){s.delete((p+1)%12);s.delete((p+11)%12);}s.add(p);}
  for(const p of own)s.add(p);
  return s;
}
const near=(m,ok)=>{for(let d=0;d<12;d++){if(ok(m-d))return m-d;if(ok(m+d))return m+d;}return m;};
const snap=(m,c)=>near(m,x=>fits(x,c));

// range, then the rhythms one beat can have (in 16ths): plain ones, and quicker ones for slower songs.
// pair: how often a note gets a second one under it. slip: how often a major third is crushed into from the note below.
// thin: how often a note is left out. end: how many beats the last note lasts. roll: how often it is shaken against its second note. full: the last note is a whole chord.
const PLAYERS={
  piano:{low:62,high:84,mid:72,beat:[[0,2],[0,2],[0,3],[0]],quick:[[0,1,2],[0,2,3]],six:[[0,2,4],[0,4],[0,2]],pair:0.35,slip:0.6,end:2},
  honky:{low:62,high:88,mid:76,beat:[[0,2],[0,2],[0,1,2],[0,2,3]],quick:[[0,1,2,3],[0,1,2],[0,2,3]],six:[[0,2,4],[0,2,4],[0,2,3,4]],pair:0.65,slip:0.85,end:2,roll:0.22},
  wurli:{low:57,high:76,mid:67,beat:[[0,3],[0],[0,2],[0,3]],quick:[[0,3],[0,1,3]],six:[[0,4],[0,2,4],[0]],pair:0.6,slip:0.3,end:2,full:true},
  bells:{low:67,high:88,mid:77,beat:[[0],[0,2],[0]],quick:[[0,2],[0]],six:[[0],[0,4],[0,2,4]],pair:0.45,slip:0,end:3},
  sax:{low:57,high:81,mid:71,beat:[[0,2]],quick:[[0,2]],six:[[0,2,4]],pair:0,end:3.5},
  // roll here is a tremolo: the last note is kept alive with quick strokes
  mandolin:{low:62,high:86,mid:74,beat:[[0,2],[0,2],[0,1,2],[0,2,3]],quick:[[0,1,2,3],[0,1,2],[0,2,3]],six:[[0,2,4],[0,2,4],[0,2,3,4]],pair:0.4,slip:0.45,end:3,trem:0.7},
  trumpet:{low:62,high:81,mid:71,beat:[[0,2]],quick:[[0,2]],six:[[0,2,4]],pair:1,end:3},
  steel:{low:62,high:81,mid:71,beat:[[0],[0,2],[0]],quick:[[0,3]],six:[[0],[0,4]],pair:0.9,end:3.8,thin:0.45},
  fiddle:{low:62,high:83,mid:72,beat:[[0,2],[0,2],[0,3],[0]],quick:[[0,2,3],[0,1,2,3],[0,1,2]],six:[[0,2,4],[0,4],[0,2,3,4]],pair:0.6}};
// o: kind, chords (one per 16th, from where the phrase starts), next (the chord after them, or null), key (0 to 11 or null),
// beat (16ths in a beat), sec (length of a 16th in seconds), last (the note the phrase before ended on), rhythm (repeat this one), rnd.
// Gives {notes:[{i,n,m,v,main,slide,pair,crush,blue,gliss,roll}],rhythm}: slide is how many half steps the note bends up from, pair a second note under it.
function phrase(o){
  if(o.kind==='sax'||o.kind==='trumpet'){const got=blow(o);if(got)return got;}
  if(o.kind==='honky'&&o.beat===4){const got=barrel(o);if(got)return got;}
  const P=PLAYERS[o.kind]||PLAYERS.piano,rnd=o.rnd||Math.random,pick=a=>a[Math.floor(rnd()*a.length)],n=o.chords.length,beat=o.beat;
  const chordAt=i=>i<n?o.chords[i]:o.next,quick=o.sec>0.1;
  let best=null,top=-1e9;const old=o.rhythm,fine=old&&(o.next?old[old.length-1]===n:old[old.length-1]<n);
  for(let go=0;go<90;go++){
    if(go===60&&best&&fine)break;
    let rhythm=fine&&go<60?old:null;
    if(!rhythm){rhythm=[];for(let b=0;b<n;b+=beat){
      const cell=pick(beat===6?P.six:quick&&rnd()<0.35?P.quick:P.beat),rest=b===0&&n>beat&&rnd()<0.3;
      for(const x of cell)if(b+x<n&&!(rest&&x<beat/2))rhythm.push(b+x);}
      if(P.thin)rhythm=rhythm.filter((x,k)=>!k||rnd()>P.thin); // leaves room for the notes to bloom
      if(o.next)rhythm.push(n);
      else{const at=n-beat;rhythm=rhythm.filter(x=>x<=at);if(!rhythm.includes(at))rhythm.push(at);}} // nothing known ahead: come to rest inside the bar
    const N=rhythm.length,gap=k=>(k+1<N?rhythm[k+1]:rhythm[k]+beat*2)-rhythm[k];
    const main=rhythm.map((i,k)=>k===N-1||i%beat===0||gap(k)>2||k===0||!same(chordAt(i),chordAt(i-1)));
    const line=[],from=o.last?o.last+Math.round((rnd()-0.5)*8):P.mid+Math.round((rnd()-0.5)*10),dir=rnd()<0.5?1:-1;let aim=from,ok=true;
    for(let k=0;k<N&&ok;k++){
      if(!main[k]){line.push(null);continue;}
      const c=chordAt(rhythm[k]),end=k===N-1;aim+=k?dir*Math.round(rnd()*4)*(rnd()<0.25?-1:1):0;aim=Math.max(P.low,Math.min(P.high,aim));
      let m=snap(aim,c);if(end){const r=mod(c.root,12),third=(r+(isMinor(c)?3:4))%12;if(rnd()<0.75)m=near(aim,x=>[r,third].includes(mod(x,12)));}
      if(m<P.low||m>P.high)ok=false;line.push(m);
    }
    if(!ok)continue;
    // the notes in between: from the back, so each can step into the one after it
    for(let k=N-1;k>=0&&ok;k--)if(line[k]===null){
      const c=chordAt(rhythm[k]),s=scale(c,o.key),to=line[k+1];let before=k-1;while(before>0&&line[before]===null)before--;
      const back=line[before],way=back===to?(rnd()<0.5?1:-1):Math.sign(back-to),got=[];
      for(let d=1;d<=5;d++)for(const w of [1,-1]){const m=to+d*w;if(m<P.low||m>P.high||!s.has(mod(m,12)))continue;if(d<=2||fits(m,c))got.push([m,w===way?3-d*0.4:1-d*0.4]);}
      if(!got.length){ok=false;break;}
      got.sort((a,b)=>b[1]-a[1]);line[k]=got[Math.min(got.length-1,Math.floor(rnd()*rnd()*3))][0];
    }
    if(!ok)continue;
    let score=rnd()*0.8;const all=o.last?[o.last,...line]:line;
    for(let k=1;k<all.length;k++){const d=Math.abs(all[k]-all[k-1]);score-=d===0?1.2:d<=2?0:d<=4?0.15:d<=7?0.7:d===12?1.5:2.5;
      if(k>1&&Math.abs(all[k]-all[k-2])===0)score-=0.4;}
    const width=Math.max(...line)-Math.min(...line);if(width<3)score-=1.5;if(width>12)score-=1;score-=Math.abs(line[N-1]-P.mid)*0.06;
    const c=chordAt(rhythm[N-1]);if(mod(line[N-1]-c.root,12)===7)score-=0.4;
    if(score>top){top=score;best={line,rhythm,main};}
  }
  if(!best)return {notes:[],rhythm:null};
  const {line,rhythm,main}=best,N=line.length;
  const notes=line.map((m,k)=>{
    const i=rhythm[k],end=k===N-1,len=end?beat*(P.end||2.5):rhythm[k+1]-i,c=chordAt(i),x={i,n:len,m,main:main[k],v:Math.min(1,(end?0.8:i%beat===0?0.78:0.62)+(rnd()-0.5)*0.08),slide:0,pair:0};
    if(main[k]&&len>=2){
      const up=(c.root!==null)&&mod(m-c.root,12),third=up===3||up===4;
      if(o.kind==='steel'&&(third||rnd()<(end?0.6:0.3)))x.slide=up===3?1:2;
      if(o.kind==='fiddle'&&(end||rnd()<0.35))x.slide=1;
      if(P.slip&&up===4&&rnd()<P.slip)x.slide=2; // the slip note: the one below, crushed into the third
      if(P.pair&&rnd()<(end?1:P.pair))x.pair=under(m,c);
      if(end&&P.roll&&x.pair&&rnd()<P.roll)x.roll=true;
      if(end&&P.full)x.full=true;
      if(end&&P.trem&&rnd()<P.trem)x.trem=true;
    }
    return x;});
  return {notes,rhythm};
}
// ---- Barroom piano: hammered two-note chords, thirds and fifths crushed in from the black key below, blue notes that fall into the
// chord, rolls, a rush up the keys now and then, and a shaken landing. Each beat is one of these, in half steps above the chord's root:
// [16th, note, second note under it, half steps the note is crushed from, half steps the second note is crushed from]
const BAR={
  pump:[[0,12,7],[2,12,7]],hammer:[[0,7,4,0,1],[2,7,4]],drive:[[0,12,7],[2,12,7],[3,12,7]],push:[[0,12,4,0,1],[3,12,4]],stab:[[0,7,4,0,1]],
  rock:[[0,7,4,0,1],[2,9,5]],sixth:[[0,12,4,0,1],[2,9]],climb:[[0,4,0,1],[1,7],[2,9]],roll:[[0,4,0,1],[1,7],[2,12],[3,7]],turn:[[0,7,0,1],[1,9],[2,7],[3,4,0,1]],
  fall:[[0,12,7],[1,10],[2,9],[3,7]],slip:[[0,12],[2,10],[3,9]],low:[[0,7],[1,5],[2,3],[3,4]],chop:[[0,7,4,0,1],[2,5],[3,3]],late:[[2,7,4,0,1]],pickup:[[2,4,0,1],[3,7]]};
const FAST=['roll','turn','fall','low'];
function barrel(o){
  const P=PLAYERS.honky,rnd=o.rnd||Math.random,n=o.chords.length,beats=Math.ceil(n/4),names=Object.keys(BAR).filter(k=>o.sec>0.095||!FAST.includes(k)),end=o.next?n:n-4;
  const old=o.rhythm&&o.rhythm.length===beats&&o.rhythm.every(k=>names.includes(k))?o.rhythm:null;let best=null,top=-1e9;
  for(let go=0;go<160;go++){
    const cells=old&&go<100?old:Array.from({length:beats},(_,b)=>{let k=names[Math.floor(rnd()*names.length)];if(b&&(k==='late'||k==='pickup'))k='hammer';return k;});
    const notes=[];let was=o.last||P.mid,score=rnd()*2.5,ok=true;
    const put=(i,c,x,under,crush,low,R)=>{const f=k=>isMinor(c)&&k===4?3:k,m=R+f(x),pair=under?R+f(under):0;
      if(m>P.high||m<P.low||pair&&pair<P.low-4)ok=false;notes.push({i,m,pair,slide:crush?1:0,crush:low?1:0,c});};
    for(let b=0;b<beats&&ok;b++)for(const [at,...x] of BAR[cells[b]]){
      const i=b*4+at;if(i>=end)continue;const c=o.chords[i];
      if(!at||!notes.length||!same(c,notes[notes.length-1].c)){const r=mod(c.root,12);var R=[60+r-12,60+r,72+r].reduce((a,q)=>Math.abs(q+x[0]-was-(P.mid-was)*0.25)<Math.abs(a+x[0]-was-(P.mid-was)*0.25)?q:a);}
      put(i,c,x[0],x[1],x[2],x[3],R);was=notes[notes.length-1].m;
    }
    if(!ok||!notes.length)continue;
    const c=o.next||o.chords[end],t=isMinor(c)?3:4,m=near(was+Math.round((rnd()-0.5)*4),x=>[0,t].includes(mod(x-c.root,12)));if(m>P.high||m<P.low+3)continue;
    notes.push({i:end,m,pair:under(m,c),slide:mod(m-c.root,12)===t?1:0,crush:0,c});
    for(let k=0;k<notes.length;k++){
      const x=notes[k],next=notes[k+1];x.n=next?next.i-x.i:8;x.main=!next||x.i%4===0||x.n>2;
      if(!fits(x.m,x.c)){if(x.main||!next||Math.abs(next.m-x.m)>2||next.m===x.m){ok=false;break;}x.blue=true;}
      if(x.pair&&!fits(x.pair,x.c)&&(x.main||x.n>2)){ok=false;break;}
      if(next){const d=Math.abs(next.m-x.m);score-=d>9?2:d>5?0.6:0;}
    }
    if(!ok)continue;
    score-=Math.abs(notes[notes.length-1].m-P.mid)*0.07;score-=(cells.length-new Set(cells).size)*0.35;if(notes.length<4)score-=1;
    if(notes.filter(x=>x.pair).length<2)score-=1;if(cells.some(k=>['fall','slip','low','chop'].includes(k)))score+=0.5;
    if(score>top){top=score;best={notes,cells};}
  }
  if(!best)return null;
  let {notes,cells}=best;const last=notes[notes.length-1];
  if(rnd()<0.12&&end>=4){ // a rush up the white keys into the landing
    const c=o.chords[end-2],low=snap(last.m-12,c);if(low>=P.low){notes=notes.filter(x=>x.i<end-2);const p=notes[notes.length-1];if(p&&fits(p.m,p.c)){p.n=Math.min(p.n,end-2-p.i);notes.push({i:end-2,n:2,m:low,pair:0,slide:0,crush:0,main:false,gliss:last.m,c});notes.push(last);}else notes=best.notes;}
  }
  if(last.pair&&rnd()<P.roll)last.roll=true;else last.full=rnd()<0.6;
  return {rhythm:cells,notes:notes.map(({c,...x})=>({...x,...(x.blue?{c}:{}),v:Math.min(1,(x.i===end?0.9:x.i%4===0?0.86:x.pair?0.77:0.68)+(rnd()-0.5)*0.08)}))};
}
// ---- Saxophone: short sung phrases. Each beat is one of these: [16th, half steps above the chord's root, how it is played]
// s scooped into, g flicked from the note above, c cries (sags and comes back), a leaned on, q half swallowed
const HORN={4:{hold:[[0,12,'s']],sob:[[0,16,'sc']],rise:[[0,7],[2,9],[3,12,'a']],run:[[0,7,'q'],[1,9],[2,12],[3,14]],turn:[[0,16,'a'],[1,14],[2,12],[3,9,'q']],late:[[1,9,'q'],[2,12,'sa']],
    push:[[0,12],[3,14,'a']],fall:[[0,12,'g'],[2,9],[3,7,'q']],blue:[[0,7,'a'],[2,3],[3,2,'q']],lean:[[0,14,'s'],[2,12]],sigh:[[0,17,'a'],[2,16]],talk:[[0,12,'a'],[1,12,'q'],[3,14]],rest:[[2,7,'s']],pick:[[2,9,'q'],[3,12]]},
  6:{hold:[[0,12,'s']],sob:[[0,16,'sc'],[4,14]],rise:[[0,7],[2,9],[4,12,'a']],turn:[[0,16,'a'],[2,14],[4,12]],lean:[[0,14,'s'],[2,12],[4,9,'q']],late:[[2,9,'q'],[4,12,'sa']]}};
const LATE=['late','rest','pick'];
// ---- Trumpets: two players in close harmony, as on the border ballads. The same idea, with short tongued notes (t) and held ones
const BRASS={4:{hold:[[0,12]],call:[[0,7,'t'],[2,12]],tongue:[[0,12,'t'],[1,12,'t'],[2,12]],climb:[[0,7],[2,9],[3,12]],fall:[[0,16],[2,14],[3,12]],arch:[[0,12],[2,16]],top:[[0,16,'t'],[2,16]],lean:[[0,14],[2,12]],walk:[[0,12],[2,14]],
    late:[[2,12]],pick:[[2,7,'t'],[3,7,'t']],rest:[[2,7]]},
  6:{hold:[[0,12]],tongue:[[0,12,'t'],[2,12,'t'],[4,12]],climb:[[0,7],[2,9],[4,12]],fall:[[0,16],[2,14],[4,12]],arch:[[0,12],[4,16]],late:[[4,7]],pick:[[2,7,'t'],[4,7,'t']]}};
function blow(o){
  const brass=o.kind==='trumpet',P=PLAYERS[o.kind],rnd=o.rnd||Math.random,n=o.chords.length,B=o.beat,set=(brass?BRASS:HORN)[B];if(!set)return null;
  const beats=Math.ceil(n/B),end=o.next?n:Math.max(0,n-B),names=Object.keys(set).filter(k=>o.sec>0.1||!['run','turn','climb','fall','tongue'].includes(k)),old=o.rhythm&&o.rhythm.length===beats&&o.rhythm.every(k=>names.includes(k))?o.rhythm:null;
  let best=null,top=-1e9;
  for(let go=0;go<160;go++){
    const cells=old&&go<100?old:Array.from({length:beats},(_,b)=>{const l=names.filter(k=>b===0||!LATE.includes(k));if(!b&&beats>1&&rnd()<0.45)return LATE.filter(k=>names.includes(k))[Math.floor(rnd()*LATE.filter(k=>names.includes(k)).length)];return l[Math.floor(rnd()*l.length)];});
    const notes=[];let was=o.last||P.mid,ok=true,score=rnd()*2.5,R=0;
    for(let b=0;b<beats&&ok;b++)set[cells[b]].forEach(([at,x,how=''],k)=>{
      const i=b*B+at;if(i>=end)return;const c=o.chords[i],up=isMinor(c)?({4:3,16:15,9:10})[x]||x:x;
      if(!k||!notes.length||!same(c,notes[notes.length-1].c)){const r=mod(c.root,12),want=was+(P.mid-was)*0.2;R=[48+r,60+r,72+r].reduce((a,q)=>Math.abs(q+up-want)<Math.abs(a+up-want)?q:a);}
      const m=R+up;if(m<P.low||m>P.high)ok=false;notes.push({i,m,how,c});was=m;});
    if(!ok)continue;
    const c=o.next||o.chords[end],t=isMinor(c)?3:4,m=near(was+Math.round((rnd()-0.5)*6),x=>(rnd()<0.8?[0,t]:[0,t,7]).includes(mod(x-c.root,12)));if(m<P.low+2||m>P.high-1)continue;
    notes.push({i:end,m,how:(rnd()<0.7?'s':rnd()<0.5?'g':'')+(rnd()<0.35?'c':'')+(rnd()<0.3?'d':'')+(rnd()<0.4?'a':''),c});
    for(let k=0;k<notes.length;k++){
      const x=notes[k],next=notes[k+1];x.n=next?next.i-x.i:Math.round((B===6?7:8)+rnd()*(B===6?5:7));x.main=!next||fits(x.m,x.c)&&(x.i%B===0||x.n>2);
      if(!fits(x.m,x.c)){if(!next||x.n>2||Math.abs(next.m-x.m)>3||next.m===x.m||mod(x.m-x.c.root,12)!==3&&!scale(x.c,o.key).has(mod(x.m,12))){ok=false;break;}x.blue=true;}
      if(next){const d=Math.abs(next.m-x.m);score-=d>9?2.5:d>5?0.5:d===0&&!brass?0.5:0;}
    }
    if(!ok)continue;
    if(brass)for(let k=1;k<notes.length;k++)score-=Math.max(0,Math.abs(notes[k].m-notes[k-1].m)-4)*0.35; // smooth lines, few leaps
    score-=Math.abs(m-P.mid)*0.05+(cells.length-new Set(cells).size)*0.6;if(notes.length<3)score-=1.2;if(notes.length>8)score-=0.8;if(cells.some(k=>['lean','sigh','sob','blue'].includes(k)))score+=0.6;
    const w=Math.max(...notes.map(x=>x.m))-Math.min(...notes.map(x=>x.m));if(w<4)score-=1;
    if(score>top){top=score;best={notes,cells};}
  }
  if(!best)return null;const {notes,cells}=best,N=notes.length,peak=notes.reduce((a,x,k)=>x.m>=notes[a].m?k:a,0);
  // one breath: it grows towards the highest note and relaxes after it
  if(brass)return {rhythm:cells,notes:notes.map(({c,how,...x},k)=>{const s=scale(c,o.key),next=notes[k+1];
    const pair=x.main||x.n>2||fits(x.m,c)?under(x.m,c):[3,4].map(d=>x.m-d).find(m=>s.has(mod(m,12)))||0; // the second trumpet follows in thirds
    return {...x,...(x.blue?{c}:{}),pair,slide:0,short:how.includes('t')&&!!next,v:Math.max(0.4,Math.min(1,0.68+0.2*(k<=peak?(k+1)/(peak+1):1-(k-peak)/(N-peak)*0.4)+(rnd()-0.5)*0.08))};})};
  return {rhythm:cells,notes:notes.map(({c,how,...x},k)=>{const arc=0.62+0.2*(k<=peak?(k+1)/(peak+1):1-(k-peak)/(N-peak)*0.5),has=q=>how.includes(q);
    return {...x,...(x.blue?{c}:{}),pair:0,slide:has('s')?(rnd()<0.6?1:2):has('g')?-2:0,cry:has('c')&&(x.i===end?!cells.includes('sob'):true)?55+rnd()*70:0,drop:has('d'),grit:has('a')&&rnd()<0.75,
      v:Math.max(0.3,Math.min(1,arc+(has('a')?0.14:0)-(has('q')?0.24:0)+(rnd()-0.5)*0.12))};})};
}
// a second note from the chord, a third to a sixth below
function under(m,c){for(const d of [4,3,5,8,9])if(fits(m-d,c)&&m-d>=52)return m-d;return 0;}
// a held chord of four notes, moving as little as it can from the one before
function hold(c,prev){
  const t=tones(c),low=54,high=74;let best=null,top=1e9;
  for(let b=low;b<=62;b++)if(t.includes(b%12)){
    const got=[b];for(let m=b+3;m<=high&&got.length<4;m++)if(t.includes(m%12)&&m-got[got.length-1]>=3)got.push(m);
    if(got.length<4||t.some(p=>!got.some(m=>m%12===p)))continue;
    const cost=prev&&prev.length===4?got.reduce((s,m,k)=>s+Math.abs(m-prev[k]),0):Math.abs(got[3]-70)+(mod(b-c.root,12)?1:0);
    if(cost<top){top=cost;best=got;}
  }
  return best||t.map(p=>near(62,x=>mod(x,12)===p)).sort((a,b)=>a-b);
}
// the organ under the band: the root low down, and the rest of the chord above it. Notes the next chord shares stay where they are.
function drone(c,prev){
  const t=tones(c),up=t.length>3?t.slice(1):t,rest=prev?prev.slice(1):null;let best=null,top=1e9,low=0,far=1e9;
  for(let m=43;m<=54;m++)if(m%12===t[0]){const d=Math.abs(m-(prev?prev[0]:48));if(d<far){far=d;low=m;}}
  for(let a=55;a<=64;a++)for(let b=a+3;b<=a+9;b++)for(let d=b+3;d<=Math.min(72,a+16);d++){
    const got=[a,b,d];if(!up.every(p=>got.some(m=>m%12===p)))continue;
    const cost=rest?got.reduce((s,m,k)=>s+Math.abs(m-rest[k])-(rest.includes(m)?1:0),0)+Math.max(0,d-69)+Math.max(0,57-a)*0.3:Math.abs(b-62);
    if(cost<top){top=cost;best=got;}
  }
  return [low,...best];
}
// background singers: three parts, close together, high enough to sit above the band. Each singer moves as little as possible
function harmony(c,prev){
  const t=tones(c),up=t.length>3?t.slice(1):t;let best=null,top=1e9;
  for(let a=57;a<=67;a++)for(let b=a+3;b<=a+6;b++)for(let d=b+3;d<=Math.min(75,b+6);d++){
    const got=[a,b,d];if(!up.every(p=>got.some(m=>m%12===p)))continue;
    const cost=(prev?got.reduce((s,m,k)=>s+Math.abs(m-prev[k]),0):0)+Math.abs(d-70)*(prev?0.25:1);if(cost<top){top=cost;best=got;}
  }
  return best;
}
return {phrase,hold,drone,harmony,snap,fits,same,tones,scale,under,PLAYERS};
});
