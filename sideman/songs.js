// The song list, the chord sheet that scrolls with the band, and practising one part at a time.
// Uses the song builder in index.html. Songs come from Jonah's Sing-Along Scroller, which is only ever read, never written.
(()=>{
const SCROLLER='cs2',LIB='sideman.songs',NOW='sideman.songId',SIZE='sideman.sheetsize';
const get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}};
let ready=null,lib=get(LIB)||{songs:[],sets:[]},practice=null,cue=null,sheet=null,shownAt=null,touched=-9999,note='',noteTill=0,speed=1,full=0,put=0,setId='',find='',roll=0,ramp=false,home=null;
let SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const say=t=>{note=t;noteTill=performance.now()+4500;tick();};
let ids=Date.now();const newId=()=>++ids;
function store(){
  try{localStorage.setItem(LIB,JSON.stringify(lib));localStorage.setItem(NOW,JSON.stringify(song.id||''));return true;}catch(e){say('This phone is out of room, so that was not saved.');return false;}
}
// ---- Songs from the scroller. On this address both apps share one storage; elsewhere a backup file brings them in.
const FIELDS=['title','artist','text','capo','key','tempo','len','genre','note','energy','mood'];
// a song deleted here stays away though the scroller still has it; loading a backup file brings it back
function take(from,live){
  if(!from||!Array.isArray(from.songs))return null;
  if(!live&&lib.lost)lib.lost=lib.lost.filter(i=>!from.songs.some(x=>x&&x.id===i));
  let added=0,changed=0;const has=new Map(lib.songs.map(s=>[s.id,s]));
  if(live)for(const s of lib.songs)s.live=false;
  for(const x of from.songs){
    if(!x||typeof x.text!=='string'||typeof x.id!=='string'||!x.text.trim()||(lib.lost||[]).includes(x.id))continue;
    let s=has.get(x.id);const y={title:String(x.title||'Untitled'),artist:String(x.artist||''),text:x.text,capo:+x.capo||0,key:String(x.key||''),tempo:+x.tempo||0,len:+x.len||0,genre:String(x.genre||''),note:String(x.note||''),energy:+x.energy||0,mood:String(x.mood||'')};
    if(!s){s={id:x.id,...y,on:true,parts:null,seq:null};lib.songs.push(s);has.set(s.id,s);added++;}
    else{let diff=false;const words=s.text;for(const k of FIELDS)if(s[k]!==y[k]&&!(s.mine||[]).includes(k)){if(s[k]||y[k])diff=true;s[k]=y[k];}if(diff)changed++;if(s.text!==words&&s.parts)build(s);}
    s.live=!!live||s.live;
  }
  const sets=(Array.isArray(from.sets)?from.sets:[]).filter(t=>t&&Array.isArray(t.songIds)).map(t=>({id:String(t.id),name:String(t.name||'Set list'),ids:t.songIds.filter(i=>has.has(i)),live:!!live}));
  // a set list changed, made or deleted here stays that way; the rest follow the scroller
  const old=new Map(lib.sets.map(t=>[t.id,t])),gone=lib.gone||[],theirs=new Set(sets.map(t=>t.id)),pickOne=n=>{const t=old.get(n.id);return t&&t.mine?t:n;};
  if(live)lib.sets=[...sets.filter(t=>!gone.includes(t.id)).map(pickOne),...lib.sets.filter(t=>!theirs.has(t.id)&&(t.mine||!t.live))];
  else{lib.gone=gone.filter(i=>!theirs.has(i));lib.sets=[...lib.sets.map(t=>{const n=sets.find(n=>n.id===t.id);return n?pickOne(n):t;}),...sets.filter(n=>!old.has(n.id))];}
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
const STYLE_FOR=[[/outlaw/i,'Outlaw thump'],[/honky/i,'Honky-tonk shuffle, slow'],[/swing/i,'Western swing'],[/neo-?traditional/i,'90s country'],[/southern/i,'Southern rock lope'],[/americana/i,'Swampy Americana'],[/country rock/i,'Folk rock, easy'],[/country/i,'Country two-step'],[/soft rock/i,'70s soft rock'],[/folk/i,'Folk rock, easy'],[/heartland/i,'Heartland rock'],[/blues/i,'Rock shuffle'],[/soul|r&b/i,'Memphis soul'],[/pop/i,'Steady 70s pop'],[/rock/i,'Classic rock']];
const styleFor=g=>{const m=STYLE_FOR.find(x=>x[0].test(g||''));return m&&Object.keys(P).find(n=>n.startsWith(m[1]));};
// Well-known songs that sit best on a certain style, by a number made from the title (so no list of titles is kept here).
const KNOWN={
"Acoustic with congas":'1730a913 408443d8 cdec929',
"Yacht groove":'99a2f813 d6f44513 e3317606',
"Slow rock ballad":'2ec468d3 2fdf0468 5412130b 781ff33a bfb1b31b d52332d2 d622f3a8 e07a2585',
"Swampy Americana":'52e392ca 63473f1 7e6d812f b4e313a6 f388e963 f7d47a4c',
"Steady 70s pop":'5eebb817 26b138e4 acebd46c c57f021d c5f1673d',
"Motown":'84f694e4 c961bd51 f33fe941',
"Folk rock, easy":'2aa311a0 3fa74b37 51f3965c 556ab1d1 6728fa72 744f618 9019c18a c427dbab e59294ea f007825e f0ed95c5 f41c71a8',
"Country waltz":'10788030 38268f29',
"Latin rock, laid back":'3d25a12c 8b9f53d f4a5d39a',
"West Coast drive":'894ec47f bb30ed9e e1d157cf',
"70s soft rock":'2bc9d583 7ed3c691 87377fd4 b17bb257 ba9850ab c093bd0a cb6c33eb d8dfe750',
"Smooth soul ballad":'7200327c bd25be34 c1f30b68 f3a56e22',
"Southern rock drive":'2bc6dcc3 2f68fc78 a966494e b126ec56',
"Blues groove":'98d04081 a3fa4064 edf633bb',
"Memphis soul":'5ed1c89a 6db71d08 810666b9 d4218ebd',
"90s country":'296d7c40 2e6d0049 4b39a510 a5849269 a76e1980 c63a382f e0c901e4 e0ebe7c0 e95e6b87',
"Bossa nova":'34903361',
"Slow rock waltz":'b559afdc',
"Laid-back blues rock":'eebf21a3 fa7f983',
"Western swing":'60cc8fe0 d903a546',
"Honky-tonk shuffle, slow":'89a8dcb1 b2599f06',
"Country shuffle":'fdd5b3bb',
"Outlaw thump":'268f3249 6e4ab49c 774a915a d6ed1c0a',
"Country two-step":'29b023e9',
"Disco rock":'d4b01cb8',
"Southern rock lope":'53f6e865 95287d79',
"Country funk":'8bef010a',
"West Coast ballad":'2ed5b32e',
"Slow reggae":'f03cdd5',
"Jazz swing":'d14fcba 246409f1',
"Chugging rock groove":'1b7e07b1 1d6655e2',
"Spacey funk":'74daf166',
"Bouncy bluegrass":'45905db1'};
// Songs whose starting style changed later. One you had already set up in any way keeps the style it had ('' is the one for its genre).
const BEFORE={'8bef010a':'Outlaw thump','2ed5b32e':'Folk rock, easy','45905db1':'Folk rock, easy','74daf166':'Yacht groove',f03cdd5:'',d14fcba:'','246409f1':'','1b7e07b1':'','1d6655e2':''};
function startStyle(s){
  const was=BEFORE[titleNo(s.title)],old=was!==undefined,byGenre1=s.genre?styleFor(s.genre):null;
  if(old&&s.keeps===undefined)s.keeps=!!s.bpm||s.band!==undefined||(s.parts||[]).some(p=>p.mix||p.bpm||p.loop||p.style)||(s.seq||[]).some(q=>q.enter!==undefined);
  return old&&s.keeps?(was?Object.keys(P).find(n=>n.startsWith(was)):byGenre1):knownStyle(s)||byGenre1;
}
const titleNo=t=>{let x=2166136261;for(const c of String(t||'').toLowerCase().replace(/[^a-z0-9]/g,''))x=Math.imul(x^c.charCodeAt(0),16777619)>>>0;return x.toString(16);};
const knownStyle=s=>{const n=titleNo(s.title),k=Object.keys(KNOWN).find(k=>KNOWN[k].split(' ').includes(n));return k&&Object.keys(P).find(x=>x.startsWith(k));};
const srcOf=q=>q.base+'|'+ChordSheet.barText(q);
// a song set up before N.C. counted as a bar
const misses=s=>!!s.text&&read(s).sections.some(q=>srcOf(q).includes('N.C.')&&!s.parts.some(p=>p.src===srcOf(q)));
function build(s,same0){ // same0: the words are the same, so the order and repeats you set stay
  if(!s.text){s.parts=s.parts||[];s.seq=s.seq||[];return;}
  const x=read(s),old=s.parts||[],parts=[],seq=[];if(!s.per)s.per=guessPer(s,x);
  const now=new Set(x.sections.map(srcOf)),grew={}; // grew: sections saved before N.C. counted as a bar
  x.sections.forEach((q,i)=>{
    if(!q.slots.length)return;
    const src=srcOf(q),text=ChordSheet.barText(q,s.per);let p=parts.find(p=>p.src===src);
    if(!p){
      p=old.find(o=>o.src===src);const base=q.title.replace(/\s*\d+\s*$/,'')||q.title;
      if(!p&&src.includes('N.C.')){
        const was=q.base+'|'+ChordSheet.barText(ChordSheet.without(q)),o=old.find(o=>o.src===was);
        if(o){grew[src]=barsOf(text).map(b=>b.some(c=>c.root!==null));
          if(now.has(was))p={id:newId(),src,name:q.title,style:'',...(o.mix?{mix:{...o.mix},own:true}:{}),...(o.bpm?{bpm:o.bpm}:{})}; // the same part without the rest is still in the song
          else{p=o;p.src=src;}}
      }
      if(!p)p={id:newId(),src,name:/^part$/i.test(base)||parts.some(o=>o.name===base)?q.title:base,style:''};
      if(p.chords===undefined||p.chords===p.made&&!(grew[src]&&p.loop))p.chords=text; // bars you corrected yourself are left alone
      p.made=text;parts.push(p);
    }
    seq.push({id:p.id,reps:q.reps,sec:i});
  });
  const sig=JSON.stringify(seq.map(q=>[parts.find(p=>p.id===q.id).src,q.reps,q.sec]));
  // the band still comes in on the same chord when the section has gained bars
  const later1=q=>{const y=x.sections[q.sec],g=y&&grew[srcOf(y)],p=parts.find(p=>p.id===q.id);if(!g||!(q.enter>1)||p.chords!==p.made)return;
    const at=g.map((b,k)=>b?k:-1).filter(k=>k>=0),n=at.length;if(n)q.enter=Math.floor((q.enter-1)/n)*g.length+at[(q.enter-1)%n]+1;};
  s.parts=[...parts,...old.filter(o=>!o.src)];
  if(same0){for(const q of s.seq){const n=seq.find(y=>y.sec===q.sec);if(n&&q.sec!==undefined)q.id=n.id;later1(q);}s.sig=sig;}
  else if(s.sig!==sig||!s.seq){ // the words changed: each section keeps the bar its band comes in on
    const was=s.seq||[],same=was.length===seq.length,nth=(l,i)=>l.slice(0,i).filter(x=>x.id===l[i].id).length;
    seq.forEach((q,i)=>{const o=same?was[i]:was.filter(x=>x.id===q.id)[nth(seq,i)];if(o&&o.enter!==undefined)q.enter=o.enter;later1(q);});s.seq=seq;s.sig=sig;}
  s.seq=s.seq.filter(q=>s.parts.some(p=>p.id===q.id));if(!s.seq.length)s.on=false;else if(!old.length)s.on=true;
}
// Recording a loop used to lock the band settings of that moment into the part, over anything changed later. Those become the song's.
function unlockSounds(s){
  for(const p of s.parts||[]){
    if(p.mix&&!p.own){const m=p.mix;if(!+m.vDrums&&!+m.vBass){delete m.vDrums;delete m.vBass;}
      if(p.style&&p.style===m.feel)p.own=true;else{if(!s.mix)s.mix={...setup(),...m};delete p.mix;}}
    if(p.style){p.mix={...p.mix,feel:p.style};p.own=true;p.style='';}
  }
}
const fresh=setup0();
function setup0(){return {...snap(),when:$('when').value,key:$('key').value};}
function openSong(s,to='words'){
  if(playing)toggle();const again=s===song&&!!s.parts;stopLoop();ramp=false;setSpeed(1);if(!song.mix&&!again){undress(song.id);home=setup();}practice=cue=null;song=s;
  const st=s.mix?null:startStyle(s);if(!s.parts||!s.seq||misses(s))build(s,!!s.seq);save();store();
  if(ctx)ready=loadTakes();
  if(!again){$('vInt').value='0.5';$('feelTime').value='';for(const k of LAYERS){$(k).checked=false;$(volOf(k)).value='0.75';}}unlockSounds(s);
  if(again){} // the song that is already open keeps what the knobs say
  else if(s.mix){apply(s.mix);for(const k of ['when','key'])if(s.mix[k]!==undefined)$(k).value=s.mix[k];}else{apply(home||fresh);if(st){$('feel').value=st;dress(s.id,'',st);}} // a song with nothing saved doesn't inherit the last song's setup
  const bpm=s.bpm||s.tempo||read(s).bpm;if(bpm)setTempo(bpm);else if(st&&!again)setTempo(P[st].bpm); // a starting point until you tap the tempo in
  sheet=null;track.k=-1;training=false;unlock();if(to)show(to);
}
// ---- The band's setup, kept with the song
const setup=()=>({...snap(),when:$('when').value,key:$('key').value});
function saveBand(){
  if(playing&&base&&songActive()){myChanges();song.mix={...base,...run.mine,when:$('when').value,key:$('key').value};}else song.mix=setup();
  if(!ownTempos())song.bpm=Math.round(fullTempo()*10)/10;save();if(store())say('Saved: '+styleParts(song.mix.feel)[0]+', '+(ownTempos()?'your section tempos':Math.round(song.bpm)+' BPM')+', instruments and volumes.');
}
const volOf=k=>'v'+k[0].toUpperCase()+k.slice(1);
const ownTempos=()=>song.parts.some(p=>p.bpm);
const isSaved=()=>{if(!song.mix)return false;const n=playing&&base?{...base,...run.mine,when:$('when').value,key:$('key').value}:setup();return Object.keys(n).every(k=>String(n[k])===String(song.mix[k]===undefined?{...Object.fromEntries(LAYERS.flatMap(k=>[[k,false],[volOf(k),'0.75']])),feelTime:'',vInt:'0.5'}[k]:song.mix[k]))&&(ownTempos()||Math.abs(fullTempo()-(song.bpm||0))<2);};
// ---- Practice speed. The full tempo is remembered, and changing the BPM by hand while slowed changes both.
const fullTempo=()=>full&&Math.abs(bpmNow()-put)<0.6?full:bpmNow()/speed;
function setSpeed(x){full=fullTempo();speed=x;if(put||x!==1){setTempo(full*x);put=bpmNow();}if(x===1&&!ramp){full=put=0;}}
function pickSpeed(v){
  ramp=v==='up';if(song.parts.some(p=>takes[p.id]))say('Recorded loops keep their own tempo.');
  setSpeed(ramp?0.7:+v);if(ramp)say(practice===null?'Tap Practice on a part. It gets faster every time round.':'Starts slow and gets faster every time round.');
}
// the same size as in the scroller until it is changed here
const wordSize=()=>get(SIZE)||Math.max(14,Math.min(34,get('cs_fs')||20));
// ---- Drawing the sheet. Chords sit over their words, and long lines wrap without parting the two.
const fits=(box=$('wIn'),px=wordSize())=>{box.style.fontSize=px+'px';const m=el('span',{textContent:'0'.repeat(40)});m.style.cssText='position:absolute;visibility:hidden;white-space:pre';box.append(m);const w=m.getBoundingClientRect().width/40;m.remove();return Math.max(12,Math.floor((box.clientWidth-13)/(w||12)));};
function drawWords(){
  sheet=read(song);drawLines();
  $('wBox').scrollTop=0;makeSinger();makeTrail();showPractice();showTempos();tools();
}
// the screen or the letters changed size: cut the lines again and stay at the same place
function refit(){
  if(page!=='words'||!sheet||!sheet.els||fits()===sheet.wide)return;
  const at=shownAt,sung=voiceAt;drawLines();showPractice();showTempos();if(at){shownAt=at;const b=slotEl(at);if(b)b.classList.add('on');if(sung<0)sheet.els[at.line].classList.add('on');}
  if(sung>=0&&led())only(sheet.els[lyric[sung].item]);const on=box1();if(on)$('wBox').scrollTop=Math.max(0,on.offsetTop-$('wBox').clientHeight*0.28);
}
const box1=()=>document.querySelector('#wIn .ln.on');addEventListener('resize',()=>{refit();if(page==='take'&&job)drawTake();});
function lineEl(it,wide){
  const e=el('div',{className:'ln'});it.els=[];
  const cut=it.chords.length?it.words.padEnd(it.chords[it.chords.length-1].at+1):it.words;
  if(!it.chords.length)e.textContent=cut;
  else if(!it.words.trim())e.append(...it.chords.map(c=>{const b=el('b',{textContent:c.text+'  '});it.els.push(b);return el('span',{className:'c'},b);}));
  else for(let a=0,z;a<cut.length;a=z){ // a line too long for the screen is cut between words, and each piece keeps its own chords above it
    z=cut.length;if(z-a>wide){z=cut.lastIndexOf(' ',a+wide-1)+1;if(z<=a)z=a+wide;}
    const mine=it.chords.map((c,i)=>({c,i})).filter(({c})=>c.at>=a&&c.at<z),row=el('div',{className:'r'});
    if(!mine.length)row.textContent=cut.slice(a,z);
    else{if(mine[0].c.at>a)row.append(el('span',{className:'c'},el('b',{}),cut.slice(a,mine[0].c.at)));
      mine.forEach(({c,i},k)=>{const b=it.els[i]=el('b',{textContent:c.text});row.append(el('span',{className:'c'},b,cut.slice(c.at,mine[k+1]?mine[k+1].c.at:z)||' '));});}
    if(row.textContent.trim())e.append(row);}
  return e;
}
function drawLines(){
  const box=$('wIn'),wide=fits();sheet.wide=wide;sheet.els=[];shownAt=null;
  sheet.items.forEach((it,n)=>{
    let e;
    if(it.t==='gap')e=el('div',{className:'gap'});
    else if(it.t==='tab')e=el('div',{className:'tab',textContent:it.text});
    else if(it.t==='sec'){const q=song.seq.findIndex(s=>s.sec===it.sec);e=el('div',{className:'sec'},el('span',{textContent:it.text}));
      if(sheet.sections[it.sec].slots.length&&(q>=0||!song.text)){const t=el('button',{className:'tp',onclick:()=>tapSection(it.sec)});t.setAttribute('aria-label','Tap this part\'s tempo');e.append(t);}
      if(sheet.sections[it.sec].slots.length&&(q>=0||!song.text))e.append(el('button',{className:'pr',textContent:'Practice',onclick:()=>pickPractice(it.sec)}));}
    else{e=lineEl(it,wide);e.onclick=ev=>startAt(n,ev.target.closest('.c'));}
    sheet.els.push(e);
  });
  const next=nextSong();box.replaceChildren(el('div',{className:'head'},song.title||'My song',...(song.key||song.capo||song.note?[el('div',{className:'meta'},...(song.capo?[el('small',{className:'capo',textContent:capoText(song)})]:[]),...(song.key?[el('small',{textContent:'Key '+song.key})]:[]),...(song.note?[el('small',{textContent:song.note})]:[]))]:[])),...sheet.els,...(next?[el('div',{className:'sec nx'},el('span',{textContent:'Next: '+next.title}),el('button',{textContent:'Open',onclick:()=>openSong(next)}))]:[]));
  if(!sheet.items.length||(sheet.items.length===1&&sheet.items[0].t==='gap'))box.append(el('p',{textContent:'No words or chords yet. Tap Edit to add some.'}));
}
function nextSong(){const l=listed(),i=l.indexOf(song);return i>=0?l[i+1]:null;}
const slotEl=s=>{const it=sheet.items[s.line];return s.i>=0&&it.els?it.els[s.i]:null;};
const only=e=>{for(const x of sheet.els)if(x!==e)x.classList.remove('on');if(e)e.classList.add('on');}; // one line is lit at a time
// Who moves the words when they follow your voice: you do, once it has heard you or you tapped a line. But when the band is playing out loud
// the words keep going with it, and your voice leads only for a few seconds after each new line it hears. A microphone full of band can't stop them.
const led=()=>mode()==='voice'&&!!singer&&singer.line()>=0&&(quiet()||performance.now()-sungAt<6000);
function light1(s){
  if(shownAt!==s){if(shownAt){const b=slotEl(shownAt);if(b)b.classList.remove('on');}const b=s&&slotEl(s);if(b)b.classList.add('on');}
  shownAt=s;if(led())return; // your voice has the line; the band only lights its chord
  if(!s){only(null);return;}
  const e=sheet.els[s.line];if(e.classList.contains('on')&&!sheet.els.some(x=>x!==e&&x.classList.contains('on')))return;
  only(e);bring(e);
  if(playing&&mode()==='voice'&&!quiet()){let n=-1;lyric.forEach((l,k)=>{if(l.item<=s.line)n=k;});singer.goTo(n-1);voiceAt=-1;} // listen for you from here
}
function bring(e){if(page==='words'&&performance.now()-touched>3000){const w=$('wBox');w.scrollTo({top:Math.max(0,e.offsetTop-w.clientHeight*0.28),behavior:'smooth'});}}
// ---- The band plays the sheet: which written chord is sounding
const secOf=at=>{const q=song.seq[at];if(!q)return null;if(!song.text)return sheet.sections[at];return sheet.sections[q.sec!==undefined?q.sec:(song.seq.find(x=>x.id===q.id&&x.sec!==undefined)||{}).sec]||null;};
// ---- When the band comes in, for each section of the song by itself: from the start, on a later bar, or not at all
const titleOf=at=>{const q=song.seq[at];if(!q)return '';const x=song.text&&q.sec!==undefined?read(song).sections[q.sec]:null;return x&&x.title||(song.parts.find(p=>p.id===q.id)||{}).name||'';};
const enterText=q=>q.enter===0?'Not in this section':q.enter>1?'Bar '+q.enter:'From the start';
function setEnter(at,v){const q=song.seq[at];if(v===1)delete q.enter;else q.enter=v;if(playing)for(const p of run.plan)if(p.at===at)p.enter=q.enter;save();store();if(page==='sound')drawSound();progress();}
function pickEnter(at){
  const q=song.seq[at],part=song.parts.find(p=>p.id===q.id)||{},one=barsOf(part.chords||''),bars=Array(q.reps).fill(one).flat(),now=q.enter===undefined?1:q.enter;
  const d=el('dialog',{className:'ask enter'}),btn=(v,...kids)=>{const b=el('button',{className:v===now?'sel':'',onclick:()=>{d.close();setEnter(at,v);}},...kids);b.setAttribute('aria-pressed',v===now);return b;};
  const box=el('div',{},el('b',{textContent:'When does the band come in?'}),el('p',{textContent:titleOf(at)+': tap a bar. Until then it is just you, and the words and the bar count keep going.'}),
    el('div',{className:'bars'},...bars.map((b,i)=>{const x=btn(i+1,el('b',{textContent:i+1}),b.map(c=>c.name).join(' '));x.setAttribute('aria-label','Bar '+(i+1)+(i?'':', from the start')+', '+b.map(c=>c.name).join(' '));return x;})),btn(0,'Not in this section'),el('button',{textContent:'Cancel',onclick:()=>d.close()}));
  d.append(box);d.onclick=e=>{if(e.target===d)d.close();};d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
// how many bars a chord lasts changes the bar numbers
function setPer(v){const was=song.per||1;song.per=v;for(const q of song.seq)if(q.enter>1){q.enter=Math.max(1,Math.round((q.enter-1)*v/was)+1);if(q.enter===1)delete q.enter;}build(song);}
// ---- The bar at the bottom while playing: how far into the section you are, and when the band comes in
let pos1=null,drawn='';
const barOf=(p,s)=>{const i=where(p).indexOf(s);let n=0,bar=0;while(i>=0&&bar<p.size-1&&n+p.one[bar].length<=i)n+=p.one[bar++].length;return bar;};
const silent=p=>{const m=soundOf(partAt(p.at));return !+m.vDrums&&!+m.vBass&&!(p.take&&p.take.play&&+m.vLoop);},out1=(p,bar)=>!quiet()&&(resting(p,bar)||silent(p));
function spot(){
  if(!playing||page!=='words'||!sheet)return null;const live=songActive();
  {const s=live&&led()&&quiet()&&afterVoice();if(s)return s;}
  if(live&&!(led()&&quiet()))return run.plan.length?pos1&&run.plan[pos1.sec]?{p:run.plan[pos1.sec],n:pos1.sec,bar:pos1.bar,k:pos1.i/pos1.len,part:(Math.floor(pos1.i/pos1.beat)+1)*pos1.beat/pos1.len}:{p:run.plan[run.sec]||run.plan[0],n:run.sec,bar:0,k:0,part:0}:null;
  // your voice or your guitar has the sheet: the bar is the one written where the light is
  if(!live&&mode()!=='guitar'&&mode()!=='voice')return null;const e=box1(),line=e?sheet.els.indexOf(e):-1,it=sheet.items[line];if(!it||it.sec===undefined||it.sec<0)return null;
  const plans=live?run.plan:makePlan(),q=seqOf(it.sec),n=plans.findIndex(p=>p.at===q);if(n<0)return null;
  const slots=sheet.sections[it.sec].slots,s=(!live||!led())&&shownAt&&shownAt.line===line?shownAt:slots.find(x=>x.line>=line)||slots[slots.length-1];
  return {p:plans[n],n,bar:barOf(plans[n],s),slot:where(plans[n]).indexOf(s),part:1,once:true,plans};
}
function progress(){
  const box=$('lvProg'),x=spot();if(!x){soloEnd();if(!playing||page!=='words'||!sheet||!drawn){box.hidden=true;drawn='';}return;}
  const {p,n,bar}=x,plans=x.plans||run.plan,size=x.once?p.size:p.bars.length,again=run.rep&&songActive()&&!run.skip,next=again?p:plans[n+1],here=out1(p,bar);
  let say=again?'Repeats':next?'Next: '+titleOf(next.at):'Last section',soon=size-bar<=1&&!!next;
  if(here){const wait=p.enter-1-bar;
    if(p.enter>1&&!silent(p)&&wait>0&&p.enter<=size){say=wait===1?'Band in 1 bar':'Band in '+wait+' bars';soon=wait<=2;}
    else{const k=again?-1:plans.findIndex((y,i)=>i>n&&!silent(y)&&y.enter!==0);say=k<0?'No band':k===n+1&&!(plans[k].enter>1)&&size-bar===1?'Band in 1 bar':'Band in at '+titleOf(plans[k].at);soon=k===n+1&&size-bar<=2;}}
  // the chord to play now, as it is written on the sheet, and the next different one
  const all=(x.once?p.one:p.bars).flat(),row1=(x.once?p.one:p.bars)[bar],i1=x.slot>=0?x.slot:(x.once?p.one:p.bars).slice(0,bar).flat().length+Math.floor((x.k||0)*row1.length);
  const now=(all[i1]||row1[0]).name,then=([...all.slice(i1+1),...(next?next.bars.flat():[])].find(c=>c.name!==now)||{}).name||'';
  solo(p,n,bar,size,next,x,i1);
  const key=[now,then,p.at,bar,x.part,size,say,p.enter,quiet()].join();if(key===drawn&&!box.hidden)return;drawn=key;box.hidden=false;
  const [c,c2,b,s,e]=box.firstChild.children,row=box.lastChild;put2(b,titleOf(p.at));put2(s,(bar+1)+' of '+size);put2(e,say);put2(c,now);put2(c2,then?'\u203a '+then:'');e.className=(soon?'soon ':'')+(/^Band in \d/.test(say)?'band':'');
  while(row.children.length>size)row.lastChild.remove();while(row.children.length<size)row.append(el('u'));row.className=size>32?'many':'';
  [...row.children].forEach((u,i)=>{u.className=out1(p,i)||(p.bars[i]||[]).every(c=>c.root===null)?'rest':'';u.style.setProperty('--f',i<bar?'100%':i===bar?Math.round(x.part*100)+'%':'0%');});
  box.setAttribute('aria-valuemax',size);box.setAttribute('aria-valuenow',bar+1);box.setAttribute('aria-valuetext',titleOf(p.at)+', bar '+(bar+1)+' of '+size+'. '+say+'. Chord '+now+(then?', then '+then:''));
}
// ---- A solo: the neck with the notes that fit, and the words you sing next. The notes come from solo.js.
let neckAt=null,neckWas='',neckNo=-1,neckKey=null,neckPlan=null,soloTo=null;
const SOLO_OFF='sideman.soloOff';let soloOn=true;try{soloOn=localStorage.getItem(SOLO_OFF)!=='1';}catch(e){}
$('soloOn').checked=soloOn;$('soloOn').onchange=e=>{soloOn=e.target.checked;try{localStorage.setItem(SOLO_OFF,soloOn?'0':'1');}catch(x){}};
$('neck').querySelector('button').onclick=()=>{neckNo=neckAt;soloEnd();const e=box1();if(e){touched=-9999;bring(e);}};
function soloEnd(){$('neck').hidden=true;neckWas='';}
const linesOf=n=>sheet.items.filter(it=>it.t==='line'&&it.sec===n);
// a solo with words to sing, or with its own tab written out, keeps the sheet
function isSolo(at){
  const s=secOf(at),n=sheet.sections.indexOf(s);if(n<0||!Solo.isSolo(s.title))return false;
  if(linesOf(n).some(it=>/[a-z]/i.test(it.words.replace(/\([^)]*\)|\[[^\]]*\]/g,''))&&!Solo.isSolo(it.words)))return false;
  const a=sheet.items.findIndex(it=>it.t==='sec'&&it.sec===n),z=sheet.items.findIndex((it,i)=>i>a&&it.t==='sec');
  return !sheet.items.slice(a,z<0?undefined:z).some(it=>it.t==='tab');
}
function songKey(){const all=song.seq.flatMap(q=>barsOf((song.parts.find(p=>p.id===q.id)||{}).chords||'').flat().map(c=>c.name)),k=[song.key,capo(),all.join()].join('|');if(!neckKey||neckKey.k!==k)neckKey={k,key:Solo.keyOf(song.key,capo(),all)};return neckKey.key;}
// words only: your voice is the clock, and in a solo there is none. So the bars are counted at the song's tempo from the last line you sang.
function afterVoice(){
  const n=singer.line(),at=lyric[n];if(!at||!sungAt||!soloOn)return null;const plans=run.plan,q=seqOf(sheet.items[at.item].sec),i=plans.findIndex(p=>p.at===q),p=plans[i+1];
  if(i<0||!p||(lyric[n+1]&&sheet.items[lyric[n+1].item].sec===sheet.items[at.item].sec)||!isSolo(p.at))return null;
  const slot=sheet.sections[sheet.items[at.item].sec].slots.find(s=>s.line>=at.item),left=slot?plans[i].size-barOf(plans[i],slot):1;
  const long=x=>P[$('feel').value].n*15/(x.bpm||bpmNow()),t=(performance.now()-sungAt)/1000-left*long(plans[i]),b=t/long(p),bar=Math.floor(b);
  if(t<0)return null;
  if(bar>=p.bars.length){const y=lyric[n+1];if(y&&soloTo!==sungAt){soloTo=sungAt;bring(sheet.els[y.item]);}return null;} // done: the sheet waits at your next line
  return {p,n:i+1,bar,k:b-bar,part:(Math.floor((b-bar)*4)+1)/4,plans};
}
function neckSvg(x,i,to){
  const X=f=>30+(f-x.lo+.5)*83,Y=s=>22+(s-1)*40,same=(a,b)=>a&&b&&a.s===b.s&&a.f===b.f;let o='';
  for(let f=x.lo;f<=x.hi+1;f++)o+=`<path d="M${30+(f-x.lo)*83} 22V222" stroke="#4b535f" stroke-width="3"/>`;
  for(let s=1;s<=6;s++)o+=`<path d="M30 ${Y(s)}H362" stroke="#8b93a1" stroke-width="${.8+s*.35}"/><text x="12" y="${Y(s)}" fill="#8b93a1">${'EBGDAE'[s-1]}</text>`;
  for(let f=x.lo;f<=x.hi;f++)o+=`<text x="${X(f)}" y="253" fill="#8b93a1">${f===x.lo?(capo()>0?'capo + ':'fret '):''}${f}</text>`;
  for(const p of x.spots[i]){const aim=same(p,x.land[i]),go=same(p,to);
    o+=`<g opacity="${p.ok||go?1:.3}"><circle cx="${X(p.f)}" cy="${Y(p.s)}" r="${aim?19:p.in?17:14}" fill="${aim?'#7cffb2':p.in?'#2f9c63':'#000'}" stroke="${p.in?'#7cffb2':'#77808d'}" stroke-width="2"/>${go?`<circle cx="${X(p.f)}" cy="${Y(p.s)}" r="${aim?21:18}" fill="none" stroke="#fff" stroke-width="4"/>`:''}<text x="${X(p.f)}" y="${Y(p.s)}" fill="${aim?'#04120a':p.in?'#fff':'#c9ced6'}">${p.n}</text></g>`;}
  return o;
}
function solo(p,n,bar,size,next,x,i){
  if(neckNo!==p.at)neckNo=-1;neckAt=p.at;
  if(!soloOn||!isLive()||neckNo===p.at||!isSolo(p.at))return soloEnd();
  const bars=x.once?p.one:p.bars,all=bars.flat(),names=all.map(c=>c.name);if(names.every(c=>c==='N.C.'))return soloEnd();
  const key=songKey(),k2=names.join()+key.note+key.minor+capo();if(!neckPlan||neckPlan.k!==k2)neckPlan={k:k2,...Solo.plan(names,key,capo())};
  // the chord after this one, and whether it is close enough to aim for
  const from=bars.slice(0,bar).flat().length,row=bars[bar],inBar=i-from,late=(x.k||0)*row.length-inBar>=.5,after=i+1<all.length?names[i+1]:next?next.bars[0][0].name:'',left=size-bar;
  let j=i+1;while(j<all.length&&names[j]===names[i])j++;const far=j<all.length?names[j]:next&&next.bars[0][0].name!==names[i]?next.bars[0][0].name:'',soon=after&&after!==names[i];
  const box=$('neck');box.hidden=false;
  const k=[p.at,x.once,bar,i,late,size,next&&next.at,pedalBox.contains('calm'),box.clientHeight,box.clientWidth,wordSize(),k2].join();if(k===neckWas)return;neckWas=k;
  const [now,,say,then]=box.querySelector('.hd').children;put2(now,names[i]);put2(then,far||(next?names[i]:''));put2(say,!far?(next?'stays on':''):soon?(inBar+1<row.length?'next':'next bar'):'stays, then');
  const svg=box.querySelector('svg');svg.innerHTML=neckSvg(neckPlan,i,late?neckPlan.land[i+1]:null);svg.setAttribute('aria-label','Notes for '+names[i]+': '+(Solo.tones(names[i]).join(', ')||'any that fit'));
  const vs=box.querySelector('.vs'),h=vs.firstChild.children;vs.hidden=!next;if(!next)return;
  const again=next===p;put2(h[0],again?'Again':titleOf(next.at));put2(h[1],left===1?'next bar':'in '+left+' bars');vs.classList.toggle('near',left<=2);nextWords(vs.lastChild,again?null:secOf(next.at));
  if(vs.lastChild.firstChild)vs.lastChild.firstChild.classList.toggle('on',left===1);
}
// as many of the next lines as there is room for, in the sheet's own size; the first one always fits
function nextWords(w,sec){
  const n=sheet.sections.indexOf(sec),k=[song.id,n,w.clientWidth,w.clientHeight,wordSize()].join();if(w.dataset.k===k)return;w.dataset.k=k;w.replaceChildren();if(n<0)return;
  const lines=linesOf(n);for(let px=wordSize();;px--){
    const wide=fits(w,px);w.replaceChildren();
    for(const it of lines){const e=lineEl({...it},wide);w.append(e);if(w.scrollHeight>w.clientHeight+1){if(e!==w.firstChild)e.remove();break;}}
    if(px<=13||w.scrollHeight<=w.clientHeight+1)return;}
}
const put2=(e,t)=>{if(e.textContent!==t)e.textContent=t;};
function where(plan){ // for each chord of the part as the band plays it, the slot on the sheet
  if(plan.map&&plan.sheet===sheet)return plan.map;const sec=secOf(plan.at);
  plan.sheet=sheet;return plan.map=ChordSheet.match(plan.one.flat().map(c=>c.name),sec?sec.slots:[]).map(i=>i<0?null:sec.slots[i]);
}
function mark(plan,bar,at){
  if(!sheet||sheet!==read(song)||run.cue)return;const b=bar%plan.size,i=plan.one.slice(0,b).reduce((n,x)=>n+x.length,0)+at,s=where(plan)[i];if(s)light1(s);
}
// ---- The band follows you: the sheet moves on when you strum the next written chord
const track={k:-1,trail:[],ear:[],was:''};
const idOf=n=>{const c=parseChord(n);return c&&c.root!==null?c.root%12+(/^m(?!aj)/.test(c.type)?'m':''):'?';};
function makeTrail(){
  if(practice!==null&&!song.seq[practice])practice=null;
  const t=[];track.k=-1;track.ear=[];
  song.seq.forEach((q,at)=>{const sec=secOf(at);if(!sec||(practice!==null&&practice!==at))return;
    for(let r=0;r<q.reps;r++)for(const s of sec.slots){const id=idOf(s.name),l=t[t.length-1];if(s.name==='N.C.'){if(l)l.slots.push(s);continue;}if(l&&l.id===id)l.slots.push(s);else t.push({id,slots:[s]});}});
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
  if(mode()==='voice'&&singer){const n=lyric.findIndex(l=>l.item>=line);if(n>=0){singer.goTo(n);sungAt=0;voiceAt=-1;if(quiet())sang(n,true);}}
  let sec=it.sec;if(sec<0||!sheet.sections[sec].slots.length)return;
  const slots=sheet.sections[sec].slots;let s=slots.find(x=>x.line===line&&(x.i===i||(i<0&&true)));if(!s)s=[...slots].reverse().find(x=>x.line<line)||slots[0];
  go(sec,s);
}
const seqOf=sec=>song.text?song.seq.findIndex(q=>q.sec===sec):sec;
function go(sec,s,keep){
  const q=seqOf(sec);if(q<0)return;touched=-9999;if(!keep&&practice!==null&&practice!==q){practice=null;makeTrail();showPractice();}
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
    if(it.t==='sec'){const b=e.querySelector('.pr');if(b){b.classList.toggle('sel',practice!==null&&mine);b.textContent=practice!==null&&mine?'Practicing':'Practice';}}});
}
// ---- The rows above and below the sheet
const hasChords=()=>track.trail.length>0;
// what moves the sheet: your voice unless something else is picked for the song (the band as it plays the written chords,
// your guitar, or a steady scroll). Until it hears you sing, the sheet moves with the band.
let noVoice=false;
const wantsVoice=()=>song.follow==='voice'||(!song.follow&&!!SR&&!noVoice);
const mode=()=>{const c=!!sheet&&hasChords();return wantsVoice()?'voice':c?(song.on?'band':'guitar'):'scroll';};
let open1=false;
function tools(){
  if(!sheet)return;$('wTitle').textContent=song.title||'My song';const c=hasChords();
  const fill=(s,opts,v)=>{const k=opts.join();if(s.dataset.k!==k){s.dataset.k=k;s.replaceChildren(...opts.map(([v,t])=>new Option(t,v)));}s.value=v;};
  fill($('wMode'),c?[['band','Follow the band'],['guitar','Follow my guitar'],['voice','Follow my voice']]:[['scroll','Steady scroll'],['voice','Follow my voice']],mode());
  fill($('wSpeed'),c?[['1','100%'],['0.9','90%'],['0.8','80%'],['0.7','70%'],['0.6','60%'],['up','Build up']]:[1,2,3,4,5].map(n=>['s'+n,'Speed '+n]),c?(ramp?'up':String(speed)):'s'+(song.scroll||2));
  $('wTools').hidden=!open1;$('wBand').classList.toggle('sel',open1);$('wBand').setAttribute('aria-expanded',open1);
}
function tick(){
  progress();
  if(playing!==ran){ran=playing;if(!playing)unlock();if(page==='words'){voiceCheck();liveBar();}}
  {const n=playing&&page==='words'&&songActive()?counting():0;put1('lvCount',n?String(n):'');$('lvCount').hidden=!n;} // big enough to read from the mic stand
  if(page!=='words'||!sheet)return;
  const live=songActive()&&playing,count=counting(),m=mode(),nx=()=>track.trail[(track.k+1)%track.trail.length];let a='',b='';
  if(live&&count)a='Count in: '+count;
  else if(performance.now()<noteTill)a=note;
  else if(m==='voice'&&heardWords)a='Heard: '+heardWords;
  else if(live&&run.plan[run.sec])a='Next: '+($('nextChord').dataset.n||'');
  else if(m==='voice')a=listening?'Listening. Start singing.':'Starting to listen for your voice';
  else if(playing&&!song.on)a={armed:'Get ready to record',rec:'Recording your loop',closing:'Loop ready'}[loop.state]||(m==='scroll'?'Scrolling':(track.k<0?'Listening for ':'Next: ')+nx().slots[0].name);
  else a=!ctx||!stream?'Press START to turn the pedal on':m==='band'?'Press START and the band plays this':m==='guitar'?'Press START, then play. The sheet follows your chords':'Press START to scroll';
  if(live&&run.plan[run.sec])b=run.plan[run.sec].name+' '+(run.bar%run.plan[run.sec].size+1)+'/'+run.plan[run.sec].size;
  if(!training){if(!playing&&performance.now()>=noteTill)a={voice:bandOn()?'Tap play. The band plays, and the words move with it and with you':'Tap play and start singing',band:bandOn()?'Tap play and the band plays this':'Tap play and the sheet moves in time',guitar:'Tap play, then strum',scroll:'Tap play to scroll'}[m];a=a.replace('Press START','Tap play');put1('lvSay',a);put1('lvSec',nowSec());}
  put1('wSay',a);put1('wBar',b||Math.round(bpmNow())+' BPM');put1('wSave',isSaved()?'Saved':'Save band');
  const go=m==='scroll'&&playing;if(go!==!!roll){roll=go;rollAt=performance.now();if(roll)requestAnimationFrame(rolling);}
}
const put1=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
setInterval(tick,100);
setInterval(()=>{ // what you are strumming, while the band follows you
  if(mode()!=='guitar'||page!=='words'||!sheet||lesson||ed||root===null||loop.state==='play')return;
  const id=(root%12-capo()+24)%12+(/^m(?!aj)/.test(type)?'m':'');if(id===track.was||ctx.currentTime-seen>1)return;track.was=id;strummed(id);
},60);
let rollAt=0,rest=0;
function rolling(t){if(!roll)return;const dt=Math.min(100,t-rollAt);rollAt=t;if(performance.now()-touched>1500&&page==='words'){rest+=(song.scroll||2)*7*dt/1000;const n=Math.floor(rest);if(n){$('wBox').scrollTop+=n;rest-=n;}}requestAnimationFrame(rolling);}
$('wMode').onchange=e=>{
  const to=e.target.value,on=to==='band'||(to==='voice'&&hasChords());song.follow=to;if(to==='voice')noVoice=false;
  if(song.on!==on){$('songOn').checked=on;$('songOn').onchange({target:$('songOn')});}
  track.k=-1;track.was='';store();voiceCheck();tools();
  say({band:'The band plays the written chords and the sheet moves along.',guitar:'You lead. The band hears your chords and the sheet moves with you.',voice:'The sheet follows your singing. The band plays the written chords and comes to where you are.',scroll:'The sheet scrolls while the band is on.'}[to]);
};
$('wBand').onclick=()=>{open1=!open1;tools();view();};
$('wSpeed').onchange=e=>{const v=e.target.value;if(v[0]==='s'){song.scroll=+v[1];store();}else pickSpeed(v);};
const size=d=>{const n=Math.max(13,Math.min(34,wordSize()+d));try{localStorage.setItem(SIZE,n);}catch(e){}refit();$('wIn').style.fontSize=n+'px';};
$('wLess').onclick=()=>size(-1);$('wMore').onclick=()=>size(1);
$('wSave').onclick=saveBand;$('wBack').onclick=()=>show(listPage());$('wEdit').onclick=()=>show('song');
for(const t of ['touchstart','wheel'])$('wBox').addEventListener(t,()=>touched=performance.now(),{passive:true});$('wBox').addEventListener('touchmove',()=>touched=performance.now(),{passive:true});
$('loop').addEventListener('click',()=>{if(page==='words'&&songActive()&&mode()!=='voice')say('Record loops on the pedal: go back and open Loop.');});
// ---- Your voice moves the sheet. The phone's own speech recognition can't share the microphone with the app on an iPhone,
// so while it listens the guitar input is closed, and it is opened again afterwards. It hears whichever input the phone gives it.
let singer=null,lyric=[],heardWords='',rec=null,wantVoice=false,listening=false,voiceAt=-1,sungAt=0,quietSince=0,fails=0;
function makeSinger(){
  lyric=[];let gap=false,part=-1,last=null; // parts are counted by the ones with words, so a solo between two verses is not a part you have to sing first
  sheet.items.forEach((it,n)=>{if(it.t==='tab'||(it.t==='line'&&!it.words.trim()))gap=true;if(it.t==='line'&&VoiceFollow.singable(it.words)){if(it.sec!==last){part++;last=it.sec;}lyric.push({raw:it.words,sec:part,gap,item:n});gap=false;}});
  singer=VoiceFollow.follow(lyric);voiceAt=-1;sungAt=0;heardWords='';
}
function sang(n,byHand){
  if(n<0||n===voiceAt)return;voiceAt=n;
  const e=sheet.els[lyric[n].item];only(e);bring(e);
  if(byHand||!songActive()||!playing||!shownAt||practice!==null)return;
  // the band is somewhere else in the song: bring it to where you are. By now you are about half way through the line.
  const at=[...lyric].reverse().findIndex(l=>l.item<=shownAt.line),bandAt=at<0?-1:lyric.length-1-at;if(Math.abs(bandAt-n)<2)return;
  const it=lyric[n],q=seqOf(sheet.items[it.item].sec);if(q<0)return;const mine=sheet.sections[sheet.items[it.item].sec].slots.filter(s=>s.line===it.item);if(!mine.length)return;
  cue={q,s:mine[Math.ceil((mine.length-1)/2)]};const x=place();cue=null;if(x)run.cue=x;
}
function hearing(text){
  quietSince=performance.now();fails=0;heardWords=text.trim().split(/\s+/).slice(-5).join(' ');if(singer&&lyric.length){const was=singer.line(),n=singer.hear(text);if(n!==was){sungAt=performance.now();sang(n);}}
}
// Taking the microphone holds up the phone's sound for up to a second, and everything played after that stays late by as much. So the sound
// is paused while the voice starts, and the count in begins once both are running.
let settled1=false,readying=false;
const nap=ms=>new Promise(z=>setTimeout(z,ms));
async function getReady(){
  if(!SR||!wantsVoice()||wantVoice||document.hidden)return true;
  readying=true;settled1=false;say('Getting ready to listen');liveBar();
  try{await Promise.race([ctx.suspend(),nap(600)]);voiceCheck();
    for(const end=performance.now()+3000;performance.now()<end&&readying&&wantVoice&&!settled1;)await nap(40);
    for(let k=0;k<4&&ctx.state!=='running';k++)await Promise.race([ctx.resume().catch(()=>{}),nap(600)]);
  }catch(e){}
  const go=readying&&page==='words';readying=false;if(note==='Getting ready to listen')noteTill=0;if(!go)voiceCheck();return go;
}
function voiceStart(){
  if(!SR){say('This browser cannot follow a voice. Try Safari.');song.follow='';noVoice=true;tools();return;}
  wantVoice=true;quietSince=performance.now();if(stream)stream.getTracks().forEach(t=>t.stop());
  const mine=rec=new SR();rec.lang='en-US';rec.continuous=true;rec.interimResults=true;
  rec.onresult=e=>{let t='';for(let i=0;i<e.results.length;i++)t+=e.results[i][0].transcript+' ';hearing(t);};
  rec.onstart=()=>{if(rec===mine){listening=true;setTimeout(()=>{if(rec===mine)settled1=true;},800);}};rec.onaudiostart=()=>{if(rec===mine)setTimeout(()=>{if(rec===mine)settled1=true;},300);};
  rec.onerror=e=>{if(rec!==mine)return;if(/not-allowed|service/.test(e.error)){say('The phone did not allow voice. Turn on Dictation in Settings, and allow the microphone here.');voiceStop();if(song.follow==='voice')song.follow='';noVoice=true;tools();}else if(e.error!=='no-speech')fails++;};
  rec.onend=()=>{if(rec!==mine)return;listening=false;if(wantVoice)setTimeout(()=>{if(wantVoice&&rec===mine)voiceStart();},fails>3?3000:200);};
  try{rec.start();}catch(e){fails++;listening=false;setTimeout(()=>{if(wantVoice&&rec===mine)voiceStart();},1500);}
}
function voiceStop(){
  if(!wantVoice)return;wantVoice=listening=false;heardWords='';const r=rec;rec=null;try{r.abort();}catch(e){}
  if(ctx&&stream)setTimeout(()=>{if(!wantVoice)open($('dev').value).catch(()=>say('The guitar input did not come back. Reload the page.'));},300);
}
// listening runs only while the sheet is showing and set to follow a voice
function voiceCheck(){const on=page==='words'&&wantsVoice()&&(training||playing||readying)&&!document.hidden;if(on&&!wantVoice)voiceStart();else if(!on)voiceStop();}
setInterval(()=>{if(listening&&playing&&quiet()&&performance.now()-quietSince>15000){quietSince=performance.now();say('Not hearing any words. Is your vocal mic in input 1 and turned up?');}},2000);
// ---- Tempo: tap it on a part's heading, or with the TAP switch for the part that is playing or picked
let taps1={q:-1,t:[]};
const partAt=q=>song.parts.find(p=>p.id===(song.seq[q]||{}).id);
const songTempo=()=>song.bpm||song.tempo||0;
function tapSection(sec){tapSeq(seqOf(sec));}
function tapSeq(q){
  const part=partAt(q);if(!part)return;const n=performance.now();
  if(taps1.q!==q||n-taps1.t[taps1.t.length-1]>2000)taps1={q,t:[]};taps1.t.push(n);taps1.t=taps1.t.slice(-6);const t=taps1.t;
  if(t.length<3){say('Keep tapping in time for '+(part.name||'this part')+'.');return;}
  const bpm=Math.round(60000*(t.length-1)/(n-t[0]));if(bpm<40||bpm>220)return;
  part.bpm=Math.min(200,Math.max(50,bpm));if(!songTempo())song.bpm=part.bpm; // the first tempo you tap is also used for parts without one
  save();showTempos();const now=run.plan[run.sec];
  if(songActive()&&playing){for(const x of run.plan)if((song.seq[x.at]||{}).id===part.id)x.bpm=part.bpm;if(now&&(song.seq[now.at]||{}).id===part.id)tempoFor(now);}else beAt(part.bpm);
  say((part.name||'This part')+': '+part.bpm+' BPM');
}
function beAt(bpm){full=0;put=0;setTempo(bpm);if(speed!==1){full=bpm;setTempo(bpm*speed);put=bpmNow();}tempo.owe=0;}
function tempoFor(sec){if(!song.parts.some(p=>p.bpm))return;const bpm=sec.bpm||songTempo();if(bpm)beAt(bpm);}
function showTempos(){document.querySelectorAll('#wIn .sec').forEach(e=>{const b=e.querySelector('.tp');if(!b)return;const n=sheet.els.indexOf(e),p=partAt(seqOf(sheet.items[n].sec));b.textContent=p&&p.bpm?p.bpm+' BPM':'Tap tempo';});}
let lock=null;async function awake(){try{if(!lock&&navigator.wakeLock&&!document.hidden){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null);}}catch(e){}}
addEventListener('click',()=>{if(page==='words'||playing)awake();});document.addEventListener('visibilitychange',()=>{if(!document.hidden){voiceCheck();if(page==='words')awake();if(page==='set'){sync();drawSet();}else if(page==='sets'){if(setView!=='pick'&&!$('pgSets').contains(document.activeElement)){sync();drawSets();}}else if(page==='home'){sync();drawHome();}}});
// ---- The list
const songsOf=t=>t.ids.map(i=>lib.songs.find(s=>s.id===i)).filter(Boolean),allSongs=()=>[...lib.songs].sort((a,b)=>a.title.localeCompare(b.title));
// the set list being played decides which song is next; without one it is the alphabet
const setNow=()=>lib.sets.find(t=>t.id===setId),inSet=()=>{const t=setNow();return t?songsOf(t):null;},listed=()=>{const l=inSet();return l&&l.includes(song)?l:allSongs();};
const playSet=id=>{setId=id;try{localStorage.setItem('sideman.setId',JSON.stringify(id));}catch(e){}};
// the line under a song's title, the search and the A to Z list all work like the scroller's
const clock=n=>{n=Math.round(n||0);const h=Math.floor(n/3600),m=Math.floor(n%3600/60);return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(n%60).padStart(2,'0');};
const capoText=s=>s.capo>0?'Capo '+s.capo:s.capo<0?'Tuned down '+(s.capo<-1?'a whole step':'a half step'):'';
const about=s=>[s.artist,capoText(s),s.key?'Key '+s.key:'',s.len?clock(s.len):'',s.genre].filter(Boolean).join(' \u00b7 ');
const plain=t=>String(t||'').toLowerCase().replace(/[\u2019\u2018'`\u00b4]/g,'').replace(/[^a-z0-9]+/g,' ').trim(),letterOf=t=>{const c=(t||'').trim().charAt(0).toUpperCase();return /[A-Z]/.test(c)?c:'#';};
const setsOf=s=>lib.sets.filter(t=>t.ids.includes(s.id));
function aToZ(rows,letters,songs,q,row){
  q=plain(q);const l=songs.filter(s=>!q||plain([s.title,s.artist,s.key,s.genre,s.mood].join(' ')).includes(q)),kids=[],first=[];
  for(const s of l){const c=letterOf(s.title);if(!q&&(!first.length||first[first.length-1].textContent!==c)){const h=el('h3',{className:'lh',textContent:c});first.push(h);kids.push(h);}kids.push(row(s));}
  rows.replaceChildren(...(l.length?kids:[el('p',{textContent:songs.length?'No songs match.':'No songs here yet.'})]));
  letters.replaceChildren(...first.map(h=>{const b=el('button',{textContent:h.textContent,onclick:()=>{const pn=rows.parentElement;pn.scrollTop+=h.getBoundingClientRect().top-letters.parentElement.getBoundingClientRect().bottom;}});b.setAttribute('aria-label','Go to '+(h.textContent==='#'?'numbers':h.textContent));return b;}));letters.hidden=!first.length;
}
const seekBox=(value,fn)=>{const i=el('input',{placeholder:'Search songs',value,autocomplete:'off',enterKeyHint:'search',oninput:()=>fn(i.value)});i.setAttribute('aria-label','Search songs');return i;};
let songF='all';
function drawSet(){
  const rows=el('div',{}),letters=el('div',{className:'letters'}),t=setNow();
  const fill=()=>aToZ(rows,letters,allSongs().filter(s=>songF==='all'||(songF==='in')===setsOf(s).length>0),find,row);
  const row=s=>{const at=setsOf(s),line=about(s),edit=el('button',{className:'ed',textContent:'Edit',onclick:()=>paste(s)});edit.setAttribute('aria-label','Edit '+s.title);
    const c=el('div',{className:'card'+(s===song?' now':'')},el('button',{className:'t',onclick:()=>{playSet('');openSong(s);}},el('span',{textContent:s.title}),...(line?[el('em',{textContent:line})]:[]),...(at.length?[el('em',{textContent:'In '+at.map(x=>x.name).join(', ')})]:[])));
    if(t&&!t.ids.includes(s.id)){const add=el('button',{className:'ed',textContent:'+ Set',onclick:()=>{t.ids.push(s.id);changed(t);fill();}});add.setAttribute('aria-label','Add '+s.title+' to '+t.name);c.append(add);}
    c.append(edit);return c;};
  const file=el('input',{type:'file',accept:'.json,application/json',hidden:true,onchange:async e=>{const f=e.target.files[0];if(f)load(await f.text());}});
  const msg=el('p',{id:'setMsg',textContent:lib.songs.some(s=>s.live)?'Your scroller songs and set lists show up by themselves. Nothing you do here changes the scroller.':'To bring in your scroller songs: in the scroller, open Settings and save a backup, then load that file here.'});msg.setAttribute('role','status');
  const filter=el('div',{className:'row2'},...[['all','All'],['in','In a set'],['out','Not in a set']].map(([v,n])=>{const b=el('button',{className:songF===v?'sel':'',textContent:n,onclick:()=>{songF=v;for(const x of filter.children){x.classList.toggle('sel',x===b);x.setAttribute('aria-pressed',x===b);}fill();}});b.setAttribute('aria-pressed',songF===v);return b;}));
  $('pgSet').replaceChildren(el('div',{className:'stick'},el('div',{className:'row2'},seekBox(find,v=>{find=v;fill();}),el('button',{textContent:'+ New song',onclick:()=>paste(null)})),filter,letters),rows,
    el('div',{className:'row2 bk'},el('button',{textContent:'Load backup',onclick:()=>file.click()}),el('button',{textContent:'Back up',onclick:backup})),file,msg);fill();
}
// ---- Asking before anything is deleted, with the scroller's words
function ask(title,text,yes,no,fn){
  const at=performance.now(),d=el('dialog',{className:'ask'}),close=()=>{d.close();d.remove();};
  const y=el('button',{className:'yes',textContent:yes,onclick:()=>{if(performance.now()-at<400)return;close();fn();}}),n=el('button',{textContent:no,onclick:close}); // a double tap on Delete must not land on the button that appears under the finger
  d.append(el('div',{},el('b',{textContent:title}),el('p',{textContent:text}),y,n));d.setAttribute('role','alertdialog');d.setAttribute('aria-label',title);
  d.onclick=e=>{if(e.target===d&&performance.now()-at>=400)close();};d.oncancel=e=>{e.preventDefault();close();};document.body.append(d);d.showModal();n.focus();
}
// ---- Home: the last song, and the set lists
function drawHome(){
  const openSet=id=>{detail=id;setView='detail';show('sets');},last=lib.songs.includes(song)?song:null,n=lib.songs.length;
  const row=(name,count,id)=>el('button',{className:'item',onclick:()=>id?openSet(id):show('set')},el('span',{textContent:name}),el('small',{textContent:count+(count===1?' song':' songs')}));
  const arrow=el('i');arrow.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l12 8-12 8z"/></svg>';
  $('hBody').replaceChildren(...(last?[el('h3',{textContent:'Last song'}),el('button',{className:'go',onclick:()=>openSong(song)},el('span',{},el('b',{textContent:last.title}),el('em',{textContent:last.artist||''})),arrow)]:[]),
    ...(n?[el('h3',{textContent:lib.sets.length?'Set lists':'Songs'}),...lib.sets.map(t=>row(t.name,songsOf(t).length,t.id)),row('All songs',n,'')]
      :[el('h3',{textContent:'Songs'}),el('p',{textContent:'No songs here yet. Bring them in from your scroller, or add one.'}),el('button',{className:'go',onclick:()=>show('set')},el('span',{},el('b',{textContent:'Add your songs'})),arrow)]));
}
// ---- Set lists: open one, play it in order, change it. Works like the scroller's, and never writes to the scroller.
let setView='list',detail='',picked=[],pickFind='';
const getSet=()=>lib.sets.find(t=>t.id===detail),SVG=p=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
const total=t=>{const l=songsOf(t),n=l.length,sec=Math.round(l.reduce((k,s)=>k+(s.len||0),0));return n+(n===1?' song':' songs')+(sec?', '+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'');};
const changed=t=>{t.mine=true;store();},setPage=v=>{setView=v;$('pgSets').scrollTop=0;drawSets();};
function drawSets(){
  const box=$('pgSets'),t=getSet();if(!t&&setView!=='list')setView='list';topBar();
  if(setView==='detail')return drawSet1(t);if(setView==='pick')return drawPick(t);
  const name=el('input',{placeholder:'New set list name'});name.setAttribute('aria-label','New set list name');
  const make=()=>{const n=name.value.trim();if(!n){name.focus();return;}const x={id:'sm'+newId(),name:n.slice(0,100),ids:[]};lib.sets.push(x);changed(x);detail=x.id;setPage('detail');};
  box.replaceChildren(...lib.sets.map(t=>el('div',{className:'card'+(t.id===setId?' now':'')},el('button',{className:'t',onclick:()=>{detail=t.id;setPage('detail');}},el('span',{textContent:t.name}),el('em',{textContent:total(t)})))),
    ...(lib.sets.length?[]:[el('p',{textContent:'No set lists yet. Name one here, or bring yours in from the scroller with Load backup on Songs.'})]),el('div',{className:'row2'},name,el('button',{textContent:'Create',onclick:make})));
}
function drawSet1(t){
  const box=$('pgSets'),list=songsOf(t),old=get(SCROLLER),theirs=t.mine&&!!old&&Array.isArray(old.sets)&&old.sets.some(x=>x&&String(x.id)===t.id);
  const name=el('input',{value:t.name,onchange:()=>{t.name=name.value.trim().slice(0,100)||t.name;name.value=t.name;changed(t);}});name.setAttribute('aria-label','Set list name');
  const play=s=>{playSet(t.id);openSong(s);};
  const perform=el('button',{className:'sel',textContent:'Perform',disabled:!list.length,onclick:()=>play(list[0])});
  const copy=el('button',{textContent:'Duplicate',onclick:()=>{const x={id:'sm'+newId(),name:t.name+' copy',ids:[...t.ids]};lib.sets.push(x);changed(x);detail=x.id;setPage('detail');}});
  const del=el('button',{textContent:'Delete',onclick:()=>{const n=t.ids.length;ask('Delete \u201c'+t.name+'\u201d?','The set list will be deleted.'+(n?(n===1?' Its song stays':' Its '+n+' songs stay')+' in Songs.':'')+(t.live?' The scroller keeps its own copy.':' This cannot be undone.'),'Delete set','Keep set',()=>{
    lib.sets=lib.sets.filter(x=>x!==t);lib.gone=[...(lib.gone||[]),t.id];if(setId===t.id)playSet('');store();setPage('list');});}});
  const move=(f,to)=>{if(f===to||to<0||to>=list.length)return;list.splice(to,0,list.splice(f,1)[0]);t.ids=list.map(s=>s.id);changed(t);drawSets();const g=$('pgSets').querySelectorAll('.grip')[to];if(g)g.focus({preventScroll:true});};
  const rows=el('div',{});
  list.forEach((s,i)=>{const row=el('div',{className:'card'+(s===song?' now':'')}),x=el('button',{innerHTML:SVG('<path d="M7 7l10 10M17 7L7 17"/>'),onclick:()=>{t.ids=list.filter((_,k)=>k!==i).map(s=>s.id);changed(t);drawSets();}});x.setAttribute('aria-label','Remove '+s.title+' from the set');
    row.append(el('span',{className:'n',textContent:i+1}),el('button',{className:'t',onclick:()=>play(s)},el('span',{textContent:s.title}),el('em',{textContent:about(s)})),x,grip(row,rows,i,s.title,move));rows.append(row);});
  box.replaceChildren(el('div',{className:'row2'},name),el('div',{className:'row2'},perform,copy,del),rows,...(list.length?[]:[el('p',{textContent:'Empty. Tap Add songs.'})]),
    el('div',{className:'row2'},el('button',{textContent:'Add songs',onclick:()=>{picked=[];pickFind='';setPage('pick');}})),
    ...(theirs?[el('p',{textContent:'You changed this set list here, so it no longer follows the scroller. The scroller still has its own copy.'}),el('div',{className:'row2'},el('button',{textContent:'Use the scroller\'s copy again',onclick:()=>{t.mine=false;sync();drawSets();}}))]:[]));
}
function drawPick(t){
  const free=allSongs().filter(s=>!t.ids.includes(s.id)),rows=el('div',{}),add=el('button',{className:'sel',onclick:()=>{t.ids.push(...picked.filter(i=>!t.ids.includes(i)));if(picked.length)changed(t);setPage('detail');}}),count=()=>{add.textContent='Add '+picked.length;add.disabled=!picked.length;};
  const letters=el('div',{className:'letters'}),fill=()=>aToZ(rows,letters,free,pickFind,s=>{const c=el('input',{type:'checkbox',checked:picked.includes(s.id),onchange:()=>{picked=picked.filter(i=>i!==s.id);if(c.checked)picked.push(s.id);count();}});return el('label',{className:'card'},c,el('span',{className:'t'},el('span',{textContent:s.title}),el('em',{textContent:about(s)})));});
  $('pgSets').replaceChildren(el('div',{className:'stick'},el('div',{className:'row2'},el('button',{textContent:'Cancel',onclick:()=>setPage('detail')}),add),seekBox('',v=>{pickFind=v;fill();}),letters),rows,...(free.length?[]:[el('p',{textContent:'Every song is already in this set list.'})]));fill();count();
}
// the handle that drags a song to its new place; the arrow keys work too
function grip(row,rows,i,name,move){
  const g=el('button',{className:'grip',innerHTML:SVG('<path d="M5 9h14M5 15h14"/>')}),pn=$('pgSets');let d=null;g.setAttribute('aria-label','Drag to move '+name);
  const draw=()=>{const dy=d.y-d.y0+pn.scrollTop-d.s0,mid=d.mids[i]+dy;d.to=d.mids.filter((m,k)=>k!==i&&m<mid).length;
    d.rows.forEach((x,k)=>{const n=k===i?dy:k>i&&k<=d.to?-d.h:k<i&&k>=d.to?d.h:0;x.style.transform=n?'translateY('+n+'px)':'';});};
  const auto=()=>{if(!d)return;const b=pn.getBoundingClientRect(),v=d.y<b.top+50?-7:d.y>b.bottom-130?7:0;if(v){const o=pn.scrollTop;pn.scrollTop=Math.min(d.max,o+v);if(pn.scrollTop!==o)draw();}d.raf=requestAnimationFrame(auto);};
  const end=ok=>{if(!d)return;const x=d;d=null;cancelAnimationFrame(x.raf);x.rows.forEach(r=>{r.style.transform='';r.classList.remove('drag','slide');});if(ok&&x.to!==i)move(i,x.to);};
  g.onpointerdown=e=>{if(d||e.button)return;e.preventDefault();const rs=[...rows.children];d={rows:rs,y:e.clientY,y0:e.clientY,s0:pn.scrollTop,max:pn.scrollHeight-pn.clientHeight,h:row.offsetHeight+10,to:i,mids:rs.map(x=>{const q=x.getBoundingClientRect();return q.top+q.height/2;})};
    rs.forEach(x=>x.classList.add(x===row?'drag':'slide'));try{g.setPointerCapture(e.pointerId);}catch(x){}auto();};
  g.onpointermove=e=>{if(d){d.y=e.clientY;draw();}};g.onpointerup=()=>end(true);g.onpointercancel=()=>end(false);
  g.onkeydown=e=>{const n=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;if(n){e.preventDefault();move(i,i+n);}};
  return g;
}
$('appTabs').addEventListener('click',e=>{if(page==='sets'&&e.target.closest('[data-tab=sets]'))setView='list';},true);
// leaving a song goes back to the list it was opened from
const listPage=()=>{if(!setNow())return 'set';detail=setId;setView='detail';return 'sets';};
function load(text){
  let d=null;try{d=JSON.parse(text);}catch(e){}
  let n=null;
  if(d&&d.app==='sideman'&&Array.isArray(d.songs)){n={added:0,changed:0,sets:0};for(const s of d.songs){if(!s||!s.id||!(typeof s.text==='string'||Array.isArray(s.parts)))continue;const i=lib.songs.findIndex(x=>x.id===s.id);
      if(i<0){lib.songs.push(s);n.added++;if(lib.lost)lib.lost=lib.lost.filter(x=>x!==s.id);}else if(s.mix&&!lib.songs[i].mix){lib.songs[i].mix=s.mix;lib.songs[i].bpm=s.bpm;n.changed++;}}
    for(const t of d.sets||[])if(t&&Array.isArray(t.ids)&&!lib.sets.some(x=>x.id===t.id)){lib.sets.push(t);n.sets++;}}
  else if(d)n=take(d,false);
  const ok=n&&store();sync();drawSet();$('setMsg').textContent=!n?'That file is not a song backup.':!ok?'This phone is out of room, so the songs may not stay.':'Loaded. '+n.added+' new songs, '+n.changed+' updated, '+n.sets+' set lists.';
}
function backup(){
  const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({app:'sideman',version:1,songs:lib.songs,sets:lib.sets})],{type:'application/json'})),download:'sideman-songs.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
  $('setMsg').textContent='Saved your songs and their band setups to a file. Recorded loops are not in it.';
}
// ---- Recording a loop for a part, with its words and chords on the screen
let job=null; // {part, bars, at: which chord of the sheet each bar's chords are, was: the tempo before}
const written=part=>{if(!part.src)return null;const w=chordWords(part.typed||!takes[part.id]?part.chords:part.made||part.chords);return w.length?w:null;};
function takePage(part){
  if(!sheet||sheet!==read(song))sheet=read(song);
  job={part,was:bpmNow()};if(speed!==1||ramp){ramp=false;setSpeed(1);job.was=bpmNow();}{const b=part.bpm||(takes[part.id]||{}).bpm;if(b)setTempo(b);}show('take');drawTake();$('tkBox').scrollTop=0;
}
function drawTake(){
  const part=job.part,box=$('tkIn'),wide=fits(box),q=song.seq.findIndex(x=>x.id===part.id),sec=q<0?null:secOf(q),bars=(written(part)||chordWords(part.chords)).map(b=>barsOf(b)[0].map(c=>c.name));
  job.bars=bars;job.els=[];const n=sec?sheet.sections.indexOf(sec):-1,items=sheet.items.filter(it=>n>=0&&it.sec===n&&it.t!=='sec').map(it=>({...it}));
  const at=sec?ChordSheet.match(bars.flat(),sec.slots):[],lines=new Map(sheet.items.filter(it=>n>=0&&it.sec===n&&it.t!=='sec').map((it,k)=>[sheet.items.indexOf(it),items[k]]));let k=0;
  const rows=items.map(it=>it.els1=it.t==='gap'?el('div',{className:'gap'}):it.t==='tab'?el('div',{className:'tab',textContent:it.text}):lineEl(it,wide));
  if(items.some(it=>it.t==='line'))box.replaceChildren(el('div',{className:'sec'},el('span',{textContent:sec.title||part.name})),...rows);
  else{const it={words:'',chords:bars.map((b,i)=>({text:b.join(','),at:i*4}))};rows.length=0;rows.push(lineEl(it,wide));box.replaceChildren(el('div',{className:'sec'},el('span',{textContent:part.name||'Part'})),...rows);job.cells=bars.flatMap((b,i)=>b.map(()=>({line:rows[0],node:it.els[i]})));}
  if(!job.cells||items.some(it=>it.t==='line'))job.cells=bars.flat().map(()=>{const s=sec.slots[at[k++]],it=s&&lines.get(s.line);return it?{line:it.els1,node:it.els&&it.els[s.i]}:null;});
  $('tkPer').hidden=!part.src||!!part.typed;$('tkPer').replaceChildren(...[[0.5,'Chord = half bar'],[1,'Chord = 1 bar'],[2,'Chord = 2 bars']].map(([v,t])=>new Option(t,v)));$('tkPer').value=song.per||1;job.on=undefined;takeTick();
}
function takeTick(){
  if(page!=='take'||!job)return;const st=recPart?loop.state:'off',n=job.bars.length,count=st==='armed'?counting():0,known=!!written(job.part);let say,on=null,big='';
  if(recPart&&st==='off')say='Saving the loop.';
  else if(st==='armed'){big=count?String(count):'';say='Get ready. Play from the first chord.';}
  else if(st==='rec'||st==='closing'){
    const len=P[$('feel').value].n,x=Math.max(0,(ctx.currentTime-(ctx.outputLatency||0)-loop.t0)/loop.six),bar=Math.floor(x/len);big=String(known&&n?bar%n+1:bar+1);say=st==='closing'?'Finishing at the bar line.':known?(bar>=n-1?'Last bar':'Bar '+(bar+1)+' of '+n):'Bar '+(bar+1)+'. Tap Finish when you are done.';
    if(n){const b=bar%n,row=job.bars[b];on=job.cells[job.bars.slice(0,b).reduce((k,y)=>k+y.length,0)+Math.min(row.length-1,Math.floor(x%len/len*row.length))];if(known&&bar>=n)on=null;}
  }else if(job.hear){big=job.ear?String(job.ear):'';say=job.ear?'You play '+job.ear+' BPM. Keep going.':performance.now()-job.hear.from>12000?'No steady beat yet. Play a bit louder, or tap the tempo.':'Listening. Play this part the way you will record it.';}
  else say=job.set?job.set:known?'Counts you in, records '+n+(n===1?' bar':' bars')+', then stops by itself.':'Counts you in. Tap Finish when you are done.';
  put1('tkCount',big);put1('tkSay',job.err||say);put1('tkBpm',String(Math.round(bpmNow())));{const b=Math.round(bpmNow()),x=!!job.heard;put1('tkEar',job.hear?'Stop listening':x?'Play it again':'Play to set BPM');$('tkTap').hidden=x;$('tkHalf').hidden=!x||b<100;$('tkDouble').hidden=!x||b>100;put1('tkHalf','Half: '+Math.round(b/2));put1('tkDouble','Double: '+b*2);}$('tkEar').classList.toggle('sel',!!job.hear);$('tkSet').hidden=!!recPart;
  const go=$('tkGo');put1('tkGo',!recPart?(takes[job.part.id]?'Record again':'Record'):st==='armed'?'Cancel':'Finish');go.disabled=!!recPart&&(st==='off'||st==='closing');
  if(on!==job.on){const was=job.on;if(was){was.line.classList.remove('on');if(was.node)was.node.classList.remove('on');}job.on=on;
    if(on){on.line.classList.add('on');if(on.node)on.node.classList.add('on');if(!was||was.line!==on.line){const w=$('tkBox');w.scrollTo({top:Math.max(0,on.line.offsetTop-w.clientHeight*0.28),behavior:'smooth'});}}}
}
setInterval(takeTick,40);
$('tkGo').onclick=async()=>{
  if(!job)return;if(!recPart){job.err=job.set='';job.hear=null;await recordPart(job.part);if(!recPart)job.err='Could not open the microphone. Allow it for this page and try again.';takeTick();return;}
  if(loop.state==='armed'||ctx.currentTime<loop.t0){toggle();takeTick();}else if(loop.state==='rec')pressLoop();
};
// the part's own tempo, set before recording: by hand, by tapping, or by playing until the beat is steady. The count in and the click use it.
function takeBpm(v,how){if(!job||recPart)return;v=Math.min(200,Math.max(50,Math.round(v)));job.part.bpm=v;if(!songTempo())song.bpm=v;setTempo(v);save();store();job.err='';job.hear=null;job.heard=false;job.set=how?how+v+' BPM. Tap Record when you are ready.':'';takeTick();}
$('tkLess').onclick=()=>takeBpm(bpmNow()-1);$('tkMore').onclick=()=>takeBpm(bpmNow()+1);
$('tkHalf').onclick=()=>takeBpm(bpmNow()/2,'Set to ');$('tkDouble').onclick=()=>takeBpm(bpmNow()*2,'Set to ');
let taps3=[];$('tkTap').onclick=()=>{if(!job||recPart)return;const n=performance.now();if(taps3.length&&n-taps3[taps3.length-1]>2000)taps3=[];taps3.push(n);taps3=taps3.slice(-6);if(taps3.length>2)takeBpm(60000*(taps3.length-1)/(n-taps3[0]),'Tapped: ');else{job.hear=null;job.err='';job.set='Keep tapping in time.';takeTick();}};
$('tkEar').onclick=async()=>{
  if(!job||recPart)return;if(job.hear){job.hear=null;takeTick();return;}
  const mine=job;job.err=job.set='';if(!ctx||!stream||!tape){job.set='Turning on the sound.';takeTick();await $('on').onclick();}
  if(job!==mine)return;job.set='';if(!stream||!tape){job.err='Could not open the microphone. Allow it for this page and try again.';takeTick();return;}
  job.ear=0;job.heard=false;job.hear={from:performance.now(),at:ctx.currentTime,got:[]};takeTick();
};
function takeEar(){
  if(page!=='take'||!job||!job.hear||recPart)return;const h=job.hear,late=delay(),p=P[soundOf(job.part).feel];
  // the BPM left over from before says nothing about what you mean now: only the song's own tempo counts, and only when your playing agrees with it
  const mine=onsets.filter(o=>o.t>h.at).slice(-120).map(o=>({t:o.t-late,level:o.level,rise:o.rise})),read1=near=>tempoFrom(mine,ctx.currentTime,near,beatLen(),(p.swing||0)>0.5),own=song.tempo?read1(song.tempo):null;
  const est=own&&own.raw>=0.4&&Math.abs(Math.log2(own.bpm/song.tempo))<0.09?own:read1(105);
  if(!est||est.raw<0.4){h.got=[];if(performance.now()-(h.heard||0)>3000)job.ear=0;return;}
  h.heard=performance.now();job.ear=Math.round(est.bpm);h.got.push(est.bpm);h.got=h.got.slice(-5);const l=[...h.got].sort((a,b)=>a-b);
  if(l.length===5&&l[4]/l[0]<1.025){takeBpm(l[2],'Set from your playing: ');job.heard=true;takeTick();}
}
setInterval(takeEar,400);
$('tkPer').onchange=e=>{setPer(+e.target.value);sheet=null;save();sheet=read(song);job.part=song.parts.find(p=>p.id===job.part.id)||job.part;drawTake();};
// leaving in the middle throws the recording away; one that is being saved is kept
function leaveTake(){if(recPart&&loop.state!=='off'&&playing)toggle();if(!recPart)show('song');}
// ---- The band's sound for the whole song, and for each part where it should differ
const TIMES=[['','Normal'],['half','Half time'],['double','Double time']],TIME_IS={half:'The snare lands half as often. Your BPM, bars and chords stay the same.',double:'The snare lands twice as often. Your BPM, bars and chords stay the same.'};
const evenBar=m=>!!P[m.feel]&&P[m.feel].n!==12||/6\/8/.test(m.feel),timeText=m=>evenBar(m)&&m.feelTime?', '+(m.feelTime==='half'?'half time':'double time'):'';
let snd=null; // {part, or null for the whole song}
const VOLS=[['vInt','Intensity'],['vDrums','Drums'],['vBass','Bass'],['vLoop','Your loop'],['vLead','Answer'],['vPad','Strings'],['vOrgan','Organ'],['vSwells','Steel swells'],['vAccordion','Accordion'],['vMoogpad','Moog drone'],['vMachine','String machine'],['vEpkeys','70s piano chords'],['vRhodeskeys','Rhodes chords'],['vTamb','Tambourine'],['vShaker','Shaker'],['vCongas','Congas'],['vGuiro','Guiro']],HELD={organ:'Organ drone',swells:'Pedal steel swells',accordion:'Accordion',moogpad:'Moog drone',machine:'String machine',epkeys:'70s electric piano chords',rhodeskeys:'Rhodes chords',tamb:'Tambourine',shaker:'Shaker',congas:'Congas',guiro:'Guiro (scraper)'},num=(id,v)=>Math.round(v/+$(id).max*10);
// what the knobs say now is the song's sound
function keepSound(){if(playing)return;song.mix=setup();save();}
const soundOf=part=>({...(song.mix||setup()),...(part&&part.mix||{})});
const bpmOf=part=>part&&takes[part.id]?takes[part.id].bpm:part&&part.bpm||songTempo()||Math.round(bpmNow());
function soundText(part){const m=soundOf(part),t=takes[part.id];return (part.mix&&Object.keys(part.mix).length?'Own sound: ':'The song\'s sound: ')+styleParts(m.feel)[0]+timeText(m)+', '+Math.round(bpmOf(part))+' BPM'+(t?' | '+t.bars+'-bar loop':'');}
function soundPage(part){if(playing)toggle();keepSound();snd={part};show('sound');$('pgSound').scrollTop=0;}
function putSound(k,v){
  const part=snd.part,was=soundOf(part).feel;if(part){part.mix={...part.mix,[k]:v};part.own=true;if(String(song.mix[k]===undefined?'':song.mix[k])===String(v))delete part.mix[k];if(!Object.keys(part.mix).length)delete part.mix;}else song.mix={...song.mix,[k]:v};
  if(bus.lead&&v&&(k==='lead'||NEEDS[k]))loadPlayer(k==='lead'?v:k);if(k==='feel')dress(part?song.id+'|'+part.id:song.id,was,v,x=>soundOf(part)[x]||(x==='lead'?'':false),putSound);save();soundNow();
}
// changes are heard at once while it plays
function soundNow(){
  const m=soundOf(snd.part);
  if(playing){for(const x of run.plan){const p=partAt(x.at);if(p){x.mix=p.mix;x.bpm=p.bpm;}}if(base)for(const k of MIX)if(song.mix[k]!==undefined)base[k]=song.mix[k];if(base){base.pad=song.mix.pad;for(const k of LAYERS)base[k]=!!song.mix[k];}run.mine={};const now=run.plan[run.sec];apply(base);if(now)apply(now.mix);run.put=snap();if(now&&!now.take)beAt(bpmOf(partAt(now.at)));}
  else if(!snd.part){apply(m);if(songTempo())beAt(songTempo());}
  drawSound();
}
function putBpm(v){v=Math.min(200,Math.max(50,Math.round(v)));if(!songTempo())song.bpm=Math.round(bpmNow());if(snd.part)snd.part.bpm=v;else song.bpm=v;save();soundNow();}
// every place in the song this part is used can bring the band in on a bar of its own
function entrances(part){
  const at=song.seq.map((q,i)=>i).filter(i=>{const p=partAt(i);return p&&(!part||p===part)&&barsOf(p.chords||'').length;});if(!at.length)return [];
  return [el('h2',{textContent:'When the band comes in'}),...at.map(i=>{const b=el('button',{className:'item in1',onclick:()=>pickEnter(i)},el('span',{textContent:titleOf(i)}),el('small',{textContent:enterText(song.seq[i])}));b.classList.toggle('own',song.seq[i].enter!==undefined);return b;}),el('p',{className:'hint',textContent:'You hear this when you perform the song. Listening on this page always plays the band.'})];
}
function drawSound(){
  const box=$('pgSound'),part=snd.part,m=soundOf(part),own=k=>!!part&&!!part.mix&&part.mix[k]!==undefined,take=part&&takes[part.id],at=box.scrollTop;
  const vol=(id,label,v,less,more,mine,low,high)=>{const a=el('button',{textContent:'\u2212',onclick:less}),b=el('button',{textContent:'+',onclick:more});a.setAttribute('aria-label',label+' '+(low||'down'));b.setAttribute('aria-label',label+' '+(high||'up'));return el('div',{className:'vol'+(mine?' own':''),id:'snd_'+id},el('span',{textContent:label}),a,el('b',{textContent:v}),b);};
  const step=(id,by)=>()=>putSound(id,(Math.min(10,Math.max(0,num(id,m[id]===undefined?$(id).value:m[id])+by))*+$(id).max/10).toFixed(2));
  const pick=(label,opts,v,fn)=>{const x=el('select',{onchange:e=>fn(e.target.value)},...opts.map(([a,b])=>Array.isArray(b)?el('optgroup',{label:a},...b.map(n=>new Option(styleParts(n)[0],n))):new Option(b,a)));x.value=v;x.setAttribute('aria-label',label);return el('label',{className:'item'},label,x);};
  const bpm=take?el('div',{className:'vol'},el('span',{},'BPM ',el('small',{textContent:'set by your loop'})),el('b',{textContent:Math.round(take.bpm)})):vol('bpm','BPM',Math.round(bpmOf(part)),()=>putBpm(bpmOf(part)-1),()=>putBpm(bpmOf(part)+1),!!part&&!!part.bpm,'slower','faster');
  const on={checked:!!m.pad,type:'checkbox',onchange:e=>putSound('pad',e.target.checked)},mine=!!part&&(!!part.mix||(!!part.bpm&&!take));
  box.replaceChildren(el('button',{id:'sndGo',className:'sel',textContent:playing?'Stop':part?'Hear '+(part.name||'this part'):'Hear the song',onclick:hearSound}),
    el('p',{textContent:part?'A dot marks what is different from the rest of the song.':'Every part uses this, except where you give a part its own sound.'}),
    bpm,...(take?[]:[el('div',{className:'row2'},el('button',{id:'sndTap',textContent:'Tap tempo',onclick:tapSound}),el('button',{id:'sndEar',textContent:'',onclick:()=>{if(!ctx||!stream)$('on').onclick();else if(snd.ear)putBpm(snd.ear);}}))]),
    ...(!part&&canBand()?[el('label',{className:'item'},'Play the band when I perform',el('input',{type:'checkbox',id:'sndBand',checked:bandOn(),onchange:e=>setBand(e.target.checked)}))]:[]),
    ...(part?entrances(part):[]),
    pick('Style',byGenre,m.feel,v=>putSound('feel',v)),
    ...(evenBar(m)?[pick('Time',TIMES,m.feelTime||'',v=>putSound('feelTime',v))]:[]),...(evenBar(m)&&m.feelTime?[el('p',{className:'hint',textContent:TIME_IS[m.feelTime]})]:[]),
    ...VOLS.filter(([id])=>(id!=='vLoop'||!part||take)&&!LAYERS.some(k=>k!=='organ'&&volOf(k)===id&&!m[k])).map(([id,label])=>vol(id,label,num(id,m[id]===undefined?$(id).value:m[id]),step(id,-1),step(id,1),own(id))),
    pick('Answer instrument',[...$('lead').options].map(o=>[o.value,o.textContent]),m.lead,v=>putSound('lead',v)),el('label',{className:'item'},'Strings pad',el('input',on)),...LAYERS.map(k=>el('label',{className:'item'},HELD[k],el('input',{checked:!!m[k],id:'snd'+k[0].toUpperCase()+k.slice(1),type:'checkbox',onchange:e=>putSound(k,e.target.checked)}))),...(part?[]:entrances(null)),
    ...(mine?[el('div',{className:'row2'},el('button',{textContent:'Same as the song',onclick:()=>{delete part.mix;if(!take)delete part.bpm;save();soundNow();}}),el('button',{textContent:'Use for every part',onclick:()=>{song.mix={...song.mix,...part.mix};for(const p of song.parts)delete p.mix;save();if(!playing)apply(song.mix);soundNow();}}))]:[]));
  box.scrollTop=at;earTick();
}
function hearSound(){
  if(playing){toggle();drawSound();return;}
  (async()=>{if(!ctx||!stream){await $('on').onclick();if(!stream){$('sndGo').textContent='Could not open the microphone';return;}}await(ready||(ready=loadTakes()));if(!snd)return;
    practice=null;cue=null;if(snd.part){const n=song.seq.findIndex(x=>x.id===snd.part.id);if(n<0||!barsOf(snd.part.chords).length){$('sndGo').textContent='This part is not in the song yet';return;}practice=n;}
    toggle();practice=null;if(playing&&!run.plan[run.sec].take){beAt(bpmOf(partAt(run.plan[run.sec].at)));}drawSound();})();
}
let taps2=[];
function tapSound(){const n=performance.now();if(taps2.length&&n-taps2[taps2.length-1]>2000)taps2=[];taps2.push(n);taps2=taps2.slice(-6);if(taps2.length>2)putBpm(60000*(taps2.length-1)/(n-taps2[0]));}
// the tempo of what you are playing right now, to take over with one tap
function earTick(){
  if(page!=='sound'||!snd)return;const b=$('sndEar');if(playing!==snd.was){snd.was=playing;drawSound();return;}if(!b)return;
  let est=null;if(ctx&&stream&&!playing){const late=delay(),p=P[soundOf(snd.part).feel];est=tempoFrom(onsets.slice(-120).map(o=>({t:o.t-late,level:o.level,rise:o.rise})),ctx.currentTime,bpmOf(snd.part),beatLen(),(p.swing||0)>0.5);}
  if(est&&est.raw>=0.4){snd.ear=Math.round(est.bpm);snd.heard=performance.now();}else if(!(performance.now()-snd.heard<6000))snd.ear=0;
  put1('sndEar',snd.ear?'You play '+snd.ear+': use it':playing?'Stop to read your BPM':!ctx||!stream?'Hear my BPM':'Play to read your BPM');b.disabled=!snd.ear&&!!ctx&&!!stream;
}
setInterval(earTick,400);
$('sSound').onclick=()=>soundPage(null);
// ---- Adding and editing a song: the scroller's form, with the same fields in the same order
let editing=null,from1='set',leave1=()=>{};
const CAPOS=[[0,'No capo'],...Array.from({length:12},(_,i)=>[i+1,'Capo '+(i+1)]),[-1,'Tuned down a half step'],[-2,'Tuned down a whole step']];
const readLen=t=>{const m=/^(\d{1,3}):([0-5]?\d)$/.exec(t.trim());return m?m[1]*60+ +m[2]:/^\d{1,3}$/.test(t.trim())?t*60:0;};
const isForced=l=>/^\s*~/.test(l);
function paste(s){
  if(page!=='paste')from1=page;editing=s;
  const f={},box=(k,label,hint,more)=>{f[k]=el('input',{placeholder:hint,autocomplete:'off',...more});return el('label',{},el('span',{textContent:label}),f[k]);},pick=(k,label,opts)=>{f[k]=el('select',{},...opts.map(([v,t])=>new Option(t,v)));return el('label',{},el('span',{textContent:label}),f[k]);};
  const row=(...k)=>el('div',{className:'row2'},...k),num={inputMode:'numeric'},text=f.text=el('textarea',{placeholder:'Paste chords and lyrics here',spellcheck:false});text.setAttribute('aria-label','Chords and lyrics');text.setAttribute('autocapitalize','off');text.setAttribute('autocorrect','off');
  const top=[box('title','Song title','Song title',{maxLength:200}),row(pick('capo','Capo',CAPOS),box('key','Key','Key',{maxLength:8}),box('len','Length','m:ss')),row(box('tempo','Tempo','BPM',num),pick('energy','Energy',[[0,'Not set'],[1,'1 calm'],[2,'2'],[3,'3'],[4,'4'],[5,'5 high']])),
    box('artist','Artist','Artist',{maxLength:60}),row(box('genre','Genre','Genre',{maxLength:40}),box('mood','Mood','Mood',{maxLength:40})),box('note','Note','Tuning, reminder',{maxLength:200})];
  const now={title:s&&s.title,capo:s&&s.capo||0,key:s&&s.key,len:s&&s.len?clock(s.len):'',tempo:s&&(s.bpm||s.tempo)?Math.round(s.bpm||s.tempo):'',energy:s&&s.energy||0,artist:s&&s.artist,genre:s&&s.genre,mood:s&&s.mood,note:s&&s.note,text:s&&s.text};
  for(const k in f)f[k].value=now[k]||(f[k].tagName==='SELECT'?0:'');const was={};for(const k in f)was[k]=f[k].value;
  const bad=el('p',{});bad.setAttribute('role','alert');
  // a pasted sheet often says its capo and tempo itself
  const fromSheet=()=>{if(s||!text.value.trim())return;const x=ChordSheet.parse(text.value);if(x.capo&&f.capo.value===was.capo)f.capo.value=x.capo;if(x.bpm&&!f.tempo.value)f.tempo.value=x.bpm;};text.onchange=fromSheet;
  const value=k=>{const v=f[k].value,n=parseInt(v,10);return k==='text'?ChordSheet.cleanText(v):k==='capo'||k==='energy'?+v||0:k==='len'?readLen(v):k==='tempo'?(n>=40&&n<=240?n:0):k==='title'?v.trim()||'Untitled':v.trim();};
  const keepIt=parts=>{
    if(!s){if(!parts&&!text.value.trim()){bad.textContent='Paste a chord sheet first, or build the song from parts.';text.focus();return null;}
      const n={id:'fb'+newId()};for(const k of FIELDS)n[k]=value(k);Object.assign(n,{on:true,parts:null,seq:null});if(parts){n.parts=[{id:newId(),name:'Verse',chords:'',style:''}];n.seq=[{id:n.parts[0].id,reps:1}];n.title=f.title.value.trim()||'New song';}lib.songs.push(n);return n;}
    const mine=new Set(s.mine||[]);let words=false;
    for(const k in f)if(f[k].value!==was[k]){mine.add(k);s[k]=value(k);if(k==='tempo')s.bpm=0;if(k==='text')words=true;} // only what you changed stops following the scroller
    s.mine=[...mine];if(words)build(s);return s;};
  const done=()=>{const n=keepIt();if(n)openSong(n);};leave1=()=>{if(playing&&from1==='words')toggle();show(from1);};
  const mark=()=>{const v=text.value,a=text.selectionStart,b=text.selectionEnd,st=v.lastIndexOf('\n',a-1)+1;let en=v.indexOf('\n',b>a?b-1:b);if(en<0)en=v.length;const ls=v.slice(st,en).split('\n'),real=ls.filter(l=>l.trim()),all=real.length&&real.every(isForced);
    const out=ls.map(l=>!l.trim()?l:all?l.replace(/^(\s*)~\s?/,'$1'):isForced(l)?l:'~ '+l).join('\n');text.value=v.slice(0,st)+out+v.slice(en);text.focus();text.setSelectionRange(st,st+out.length);};
  const clip=async()=>{try{text.value=ChordSheet.cleanText(await navigator.clipboard.readText());fromSheet();}catch(e){text.focus();}};
  const inSets=s?setsOf(s).map(t=>t.name):[],btn=(t,fn,c)=>el('button',{textContent:t,onclick:fn,className:c||''}),chords=btn('Chords',mark);chords.setAttribute('aria-label','Mark selected lines as chords');chords.onpointerdown=e=>e.preventDefault(); // keeps the lines selected
  $('pgPaste').replaceChildren(...(s?[btn('Parts, loops and band sound',()=>openSong(keepIt(),'song'),'wide1')]:[el('p',{textContent:'Paste a chord sheet with chords above the lyrics. From Ultimate Guitar: open the song, select the text, copy, then tap Paste here.'})]),
    ...top,el('p',{textContent:'Chords not showing up as chords? Tap in the line (or select several), then tap Chords.'}),text,bad,
    ...(s?[...(s.live?[el('p',{textContent:'Changes here stay in this app. The scroller keeps its own copy.'})]:[]),btn('Delete song',()=>ask('Delete \u201c'+(s.title||'Untitled')+'\u201d?','Its chords, lyrics and recorded loops will be deleted'+(inSets.length?', and it will be removed from '+inSets.join(', '):'')+'.'+(s.live?' The scroller keeps its own copy of the song.':' This cannot be undone.'),'Delete song','Keep song',()=>drop(s)),'wide1')]
      :[btn('Build it from parts instead',()=>openSong(keepIt(true),'song'),'wide1')]),
    el('div',{className:'formBar'},btn('Cancel',()=>leave1()),chords,btn('Paste',clip),btn('Save',done,'sel')));
  $('pgPaste').scrollTop=0;show('paste');
}
async function drop(s){
  if(playing)toggle();const wasOpen=s===song;lib.songs=lib.songs.filter(x=>x!==s);lib.lost=[...(lib.lost||[]),s.id];for(const t of lib.sets)t.ids=t.ids.filter(i=>i!==s.id);
  for(const p of s.parts||[]){delete takes[p.id];try{await db('readwrite',o=>o.delete('take_'+p.id));}catch(e){}}
  const to=from1==='sets'||listPage()==='sets'&&from1!=='set'?'sets':'set',n=wasOpen&&listed()[0];
  if(n)openSong(n,to);else{if(wasOpen){song={on:false,parts:[],seq:[]};localStorage.removeItem('sideman.song');}store();show(to);}
}
// what the Song page adds above the parts
function fields(){
  const pick=(label,opts,value,fn)=>{const s=el('select',{onchange:e=>{fn(+e.target.value);store();drawSong();fields();}},...opts.map(([v,t])=>new Option(t,v)));s.value=value;return el('label',{className:'item'},label,s);};
  $('sFields').replaceChildren(...(song.text?[pick('Each chord lasts',[[0.5,'Half a bar'],[1,'1 bar'],[2,'2 bars']],song.per||1,v=>{if(playing)toggle();setPer(v);sheet=null;save();})]:[]));
}
$('sBack').onclick=()=>page==='sound'?show('song'):page==='take'?leaveTake():page==='sets'?setPage(setView==='pick'?'detail':'list'):page==='paste'?leave1():show(['teach','sounds'].includes(page)?'setup':'words');$('sStop').onclick=()=>{if(playing)toggle();};
const topBar=()=>{$('sBack').hidden=['home','set','setup'].includes(page)||(page==='sets'&&setView==='list');$('sTitle').textContent={home:'Playing',set:'Songs',sets:setView==='pick'?'Add songs':setView==='detail'?'Set list':'Set lists',setup:'Setup',teach:'Teach the bass',sounds:'Your own sounds',song:song.title||'My song',sound:snd&&snd.part?'Sound: '+(snd.part.name||'part'):'Band sound',take:'Record '+(job&&job.part.name||'loop')}[page]||(editing?'Edit song':'New song');};
$('sText').onclick=()=>{if(!song.id)Songs.keep();paste(song);};
let sheetSide=false;const side=()=>{if(!playing)sheetSide=['words','song','set','sets','paste','home','sound'].includes(page);};
// ---- Live: only the words, with the scroller's bars. The pedal comes up when you ask for it, to work on a song.
let training=false,ran=false,calm=0,woke=false;
const pedalBox=document.querySelector('.pedal').classList,isLive=()=>page==='words'&&!training,icon=p=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
const ICON={play:icon('<path d="M7 4l12 8-12 8z"/>'),stop:icon('<rect x="6" y="6" width="12" height="12" rx="2"/>'),lock:icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),open:icon('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-1.9"/>')};
function train(on){
  if(on===training)return;training=on;
  if(!on){if(practice!==null){practice=null;cue=null;run.rep=false;makeTrail();showPractice();}if(speed!==1||ramp){ramp=false;setSpeed(1);}} // live is the whole song at its own speed
  if(!on){if(!playing)keepSound();else if(base&&songActive()){myChanges();song.mix={...base,...run.mine,when:$('when').value,key:$('key').value};save();}} // what you set beside the sheet stays with the song
  view();voiceCheck();tools();liveBar();refit();
}
function unlock(){if(pedalBox.contains('locked')){pedalBox.remove('locked');liveBar();}}
// while a song runs the bars fade out; any touch brings them back for a few seconds
function wake(){clearTimeout(calm);pedalBox.remove('calm');if(isLive()&&playing)calm=setTimeout(()=>{if(!isLive()||!playing)return;if(!$('lvPop').hidden)return wake();pedalBox.add('calm');},4000);}
function liveBar(){
  bandBar();
  const l=listed(),i=l.indexOf(song);$('lvPlay').innerHTML=playing||readying?ICON.stop:ICON.play;$('lvPlay').setAttribute('aria-label',playing||readying?'Stop':'Start');
  $('lvMode').hidden=$('lvPrev').hidden=$('lvEdit').hidden=playing;$('lvLock').hidden=!playing;const shut=pedalBox.contains('locked');$('lvLock').innerHTML=shut?ICON.lock:ICON.open;$('lvLock').setAttribute('aria-label',shut?'Unlock the screen':'Lock the screen');
  $('lvPrev').disabled=i<1;$('lvNext').disabled=i<0||i>=l.length-1;$('lvOn').classList.toggle('on',playing);$('lvTitle').textContent=song.title||'My song';$('lvCapo').textContent=capoText(song);$('lvPos').textContent=setNow()&&i>=0&&inSet().includes(song)?(i+1)+' / '+l.length:'';if(playing)$('lvPop').hidden=true;wake();
}
function nowSec(){if(!sheet||!sheet.sections.length)return '';const on=box1(),n=on?sheet.els.indexOf(on):-1,it=n>=0&&sheet.items[n],s=it&&it.sec>=0?it.sec:0,q=sheet.items.find(x=>x.t==='sec'&&x.sec===s);return q?q.text:'';}
const seg=(t,on,fn)=>el('button',{className:'seg'+(on?' sel':''),textContent:t,onclick:fn});
let bandOff=false;try{bandOff=localStorage.getItem('sideman.bandOff')==='1';}catch(e){}
// a song has no band until a loop has been recorded for one of its parts, unless you choose for the song yourself
const hasLoop=()=>song.parts.some(p=>takes[p.id]||p.loop),bandOn=()=>song.band===undefined?hasLoop()&&!bandOff:!!song.band,canBand=()=>song.parts.some(p=>barsOf(p.chords||'').length);
const quiet=()=>isLive()?!bandOn():!!recPart?!hasLoop():sheetSide&&page!=='sound'&&!hasLoop()&&!song.band;
function setBand(on){song.band=on;if(on)song.on=true;save();store();setLevels1();bandBar();tools();}
const setLevels1=()=>{if(ctx)setLevels();};
function bandBar(){
  const box=$('lvBand'),on=bandOn();box.hidden=playing||!canBand();if(box.hidden)return;
  if(!box.firstChild)box.append(...[['Words only',false],['With band',true]].map(([t,v])=>seg(t,false,()=>setBand(v))));
  [...box.children].forEach((b,i)=>{b.classList.toggle('sel',!!i===on);b.setAttribute('aria-pressed',!!i===on);});
}
const HELP={voice:'Listens to you sing and follows the words.',guitar:'Listens to your guitar and follows the chords.',band:'The sheet moves with the band.',scroll:'Moves at a steady speed. It does not listen.'},FOLLOW={voice:'Voice',guitar:'Chords',band:'Band',scroll:'Scroll'};
function modePop(){
  tools();const pop=$('lvPop'),now=mode(),pick=v=>{$('wMode').value=v;$('wMode').onchange({target:$('wMode')});modePop();};
  pop.dataset.is='mode';pop.replaceChildren(el('h3',{textContent:'Follow by'}),el('div',{},...[...$('wMode').options].map(o=>o.value).sort((a,b)=>'vgbs'.indexOf(a[0])-'vgbs'.indexOf(b[0])).map(v=>seg(FOLLOW[v],v===now,()=>pick(v)))),el('p',{textContent:HELP[now]}),
    ...(now==='scroll'?[el('h3',{textContent:'Speed'}),el('div',{},...[1,2,3,4,5].map(n=>seg(String(n),(song.scroll||2)===n,()=>{song.scroll=n;store();modePop();})))]:[]),
    el('h3',{textContent:'Word size'}),el('div',{},seg('A\u2212',false,()=>size(-1)),seg('A+',false,()=>size(1))));pop.hidden=false;
}
function jumpPop(){
  const pop=$('lvPop'),secs=sheet?sheet.items.map((it,n)=>({it,n})).filter(x=>x.it.t==='sec'):[];pop.dataset.is='jump';
  pop.replaceChildren(el('h3',{textContent:'Jump to a section'}),...secs.map(({it,n})=>seg(it.text,false,()=>{pop.hidden=true;const e=sheet.els[n];touched=-9999;const w=$('wBox');w.scrollTo({top:Math.max(0,e.offsetTop-64),behavior:'smooth'});if(sheet.sections[it.sec]&&sheet.sections[it.sec].slots.length)startAt(sheet.sections[it.sec].slots[0].line);else{const k=lyric.findIndex(l=>l.item>n);if(mode()==='voice'&&k>=0)startAt(lyric[k].item);}})),...(setNow()&&!playing?[el('h3',{textContent:setNow().name}),...inSet().map((s,i)=>seg((i+1)+'. '+s.title,s===song,()=>openSong(s)))]:[]));pop.hidden=false;
}
const togglePop=(is,fn)=>()=>{if(!$('lvPop').hidden&&$('lvPop').dataset.is===is)$('lvPop').hidden=true;else fn();};
$('lvMode').onclick=togglePop('mode',modePop);$('lvSec').onclick=togglePop('jump',jumpPop);
$('lvHome').onclick=()=>show(listPage());$('lvEdit').onclick=()=>{Songs.keep();paste(song);};$('lvPedal').onclick=()=>{open1=true;train(true);};$('wLive').onclick=()=>train(false);
const step1=d=>{const l=listed(),s=l[l.indexOf(song)+d];if(s)openSong(s);};$('lvPrev').onclick=()=>step1(-1);$('lvNext').onclick=()=>step1(1);
$('lvLock').onclick=()=>{pedalBox.toggle('locked');liveBar();};
$('lvPlay').onclick=async()=>{
  if(readying){readying=false;liveBar();return;} // tapped again while getting ready: never mind
  if(!ctx||!stream){say('Turning on the sound');await $('on').onclick();if(!stream){say('Could not open the microphone. Allow it for this page and try again.');return;}}
  if(!playing)keepSound(); // the song keeps the sound you play it with
  if(!playing)await(ready||(ready=loadTakes())); // the loops have to be there before the song is laid out
  if(!playing&&!quiet()&&!await getReady())return;
  toggle();ran=playing;voiceCheck();liveBar();
};
document.addEventListener('pointerdown',e=>{if(!isLive())return;woke=pedalBox.contains('calm');wake();const p=$('lvPop');if(!p.hidden&&!p.contains(e.target)&&!$('lvMode').contains(e.target)&&!$('lvSec').contains(e.target))p.hidden=true;},true);
// a tap where a hidden bar is only brings the bar back
document.addEventListener('click',e=>{if(woke&&isLive()&&['lvTop','lvBar'].some(id=>{const r=$(id).getBoundingClientRect();return r.height&&e.clientY>=r.top&&e.clientY<=r.bottom;})){e.stopPropagation();e.preventDefault();}woke=false;},true);
window.Songs={ask,titleOf,beat(at){pos1=at;progress();},keepSound,soundPage,soundText,written,takePage,hush:quiet,waits:()=>quiet()&&isLive()&&mode()==='voice',live:isLive,train,say,mark,onSheet:()=>sheetSide,
  hold:()=>speed!==1||!!ramp||page==='sound'||page==='take',tempoFor,drawer:()=>open1,deaf:()=>wantVoice,
  micOpen(){if(wantVoice&&stream)stream.getTracks().forEach(t=>t.stop());},
  fakeVoice(x){SR=x;}, // for tests
  // the TAP switch on stage
  tapped(){if(page!=='words'||!sheet||!hasChords())return false;const live=songActive()&&playing&&run.plan[run.sec],q=live?live.at:cue?cue.q:practice;if(q===null||q===undefined)return false;tapSeq(q);return true;},
  // called whenever the song builder saves: a song made there joins the list
  keep(){if(!song.id){song.id='fb'+newId();song.title='My song';}if(!lib.songs.includes(song))lib.songs.push(song);store();},
  // the Song button goes to the open song, and from there to the list
  tab(){show(['words','song','paste','set'].includes(page)||!lib.songs.includes(song)?'set':'words');},
  shown(to){if(snd&&to!=='sound'){if(playing)toggle();snd=null;if(songTempo())beAt(songTempo());}if(job&&to!=='take'){setTempo(job.was);job=null;sheet=null;}page=to;side();topBar();if(to!=='words')roll=0;if(to==='set'){sync();drawSet();}else if(to==='sets'){sync();drawSets();}else if(to==='home'){sync();drawHome();}else if(to==='song')fields();else if(to==='sound')drawSound();else if(to==='words'){if(!sheet||sheet!==read(song)||!sheet.els)drawWords();else{makeTrail();showPractice();tools();}awake();}voiceCheck();liveBar();$('lvPop').hidden=true;if(to==='words')setTimeout(refit);},
  starting(){if(!sheet&&lib.songs.includes(song))drawWords();if(ramp)setSpeed(0.7);const x=place();if(x)Object.assign(run,x);if(run.plan[run.sec])tempoFor(run.plan[run.sec]);cue=null;touched=-9999;sungAt=0;pos1=null;light1(null);},
  // the part has come round again
  again(){if(singer&&practice!==null&&run.rep){const n=lyric.findIndex(l=>seqOf(sheet.items[l.item].sec)===practice);if(n>=0){singer.goTo(n-1);voiceAt=-1;}}if(ramp&&run.rep&&speed<1){setSpeed(Math.min(1,Math.round((speed+0.05)*100)/100));later(next,()=>say(speed<1?'Faster: '+Math.round(speed*100)+'%':'Full speed'));}},
  stopped(){side();pos1=null;progress();track.was='';sungAt=0;if(singer&&practice===null){singer.goTo(-1);voiceAt=-1;}if(!song.on)track.k=-1;tools();}};
const mineBefore=!!localStorage.getItem('sideman.song'),nowId=get(NOW);sync();setId=get('sideman.setId')||'';
const open0=lib.songs.find(s=>s.id===nowId);if(open0)openSong(open0,null);else if(mineBefore)Songs.keep();show('home');
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
})();
