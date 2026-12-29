// The song list, the chord sheet that scrolls with the band, and practising one part at a time.
// Uses the song builder in index.html. Songs come from Jonah's Sing-Along Scroller, which is only ever read, never written.
(()=>{
const SCROLLER='cs2',LIB='followband.songs',NOW='followband.songId',SIZE='followband.sheetsize';
const get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}};
let lib=get(LIB)||{songs:[],sets:[]},practice=null,cue=null,sheet=null,shownAt=null,touched=0,note='',noteTill=0,speed=1,full=0,put=0,setId='',find='',arming=null,roll=0,ramp=false,home=null;
const say=t=>{note=t;noteTill=performance.now()+4500;tick();};
let ids=Date.now();const newId=()=>++ids;
function store(){
  try{localStorage.setItem(LIB,JSON.stringify(lib));localStorage.setItem(NOW,JSON.stringify(song.id||''));return true;}catch(e){say('This phone is out of room, so that was not saved.');return false;}
}
// ---- Songs from the scroller. On this address both apps share one storage; elsewhere a backup file brings them in.
const FIELDS=['title','artist','text','capo','key','tempo','len','genre'];
function take(from,live){
  if(!from||!Array.isArray(from.songs))return null;
  let added=0,changed=0;const has=new Map(lib.songs.map(s=>[s.id,s]));
  if(live)for(const s of lib.songs)s.live=false;
  for(const x of from.songs){
    if(!x||typeof x.text!=='string'||typeof x.id!=='string'||!x.text.trim())continue;
    let s=has.get(x.id);const y={title:String(x.title||'Untitled'),artist:String(x.artist||''),text:x.text,capo:+x.capo||0,key:String(x.key||''),tempo:+x.tempo||0,len:+x.len||0,genre:String(x.genre||'')};
    if(!s){s={id:x.id,...y,on:true,parts:null,seq:null};lib.songs.push(s);has.set(s.id,s);added++;}
    else{let diff=false;for(const k of FIELDS)if(s[k]!==y[k]&&!(s.mine||[]).includes(k)){s[k]=y[k];diff=true;}if(diff){changed++;if(s.parts)build(s);}}
    s.live=!!live||s.live;
  }
  const sets=(Array.isArray(from.sets)?from.sets:[]).filter(t=>t&&Array.isArray(t.songIds)).map(t=>({id:String(t.id),name:String(t.name||'Set list'),ids:t.songIds.filter(i=>has.has(i))}));
  lib.sets=live?sets:[...lib.sets.filter(t=>!sets.some(n=>n.id===t.id)),...sets];
  return {added,changed,sets:sets.length};
}
function sync(){const was=JSON.stringify(lib);take(get(SCROLLER),true);if(JSON.stringify(lib)!==was)store();}
// ---- From a sheet to the band: every heading becomes a part, in the order they are sung
const parsed=new Map();
function read(s){const t=textOf(s),was=parsed.get(s);if(was&&was.t===t)return was.sheet;const x=ChordSheet.parse(t);parsed.set(s,{t,sheet:x});return x;}
// a song built from parts alone still gets a sheet to follow
const textOf=s=>s.text||(s.seq||[]).map(q=>{const p=s.parts.find(x=>x.id===q.id);return p?'['+(p.name||'Part').replace(/[\[\]]/g,'')+']'+(q.reps>1?' x'+q.reps:'')+'\n'+barsOf(p.chords).map(b=>b.map(c=>c.name).join('  ')).join('   ')+'\n':'[-]\n';}).join('\n');
// how many bars a chord lasts, from the song's length and tempo when the scroller knows them
function guessPer(s,x){
  const n=x.sections.reduce((k,q)=>k+q.slots.length*q.reps,0);if(!n||!s.len||!s.tempo)return 1;
  const r=Math.log2(s.len*s.tempo/60/4/n);return r<-0.5?0.5:r>0.5?2:1;
}
const STYLE_FOR=[[/outlaw/i,'Outlaw thump'],[/honky/i,'Country shuffle'],[/southern/i,'Southern rock lope'],[/country rock|americana/i,'Folk rock, easy'],[/country/i,'Country two-step'],[/soft rock/i,'70s soft rock'],[/folk/i,'Folk rock, easy'],[/heartland/i,'Heartland rock'],[/blues/i,'Rock shuffle'],[/soul|r&b/i,'Memphis soul'],[/rock/i,'Classic rock']];
const styleFor=g=>{const m=STYLE_FOR.find(x=>x[0].test(g||''));return m&&Object.keys(P).find(n=>n.startsWith(m[1]));};
function build(s){
  if(!s.text){s.parts=s.parts||[];s.seq=s.seq||[];return;}
  const x=read(s),old=s.parts||[],parts=[],seq=[];if(!s.per)s.per=guessPer(s,x);
  x.sections.forEach((q,i)=>{
    if(!q.slots.length)return;
    const src=q.base+'|'+ChordSheet.barText(q),text=ChordSheet.barText(q,s.per);let p=parts.find(p=>p.src===src);
    if(!p){
      p=old.find(o=>o.src===src);const base=q.title.replace(/\s*\d+\s*$/,'')||q.title;
      if(!p)p={id:newId(),src,name:/^part$/i.test(base)||parts.some(o=>o.name===base)?q.title:base,style:''};
      if(p.chords===undefined||p.chords===p.made)p.chords=text; // bars you corrected yourself are left alone
      p.made=text;parts.push(p);
    }
    seq.push({id:p.id,reps:q.reps,sec:i});
  });
  const sig=JSON.stringify(seq.map(q=>[parts.find(p=>p.id===q.id).src,q.reps,q.sec]));
  s.parts=[...parts,...old.filter(o=>!o.src)];if(s.sig!==sig||!s.seq){s.seq=seq;s.sig=sig;}
  s.seq=s.seq.filter(q=>s.parts.some(p=>p.id===q.id));
}
function openSong(s,to='words'){
  if(playing)toggle();stopLoop();ramp=false;setSpeed(1);if(!song.mix)home=setup();practice=cue=null;song=s;
  if(!s.parts||!s.seq)build(s);save();store();
  if(ctx)loadTakes();
  const st=s.mix||!s.genre?null:styleFor(s.genre);
  if(s.mix){apply(s.mix);for(const k of ['when','key'])if(s.mix[k]!==undefined)$(k).value=s.mix[k];}else{if(home)apply(home);if(st)$('feel').value=st;} // a song with nothing saved doesn't inherit the last song's setup
  const bpm=s.bpm||s.tempo||read(s).bpm;if(bpm)setTempo(bpm);
  sheet=null;track.k=-1;if(to)show(to);
}
// ---- The band's setup, kept with the song
const setup=()=>({...snap(),when:$('when').value,key:$('key').value});
function saveBand(){
  if(playing&&base&&songActive()){myChanges();song.mix={...base,...run.mine,when:$('when').value,key:$('key').value};}else song.mix=setup();
  song.bpm=Math.round(fullTempo()*10)/10;save();if(store())say('Saved: '+styleParts(song.mix.feel)[0]+', '+Math.round(song.bpm)+' BPM, instruments and volumes.');
}
const isSaved=()=>{if(!song.mix)return false;const n=playing&&base?{...base,...run.mine,when:$('when').value,key:$('key').value}:setup();return Object.keys(n).every(k=>String(n[k])===String(song.mix[k]))&&Math.abs(fullTempo()-(song.bpm||0))<2;};
// ---- Practice speed. The full tempo is remembered, and changing the BPM by hand while slowed changes both.
const fullTempo=()=>full&&Math.abs(bpmNow()-put)<0.6?full:bpmNow()/speed;
function setSpeed(x){full=fullTempo();speed=x;if(put||x!==1){setTempo(full*x);put=bpmNow();}if(x===1&&!ramp){full=put=0;}}
function pickSpeed(v){
  ramp=v==='up';if(song.parts.some(p=>takes[p.id]))say('Recorded loops keep their own tempo.');
  setSpeed(ramp?0.7:+v);if(ramp)say(practice===null?'Tap Practice on a part. It gets faster every time round.':'Starts slow and gets faster every time round.');
}
// ---- Drawing the sheet. Chords sit over their words, and long lines wrap without parting the two.
function drawWords(){
  sheet=read(song);const box=$('wIn');sheet.els=[];shownAt=null;
  box.style.fontSize=(get(SIZE)||18)+'px';
  sheet.items.forEach((it,n)=>{
    let e;
    if(it.t==='gap')e=el('div',{className:'gap'});
    else if(it.t==='tab')e=el('div',{className:'tab',textContent:it.text});
    else if(it.t==='sec'){const q=song.seq.findIndex(s=>s.sec===it.sec);e=el('div',{className:'sec'},el('span',{textContent:it.text}));
      if(sheet.sections[it.sec].slots.length&&(q>=0||!song.text))e.append(el('button',{textContent:'Practice',onclick:()=>pickPractice(it.sec)}));}
    else{e=el('div',{className:'ln',onclick:ev=>startAt(n,ev.target.closest('.c'))});it.els=[];
      const cut=it.chords.length?it.words.padEnd(it.chords[it.chords.length-1].at+1):it.words;
      // one box per word, cut again wherever a chord starts inside it
      const words=[...cut.matchAll(/\s*\S+\s*|\s+/g)].map(m=>[m.index,m.index+m[0].length]);if(!it.chords.length)e.textContent=cut;
      else if(!it.words.trim())e.append(...it.chords.map(c=>{const b=el('b',{textContent:c.text+'  '});it.els.push(b);return el('span',{className:'c'},b);}));
      else{let k=0;for(const [a,z] of words){const w=el('span',{className:'w'}),at=[a];while(k<it.chords.length&&it.chords[k].at<z){if(it.chords[k].at>a)at.push(it.chords[k].at);k++;}
        at.forEach((x,i)=>{const c=it.chords.findIndex(c=>c.at===x),b=el('b',{textContent:c<0?'':it.chords[c].text});if(c>=0)it.els[c]=b;w.append(el('span',{className:'c'},b,cut.slice(x,at[i+1]||z)||' '));});e.append(w);}}
    }
    sheet.els.push(e);
  });
  const next=nextSong();box.replaceChildren(...sheet.els,...(next?[el('div',{className:'sec'},el('span',{textContent:'Next: '+next.title}),el('button',{textContent:'Open',onclick:()=>openSong(next)}))]:[]));
  if(!sheet.items.length||(sheet.items.length===1&&sheet.items[0].t==='gap'))box.append(el('p',{textContent:'No words or chords yet. Tap Edit to add some.'}));
  $('wBox').scrollTop=0;makeTrail();showPractice();tools();
}
function nextSong(){const l=listed(),i=l.indexOf(song);return i>=0?l[i+1]:null;}
const slotEl=s=>{const it=sheet.items[s.line];return s.i>=0&&it.els?it.els[s.i]:null;};
function light1(s){
  if(shownAt===s)return;
  if(shownAt){sheet.els[shownAt.line].classList.remove('on');const b=slotEl(shownAt);if(b)b.classList.remove('on');}
  const line=!s||!shownAt||s.line!==shownAt.line;shownAt=s;if(!s)return;
  const e=sheet.els[s.line],b=slotEl(s);e.classList.add('on');if(b)b.classList.add('on');
  if(line&&page==='words'&&performance.now()-touched>3000){const w=$('wBox');w.scrollTo({top:Math.max(0,e.offsetTop-w.clientHeight*0.28),behavior:'smooth'});}
}
// ---- The band plays the sheet: which written chord is sounding
const secOf=at=>{const q=song.seq[at];if(!q)return null;if(!song.text)return sheet.sections[at];return sheet.sections[q.sec!==undefined?q.sec:(song.seq.find(x=>x.id===q.id&&x.sec!==undefined)||{}).sec]||null;};
function where(plan){ // for each chord of the part as the band plays it, the slot on the sheet
  if(plan.map&&plan.sheet===sheet)return plan.map;const sec=secOf(plan.at);
  plan.sheet=sheet;return plan.map=ChordSheet.match(plan.one.flat().map(c=>c.name),sec?sec.slots:[]).map(i=>i<0?null:sec.slots[i]);
}
function mark(plan,bar,at){
  if(!sheet||sheet!==read(song))return;const b=bar%plan.size,i=plan.one.slice(0,b).reduce((n,x)=>n+x.length,0)+at,s=where(plan)[i];if(s)light1(s);
}
// ---- The band follows you: the sheet moves on when you strum the next written chord
const track={k:-1,trail:[],ear:[],was:''};
const idOf=n=>{const c=parseChord(n);return c?c.root%12+(/^m(?!aj)/.test(c.type)?'m':''):'?';};
function makeTrail(){
  if(practice!==null&&!song.seq[practice])practice=null;
  const t=[];track.k=-1;track.ear=[];
  song.seq.forEach((q,at)=>{const sec=secOf(at);if(!sec||(practice!==null&&practice!==at))return;
    for(let r=0;r<q.reps;r++)for(const s of sec.slots){const id=idOf(s.name),l=t[t.length-1];if(l&&l.id===id)l.slots.push(s);else t.push({id,slots:[s]});}});
  track.trail=t;
}
function strummed(id){
  const t=track.trail,n=t.length;if(!n)return;track.ear=[...track.ear.slice(-2),id];
  const at=k=>practice!==null?t[(k+n)%n]:t[k],prev=track.ear[track.ear.length-2],go=k=>{track.k=practice!==null?(k+n)%n:k;light1(t[track.k].slots[0]);};
  if(at(track.k+1)&&at(track.k+1).id===id)return go(track.k+1);
  if(at(track.k)&&at(track.k).id===id)return;
  // not the next chord: move only when the last two chords you played sit together nearby on the sheet
  if(prev&&prev!==id)for(const d of [2,3,4,5,6,7,8,-1,-2,-3,-4,-5,-6]){const a=at(track.k+d),b=at(track.k+d-1);if(a&&b&&(practice!==null||track.k+d>0)&&a.id===id&&b.id===prev)return go(track.k+d);}
}
// ---- Tapping a line: the song goes there, or starts there
function startAt(line,node){
  const it=sheet.items[line],i=node?it.els.indexOf(node.firstChild):-1;
  let sec=it.sec;if(sec<0||!sheet.sections[sec].slots.length)return;
  const slots=sheet.sections[sec].slots;let s=slots.find(x=>x.line===line&&(x.i===i||(i<0&&true)));if(!s)s=[...slots].reverse().find(x=>x.line<line)||slots[0];
  go(sec,s);
}
const seqOf=sec=>song.text?song.seq.findIndex(q=>q.sec===sec):sec;
function go(sec,s,keep){
  const q=seqOf(sec);if(q<0)return;touched=0;if(!keep&&practice!==null&&practice!==q){practice=null;makeTrail();showPractice();}
  const k=track.trail.findIndex(x=>x.slots.includes(s));if(!song.on&&k>=0){track.k=k;track.ear=[];}
  cue={q,s};light1(null);light1(s);
  if(songActive()&&playing){const x=place();if(x)run.cue=x;cue=null;say('Going there on the next bar.');}else if(song.on&&!keep)say('Press START and the band comes in here.');
}
function place(){ // the bar of the plan where the chosen chord is
  const q=cue?cue.q:practice;if(q===null)return null;const sec=run.plan.findIndex(p=>p.at===q);if(sec<0)return null;const p=run.plan[sec];let bar=0;
  if(cue&&!p.take&&sheet){const i=where(p).indexOf(cue.s);let n=0;while(i>=0&&bar<p.size-1&&n+p.one[bar].length<=i)n+=p.one[bar++].length;}
  return {sec,bar,rep:practice===q};
}
function pickPractice(sec){
  const q=seqOf(sec);if(q<0)return;const off=practice===q;practice=off?null:q;makeTrail();showPractice();
  if(off){if(songActive()&&playing)run.rep=false;cue=null;say('Back to the whole song.');return;}
  go(sec,sheet.sections[sec].slots[0],true);if(!playing)say(song.on?'Press START. This part repeats until you tap Practice again.':'Play this part as often as you like. The sheet starts over with you.');
}
function showPractice(){
  let on=null;sheet.items.forEach((it,n)=>{if(it.sec!==undefined&&it.sec>=0)on=it.sec;const e=sheet.els[n],mine=practice===null||(on!==null&&seqOf(on)===practice);e.classList.toggle('out',!mine&&it.t!=='sec');
    if(it.t==='sec'){const b=e.querySelector('button');if(b){b.classList.toggle('sel',practice!==null&&mine);b.textContent=practice!==null&&mine?'Practicing':'Practice';}}});
}
// ---- The rows above and below the sheet
const hasChords=()=>track.trail.length>0;
function tools(){
  $('wTitle').textContent=song.title||'My song';const c=hasChords();
  $('wMode').textContent=c?(song.on?'Band plays the sheet':'Band follows me'):roll?'Stop scroll':'Scroll';
  const opts=c?[['1','100%'],['0.9','90%'],['0.8','80%'],['0.7','70%'],['0.6','60%'],['up','Build up']]:[1,2,3,4,5].map(n=>['s'+n,'Speed '+n]),s=$('wSpeed');
  if(s.options.length!==opts.length)s.replaceChildren(...opts.map(([v,t])=>new Option(t,v)));
  s.value=c?(ramp?'up':String(speed)):'s'+(song.scroll||2);
}
function tick(){
  if(page!=='words')return;
  const live=songActive()&&playing,left=ctx?loop.target-ctx.currentTime:0,c=hasChords();let a='',b='';
  if(performance.now()<noteTill)a=note;
  else if(live&&left>0)a='Starts in '+left.toFixed(1);
  else if(live&&run.plan[run.sec])a='Next: '+($('nextChord').dataset.n||'');
  else if(playing&&!song.on)a={armed:'Get ready to record',rec:'Recording your loop',closing:'Finishing your loop'}[loop.state]||(track.k<0?'Listening for '+(track.trail[0]?track.trail[0].slots[0].name:'you'):'Next: '+((track.trail[(track.k+1)%track.trail.length]||{slots:[{name:''}]}).slots[0].name));
  else a=!ctx||!stream?'Press START to turn the pedal on':c&&song.on?'Press START and the band plays this':'Press START, then play. The sheet follows your chords';
  if(live&&run.plan[run.sec])b=run.plan[run.sec].name+' '+(run.bar%run.plan[run.sec].size+1)+'/'+run.plan[run.sec].size;
  put1('wSay',a);put1('wBar',b||Math.round(bpmNow())+' BPM');put1('wSave',isSaved()?'Saved':'Save band');
}
const put1=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
setInterval(tick,100);
setInterval(()=>{ // what you are strumming, while the band follows you
  if(song.on||page!=='words'||!sheet||lesson||ed||root===null||loop.state==='play')return;
  const id=(root%12-capo()+24)%12+(/^m(?!aj)/.test(type)?'m':'');if(id===track.was||ctx.currentTime-seen>1)return;track.was=id;strummed(id);
},60);
let rollAt=0,rest=0;
function rolling(t){if(!roll)return;const dt=Math.min(100,t-rollAt);rollAt=t;if(performance.now()-touched>1500&&page==='words'){rest+=(song.scroll||2)*7*dt/1000;const n=Math.floor(rest);if(n){$('wBox').scrollTop+=n;rest-=n;}}requestAnimationFrame(rolling);}
$('wMode').onclick=()=>{
  if(!hasChords()){roll=!roll;rollAt=performance.now();if(roll)requestAnimationFrame(rolling);tools();return;}
  $('songOn').checked=!song.on;$('songOn').onchange({target:$('songOn')});track.k=-1;track.was='';tools();
  say(song.on?'The band plays the written chords and the sheet moves along.':'You lead. The band hears your chords and the sheet moves with you.');
};
$('wSpeed').onchange=e=>{const v=e.target.value;if(v[0]==='s'){song.scroll=+v[1];store();}else pickSpeed(v);};
const size=d=>{const n=Math.max(13,Math.min(34,(get(SIZE)||18)+d));try{localStorage.setItem(SIZE,n);}catch(e){}$('wIn').style.fontSize=n+'px';};
$('wLess').onclick=()=>size(-1);$('wMore').onclick=()=>size(1);
$('wSave').onclick=saveBand;$('wBack').onclick=()=>show('set');$('wEdit').onclick=()=>show('song');
for(const t of ['touchstart','wheel'])$('wBox').addEventListener(t,()=>touched=performance.now(),{passive:true});$('wBox').addEventListener('touchmove',()=>touched=performance.now(),{passive:true});
$('loop').addEventListener('click',()=>{if(page==='words'&&songActive())say('To record a loop, first tap "Band plays the sheet" so it follows you.');});
let lock=null;async function awake(){try{if(!lock&&navigator.wakeLock&&!document.hidden){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null);}}catch(e){}}
addEventListener('click',()=>{if(page==='words'||playing)awake();});document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(page==='words')awake();if(page==='set'){sync();drawSet();}}});
// ---- The list
const inSet=()=>{const t=lib.sets.find(t=>t.id===setId);return t?t.ids.map(i=>lib.songs.find(s=>s.id===i)).filter(Boolean):null;};
const listed=()=>inSet()||[...lib.songs].sort((a,b)=>a.title.localeCompare(b.title));
function drawSet(){
  const pick=el('select',{onchange:e=>{setId=e.target.value;try{localStorage.setItem('followband.setId',JSON.stringify(setId));}catch(x){}drawSet();}},new Option('All songs ('+lib.songs.length+')',''),...lib.sets.map(t=>new Option(t.name+' ('+t.ids.length+')',t.id)));
  if(!lib.sets.some(t=>t.id===setId))setId='';pick.value=setId;pick.setAttribute('aria-label','Set list');
  const rows=el('div',{}),fill=()=>{const q=find.toLowerCase();rows.replaceChildren(...listed().filter(s=>(s.title+' '+(s.artist||'')).toLowerCase().includes(q)).map(row));};
  const row=s=>el('button',{className:'item'+(s===song?' sel':''),onclick:()=>openSong(s)},el('span',{},s.title,el('em',{textContent:s.artist||''})),el('small',{textContent:s.mix?styleParts(s.mix.feel)[0]:s.tempo?s.tempo+' BPM':''}));
  const seek=el('input',{placeholder:'Find a song',value:find,oninput:e=>{find=e.target.value;fill();}});seek.setAttribute('aria-label','Find a song');
  const file=el('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:async e=>{const f=e.target.files[0];if(f)load(await f.text());}});
  const msg=el('p',{id:'setMsg',textContent:lib.songs.some(s=>s.live)?'Your scroller songs and set lists show up here by themselves. Nothing you do here changes the scroller.':'To bring in your scroller songs: in the scroller, open Settings and save a backup, then load that file here.'});msg.setAttribute('role','status');
  $('pgSet').replaceChildren(el('div',{className:'two'},el('button',{textContent:'Add a song',onclick:()=>paste(null)}),el('button',{textContent:'Load backup',onclick:()=>file.click()}),el('button',{textContent:'Back up',onclick:backup})),file,...(lib.sets.length?[pick]:[]),...(lib.songs.length>12?[seek]:[]),rows,msg);fill();
}
function load(text){
  let d=null;try{d=JSON.parse(text);}catch(e){}
  let n=null;
  if(d&&d.app==='followband'&&Array.isArray(d.songs)){n={added:0,changed:0,sets:0};for(const s of d.songs){if(!s||!s.id||!(typeof s.text==='string'||Array.isArray(s.parts)))continue;const i=lib.songs.findIndex(x=>x.id===s.id);
      if(i<0){lib.songs.push(s);n.added++;}else if(s.mix&&!lib.songs[i].mix){lib.songs[i].mix=s.mix;lib.songs[i].bpm=s.bpm;n.changed++;}}
    for(const t of d.sets||[])if(t&&Array.isArray(t.ids)&&!lib.sets.some(x=>x.id===t.id)){lib.sets.push(t);n.sets++;}}
  else if(d)n=take(d,false);
  const ok=n&&store();sync();drawSet();$('setMsg').textContent=!n?'That file is not a song backup.':!ok?'This phone is out of room, so the songs may not stay.':'Loaded. '+n.added+' new songs, '+n.changed+' updated, '+n.sets+' set lists.';
}
function backup(){
  const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({app:'followband',version:1,songs:lib.songs,sets:lib.sets})],{type:'application/json'})),download:'follow-band-songs.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
  $('setMsg').textContent='Saved your songs and their band setups to a file. Recorded loops are not in it.';
}
// ---- Adding a song or changing its words
function paste(s){
  const title=el('input',{placeholder:'Song title',value:s?s.title:''}),text=el('textarea',{placeholder:'Paste the chords and words here',value:s?s.text||'':'',spellcheck:false}),bad=el('p',{});title.setAttribute('aria-label','Song title');text.setAttribute('aria-label','Chords and words');text.setAttribute('autocapitalize','off');text.setAttribute('autocorrect','off');
  const done=()=>{
    if(!s&&!text.value.trim()){bad.textContent='Paste a chord sheet first, or build the song from parts.';return;}
    const name=title.value.trim()||'Untitled';if(!s){const x=ChordSheet.parse(text.value);s={id:'fb'+newId(),title:name,text:text.value,capo:x.capo,tempo:x.bpm,on:true,parts:null,seq:null};lib.songs.push(s);}
    else{const mine=new Set(s.mine||[]);if(s.title!==name)mine.add('title');if((s.text||'')!==text.value)mine.add('text');s.mine=[...mine];s.title=name;s.text=text.value;build(s);}
    openSong(s);};
  $('pgPaste').replaceChildren(el('div',{className:'two'},el('button',{textContent:'Cancel',onclick:()=>show(s?'song':'set')}),el('button',{textContent:'Show the sheet',className:'sel',onclick:done})),title,el('p',{textContent:s&&s.live?'Changes here stay in Follow Band. The scroller keeps its own copy.':'Chords above the words, with headings like [Verse] and [Chorus].'}),bad,text,
    ...(s?[]:[el('button',{textContent:'Build it from parts instead',onclick:()=>{const n={id:'fb'+newId(),title:title.value.trim()||'New song',text:'',on:true,parts:[{id:newId(),name:'Verse',chords:'',style:''}],seq:[]};n.seq=[{id:n.parts[0].id,reps:1}];lib.songs.push(n);openSong(n,'song');}})]));
  show('paste');
}
// what the Song page adds above the parts
function fields(){
  $('sBack').textContent=song.title?'\u2039 '+song.title:'\u2039 Sheet';
  const pick=(label,opts,value,fn)=>{const s=el('select',{onchange:e=>{fn(+e.target.value);store();drawSong();fields();}},...opts.map(([v,t])=>new Option(t,v)));s.value=value;return el('label',{className:'item'},label,s);};
  const own=k=>{song.mine=[...new Set([...(song.mine||[]),k])];};
  const cap=[[-2,'Tuned down a whole step'],[-1,'Tuned down a half step'],[0,'None'],...Array.from({length:12},(_,i)=>[i+1,'Capo '+(i+1)])];
  const del=el('button',{textContent:'Delete this song',onclick:async()=>{if(arming!==song){arming=song;del.textContent='Tap again to delete';return;}
    const gone=song;arming=null;if(playing)toggle();lib.songs=lib.songs.filter(s=>s!==gone);for(const p of gone.parts||[]){delete takes[p.id];try{await db('readwrite',s=>s.delete('take_'+p.id));}catch(e){}}
    const n=listed()[0];if(n)openSong(n,'set');else{song={on:false,parts:[],seq:[]};localStorage.removeItem('followband.song');store();show('set');}}});
  $('sFields').replaceChildren(pick('Capo or tuning',cap,song.capo||0,v=>{song.capo=v;own('capo');save();}),
    ...(song.text?[pick('Each chord lasts',[[0.5,'Half a bar'],[1,'1 bar'],[2,'2 bars']],song.per||1,v=>{if(playing)toggle();song.per=v;build(song);sheet=null;save();})]:[]),
    ...(song.id&&!song.live?[del]:song.live?[el('p',{textContent:'This song comes from your scroller, so delete it there.'})]:[]));
}
$('sBack').onclick=()=>show('words');$('sText').onclick=()=>{if(!song.id)Songs.keep();paste(song);};
window.Songs={say,mark,
  hold:()=>speed!==1||!!ramp,
  // called whenever the song builder saves: a song made there joins the list
  keep(){if(!song.id){song.id='fb'+newId();song.title='My song';}if(!lib.songs.includes(song))lib.songs.push(song);store();},
  // the Song button goes to the open song, and from there to the list
  tab(){show(['words','song','paste','set'].includes(page)||!lib.songs.includes(song)?'set':'words');},
  shown(to){arming=null;if(to!=='words')roll=0;if(to==='set'){sync();drawSet();}else if(to==='song')fields();else if(to==='words'){if(!sheet||sheet!==read(song)||!sheet.els)drawWords();else{makeTrail();showPractice();tools();}awake();}},
  starting(){if(!sheet&&lib.songs.includes(song))drawWords();if(ramp)setSpeed(0.7);const x=place();if(x)Object.assign(run,x);cue=null;touched=0;light1(null);},
  // the part has come round again
  again(){if(ramp&&run.rep&&speed<1){setSpeed(Math.min(1,Math.round((speed+0.05)*100)/100));later(next,()=>say(speed<1?'Faster: '+Math.round(speed*100)+'%':'Full speed'));}},
  stopped(){track.was='';if(!song.on)track.k=-1;tools();}};
const mineBefore=!!localStorage.getItem('followband.song'),nowId=get(NOW);sync();setId=get('followband.setId')||'';
const open0=lib.songs.find(s=>s.id===nowId);if(open0)openSong(open0,null);else if(mineBefore)Songs.keep();
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
})();
