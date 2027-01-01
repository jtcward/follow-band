// Reads a chord sheet: which lines are chords, words, tab or headings, and which chords each part of the song uses.
// No screen or audio code. Test: node test/chord-sheet-test.js
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.ChordSheet=make();})(this,function(){
// ---- The line reader below is the one from Jonah's Sing-Along Scroller, so both apps see a sheet the same way.
var CH=/^[A-G][#b]?(?:maj|Maj|min|mi|ma|m|M|dim|aug|°|ø|Δ|-(?=\d)|o(?=7))?(?:sus|add|alt|maj|Maj|dim|aug|M(?=\d)|(?:omit|no)(?=\d)|\+|[#b\-]?\d{1,2}(?!\d)|\([^()]*\))*(?:\/\d{1,2})?(?:\/[A-G][#b]?)?$/;
var MK=/^(x\d+|\||-|N[.\/]?C\.?|\/|%)$/i;
var MK2=/^[(\[|]*(?:[x×]\d+|\d+[x×]|N[.\/]?C\.?)[)\]|.,]*$|^[|\/%\-–—:.*,~×>→•·‖]+$/i;
/* no chord: a rest that takes up its place in the bars like any chord */
var NC=/^[(\[|:*]*N[.\/]?C\.?[)\]|:*,.]*$/i;
/* the chords written in one word: "G", "(G)", "|G|", "G*", "G-D-Em"; null if it is not chords */
function chordsIn(t){
  if(CH.test(t))return [t];
  var u=t.replace(/^[(\[{<|:.*,~\/]+/,'').replace(/[)\]}>|:.*,;~…\-–—\/]+$/,'');
  if(CH.test(u))return [u];
  if(CH.test(u+')'))return [u+')'];
  var p=u.split(/[\-–—>→,|~:.…]+/);
  return p.length>1&&p.every(function(x){return CH.test(x)})?p:null;
}
function up1(t){return t.replace(/[a-g]/i,function(c){return c.toUpperCase()})}
/* drop notes to the player, such as "(let ring)" or "x 2", but keep "(G  D)" */
function noNotes(s){
  return s.replace(/(^|\s)\(([^()]*)\)(?=[\s*.,|]|$)/g,function(a,b,c){return c.trim().split(/\s+/).every(function(t){return chordsIn(t)||MK2.test(t)})?a:b})
    .replace(/(^|\s)(?:[x×]\s+\d{1,2}|\d{1,2}\s+(?:[x×]|times))(?=\s|$)/gi,'$1');
}
function lineChords(s){var r=[];noNotes(s).trim().split(/\s+/).forEach(function(t){var c=chordsIn(t)||chordsIn(up1(t));if(c)r=r.concat(c)});return r}
function isChordLine(s){
  var t=s.trim().split(/\s+/).filter(Boolean);if(!t.length)return false;
  if(t.filter(function(x){return CH.test(x)||MK.test(x)}).length/t.length>=0.8)return true;
  t=noNotes(s).trim().split(/\s+/).filter(Boolean);if(!t.length)return false;
  var c=0,mk=0,low={},all=true;
  t.forEach(function(x){if(chordsIn(x))c++;else if(MK2.test(x))mk++;var l=chordsIn(up1(x));if(l)low[l[0]]=1;else if(!MK2.test(x))all=false});
  if(c&&(c+mk)/t.length>=0.8)return true;
  var wide=/\S\s{3,}\S/.test(s.trim());
  if(c>=2&&c/t.length>=0.5&&wide)return true; /* spaced out like chords, with an odd word among them */
  return all&&Object.keys(low).length>=2&&/\S\s{2,}\S|\|/.test(s.trim()); /* am  f  c  g */
}
function isTab(s){return !/^\s*[A-G](\s+-)+\s*$/.test(s)&&/^\s*[A-Ga-g]?[|:]?[-0-9hpbrx\/\\~^()|\s.]{8,}$/.test(s)&&(s.match(/-/g)||[]).length>=3}
function isSec(s){return /^\s*\[[^\]]+\]\s*$/.test(s)||/^\s*(intro|verse|chorus|pre-?chorus|bridge|outro|solo|interlude)\b[^a-z]{0,12}\d*\s*:?\s*$/i.test(s)}
function forced(s){return /^\s*~/.test(s)}
function unf(s){return s.replace(/^(\s*)~\s?/,'$1')}
function classify(s){if(!s.trim())return 'blank';if(forced(s))return 'chord';if(isSec(s))return 'sec';if(isTab(s))return 'tab';if(isChordLine(s))return 'chord';return 'lyric'}
/* remove page markers left behind when copying from a PDF */
function cleanText(t){
  t=String(t||'').replace(/\r/g,'').replace(/\f/g,'\n');
  var out=[];
  t.split('\n').forEach(function(line){
    var s=line.trim();
    if(/^[\[(\-–—\s]*(page|pg\.?|p\.)\s*\d{1,3}\s*(\/|of|\\)\s*\d{1,3}[\])\-–—\s]*$/i.test(s))return;
    if(/^[\[(\-–—\s]*(page|pg\.?)\s*\d{1,3}[\])\-–—\s]*$/i.test(s))return;
    if(/^\d{1,2}\s*\/\s*\d{1,2}$/.test(s))return;
    if(/^[\-–—]\s*\d{1,3}\s*[\-–—]$/.test(s))return;
    out.push(line.replace(/\s*[\[(]?\b(?:page|pg\.?)\s*\d{1,3}\s*(?:\/|of)\s*\d{1,3}[\])]?\s*$/i,''));
  });
  return out.join('\n').replace(/\n{4,}/g,'\n\n\n');
}

/* ---------- pasted sheets: put every common layout into "chords on their own line above the lyric" ----------
   The saved text is never changed. This runs each time a song is read, so older songs benefit too. */
var SECN='(?:intro|verse|chorus|pre-?chorus|bridge|outro|solo|interlude|instrumental|refrain|hook|riff|tag|coda|ending|turnaround|break|vamp)';
var LABEL=new RegExp('^(\\s*)(\\[[^\\[\\]]+\\]:?|'+SECN+'\\s*\\d*\\s*:)(\\s*)(\\S.*)$','i');
var LABEL2=new RegExp('^(\\s*)('+SECN+'(?:\\s+\\d+)?)(\\s+)(\\S.*)$','i');
var BR=/\[([^\[\]]+)\]/g;
function brChord(x){return CH.test(x.trim())||NC.test(x.trim())}
function tabStops(l){if(l.indexOf('\t')<0)return l;var o='';for(var i=0;i<l.length;i++){if(l[i]==='\t'){do o+=' ';while(o.length%8)}else o+=l[i]}return o}
function splitLabel(l){
  if(forced(l))return null;
  var m=LABEL.exec(l),loose=false;if(!m){m=LABEL2.exec(l);loose=true}
  if(!m||/\[/.test(m[4])||!isChordLine(m[4]))return null;
  var n=lineChords(m[4]).length+m[4].split(/\s+/).filter(function(x){return NC.test(x)}).length;if(n<(loose?2:1))return null;
  var nm=m[2].replace(/:$/,'').trim();if(/^\[/.test(nm)&&brChord(nm.slice(1,-1))&&nm.length>3)return null;
  return [isSec(nm)?nm:'['+nm+']',new Array(m[1].length+m[2].length+m[3].length+1).join(' ')+m[4]];
}
/* "[G]Amazing [C]grace" becomes a chord line and a lyric line */
function inlineChords(l){
  var rest=l.replace(BR,function(a,x){return brChord(x)?'':a});
  if(rest===l)return [l];
  if(!rest.trim()||isChordLine(rest))return [l.replace(BR,function(a,x){return brChord(x)?x+'  ':a}).replace(/\s+$/,'')];
  var ch='',ly='',last=0,m;BR.lastIndex=0;
  while((m=BR.exec(l))){
    if(!brChord(m[1]))continue;
    ly+=l.slice(last,m.index);last=m.index+m[0].length;
    var at=ch?ch.length+1:0;
    if(at>ly.length&&(!ly||/\s$/.test(ly)))while(ly.length<at)ly+=' ';
    while(ch.length<Math.max(at,ly.length))ch+=' ';
    ch+=m[1].trim();
  }
  return [ch,(ly+l.slice(last)).replace(/\s+$/,'')];
}
function songLines(text){
  var t=cleanText(text).replace(/\[\/?(ch|tab)\]/gi,'').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g,'').replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g,' ')
    .replace(/♯/g,'#').replace(/♭/g,'b').replace(/[\u2028\u2029]/g,'\n').replace(/(^|\s)N\. C\.(?=\s|$)/gim,'$1N.C. ');
  if(t.normalize)t=t.normalize('NFC');
  var ls=t.split('\n').map(tabStops),i;
  /* copied with an empty line after every line: close the gaps so chords sit on their lyric again */
  var full=0,touch=0,chn=0,gap=0;
  for(i=0;i<ls.length;i++)if(ls[i].trim()){
    full++;if(i&&ls[i-1].trim())touch++;
    if(classify(ls[i])==='chord'){chn++;if(i+2<ls.length&&!ls[i+1].trim()&&classify(ls[i+2])==='lyric')gap++}
  }
  if(full>=4&&!touch&&gap>=2&&gap*2>=chn)ls=ls.filter(function(l,j){return l.trim()||(j&&!ls[j-1].trim())});
  /* [A] alone can be a section name, so brackets count as chords only when the sheet clearly uses them that way */
  var br=ls.some(function(l){
    if(splitLabel(l))return false;
    var c=(l.match(BR)||[]).filter(function(x){return CH.test(x.slice(1,-1).trim())});
    return c.length&&(c.length>1||c[0].length>3||l.trim()!==c[0]);
  });
  var out=[];
  ls.forEach(function(l){var p=splitLabel(l);if(p)out.push(p[0],p[1]);else out=out.concat((br||(l.match(BR)||[]).some(function(x){return NC.test(x)}))&&!forced(l)?inlineChords(l):[l])});
  return out;
}

// ---- What the band needs on top of that
const HEADS='intro|verse|chorus|pre-?chorus|post-?chorus|bridge|outro|solo|interlude|instrumental|refrain|hook|ending|tag|turnaround|break|riff|coda|vamp';
const TIMES=/(^|[\s(])(?:[x\u00d7]\s*(\d{1,2})|(\d{1,2})\s*[x\u00d7])(?=[\s),.]|$)/i;
const timesOf=s=>{const m=TIMES.exec(s);return m?Math.min(16,Math.max(1,+(m[2]||m[3]))):1;};
// the nearest chord the band can play: major, minor, 7, maj7 or m7
function simple(text){
  const c=chordsIn(text)||chordsIn(up1(text)),m=c&&/^([A-G][#b]?)([^\/]*)/.exec(c[0]);if(!m)return null;
  const x=m[2].replace(/[()]/g,''),seven=/7|9|11|13/.test(x.replace(/(add|no|omit|sus|#|b)\d+/g,''));
  if(/^(maj|Maj|ma|M|\u0394)/.test(x))return m[1]+(seven||/^\u0394/.test(x)?'maj7':'');
  if(/^(m|-|dim|\u00b0|\u00f8|o7)/.test(x))return m[1]+(seven?'m7':'m');
  return m[1]+(seven?'7':'');
}
// a heading: "[Chorus] x2", "Verse 2:". songLines has already split off any chords after it.
function heading(line){
  const m=/^\s*\[([^\]]+)\]:?\s*(.*)$/.exec(line)||new RegExp('^\\s*((?:'+HEADS+')\\b\\s*\\d*)\\s*:?\\s*(\\(?[x\u00d7\\d\\s]*\\)?)$','i').exec(line);
  if(!m||(m[2]&&m[2].replace(TIMES,'').replace(/[\s().,]/g,'')))return null;
  return {title:m[1].replace(TIMES,'').replace(/[\s:(]+$/,'').trim(),reps:Math.max(timesOf(m[1]),timesOf(m[2]))};
}
const baseOf=t=>t.toLowerCase().replace(/[^a-z ]+/g,' ').replace(/\s+/g,' ').trim();
// one chord line: chords with their positions, and the bars they make. Lines with | say where the bars are.
function readChords(line){
  const piped=/\|.*\S.*\||\S\s*\|\s*\S/.test(line),chords=[],bars=[];let last=null;
  const plain=line.replace(/\([^()]*\)/g,a=>noNotes(' '+a).trim()?a:' '.repeat(a.length)),times=timesOf(plain);
  const read=(text,from)=>{const bar=[];for(const m of text.matchAll(/\S+/g)){let at=from+m.index;
    if(NC.test(m[0])){const s={at:at+Math.max(0,m[0].search(/n/i)),text:'N.C.',name:'N.C.'};chords.push(s);bar.push(s);continue;}
    for(const c of chordsIn(m[0])||chordsIn(up1(m[0]))||[]){const lead=Math.max(0,m[0].toUpperCase().indexOf(c.toUpperCase(),at-from-m.index)),s={at:from+m.index+lead,text:c,name:simple(c)};at=s.at+c.length;chords.push(s);bar.push(s);}}return bar;};
  if(piped){let at=0;for(const cell of plain.split('|')){
    const bar=read(cell,at);if(bar.length){bars.push(bar);last=bar;}
    else if(cell.trim()==='%'&&last)bars.push(last);
    else if(/['\/.-]/.test(cell)&&!/\w/.test(cell)&&last)bars.push([last[last.length-1]]); // "| - - - - |": the chord is held
    at+=cell.length+1;}
  }else for(const c of read(plain,0))bars.push([c]);
  return {chords,row:{piped,bars:Array(times).fill(bars).flat()}};
}
function parse(text){
  const items=[],sections=[];let sec=null,above=null;
  const start=(title,reps)=>{sec={title,base:baseOf(title),reps,rows:[],words:[],line:items.length};sections.push(sec);items.push({t:'sec',text:title+(reps>1?' x'+reps:''),sec:sections.length-1});};
  const src=songLines(text).map(l=>/\|/.test(l)?l.replace(/(^|\s)'(?=\s)/g,'$1-'):l).map(l=>({l,h:forced(l)||isTab(l)||isChordLine(l)&&!/^\s*\[[^\]]{3,}\]/.test(l)?null:heading(l)})),headed=src.some(x=>x.h);
  for(const {l,h} of src){
    if(h){start(h.title,h.reps);above=null;continue;}
    if(!l.trim()){items.push({t:'gap'});above=null;
      // with no headings, a gap starts a new part once this one has a few chords in it
      if(!headed&&sec&&sec.rows.reduce((k,r)=>k+r.bars.length,0)>=4)sec=null;continue;}
    const kind=/^\s*(tuning|key|capo|chords?|tempo|bpm|standard)\b/i.test(l)?'lyric':l.trim()&&l.trim().split(/\s+/).every(x=>NC.test(x))?'chord':classify(l);
    if(kind==='tab'){items.push({t:'tab',text:l});above=null;continue;}
    if(kind==='chord'){
      const line=unf(l),r=readChords(line);
      if(r.chords.length){
        if(!sec)start(headed?'Intro':'Part '+(sections.length+1),1);
        const n=items.length;
        r.chords.forEach((c,i)=>{c.line=n;c.i=i;});sec.rows.push(r.row);sec.words.push(n);
        above={t:'line',chords:r.chords,words:'',sec:sections.length-1};items.push(above);continue;
      }
    }
    if(above&&!above.words)above.words=l;
    else{if(sec)sec.words.push(items.length);items.push({t:'line',chords:[],words:l,sec:sec?sections.length-1:-1});}
    above=null;
  }
  sections.forEach((s,i)=>{
    s.slots=s.rows.flatMap(r=>r.bars.flat());s.same=i;
    // "[Chorus]" with no chords means play the last chorus again, spread over whatever words are here
    if(!s.slots.length){const find=f=>sections.slice(0,i).map(x=>f(x)&&x.slots.length>0).lastIndexOf(true);let j=find(x=>x.base===s.base);
      // a solo with nothing written is played over the verse
      if(j<0&&/solo|riff|instrumental|break/.test(s.base)){j=find(x=>x.base==='verse');if(j<0)j=find(()=>true);}if(j<0)return;
      const from=sections[j],k=from.slots.length;s.same=from.same;s.rows=from.rows;
      s.slots=from.slots.map((c,n)=>({name:c.name,line:s.words.length?s.words[Math.floor(n*s.words.length/k)]:s.line,i:-1}));}
  });
  return {items,sections,capo:capoOf(text),bpm:bpmOf(text)};
}
// how far the sound is from the written chords, in semitones: a capo raises it, tuning down lowers it
function capoOf(text){
  const c=/\bcapo\b[^\d\n]{0,14}(\d{1,2})/i.exec(text);
  const down=/\b(half|1\/2|\u00bd)[ -]?step (down|lower|flat)|tun(ed|ing)[^\n]{0,12}\b(e ?b|e\u266d|d#)|down (a |1\/2 |one )?half([ -]step)?/i.test(text)?1:/\b(whole|full|one)[ -]?step (down|lower)|down (a |one )?(whole|full)[ -]step/i.test(text)?2:0;
  return (c&&+c[1]<=11?+c[1]:0)-down;
}
function bpmOf(text){const m=/(\d{2,3})\s*bpm|\b(?:tempo|bpm)\b[^\d\n]{0,5}(\d{2,3})/i.exec(text),n=m?+(m[1]||m[2]):0;return n>=50&&n<=200?n:0;}
// a section as the band's chord text. per is how many bars each chord lasts; lines with | already say.
function barText(sec,per=1){
  return sec.rows.flatMap(r=>{const b=r.bars.map(x=>x.map(c=>c.name));if(r.piped||per===1)return b;
    if(per===2)return b.flatMap(x=>[x,x]);const out=[];for(let i=0;i<b.length;i+=2)out.push([...b[i],...(b[i+1]||[])]);return out;}).map(x=>x.join(',')).join(' ');
}
// which chord on the sheet goes with each chord the band plays, even after the bars have been edited
function match(names,slots){
  const n=names.length,m=slots.length;if(!m)return names.map(()=>-1);const k=n/m;
  if(Number.isInteger(k)&&names.every((x,i)=>x===slots[Math.floor(i/k)].name))return names.map((_,i)=>Math.floor(i/k));
  // the way through the sheet, never backwards, with the fewest wrong and skipped chords; where that leaves a choice, at an even pace
  const cost=[],from=[];
  for(let i=0;i<n;i++){cost.push([]);from.push([]);let best=Infinity,at=0; // best: coming from an earlier chord on the sheet, 0.7 for each one skipped
    for(let j=0;j<m;j++){
      const here=(names[i]===slots[j].name?0:1)+Math.abs((i+0.5)/n-(j+0.5)/m)*0.3;
      if(!i){cost[0].push(here+j*0.7);from[0].push(0);continue;}
      if(j){best+=0.7;if(cost[i-1][j-1]<best){best=cost[i-1][j-1];at=j-1;}}
      const stay=cost[i-1][j]<=best;cost[i].push(here+(stay?cost[i-1][j]:best));from[i].push(stay?j:at);
    }}
  let j=0;cost[n-1].forEach((c,x)=>{if(c+(m-1-x)*0.7<cost[n-1][j]+(m-1-j)*0.7)j=x;});
  const out=Array(n);for(let i=n-1;i>=0;i--){out[i]=j;j=from[i][j];}
  // the same chord several times running on the sheet: each gets an equal share of the bars
  for(let i=0,z;i<n;i=z){z=i+1;while(z<n&&names[z]===names[i])z++;const a=out[i],b=out[z-1];
    if(b>a&&slots.slice(a,b+1).every(x=>x.name===names[i]))for(let q=i;q<z;q++)out[q]=a+Math.floor((q-i)*(b-a+1)/(z-i));}
  return out;
}
// the bars as they were read before N.C. counted, to find the settings saved with them
const without=sec=>({rows:sec.rows.map(r=>({...r,bars:r.bars.map(b=>b.filter(c=>c.name!=='N.C.')).filter(b=>b.length)}))});
return {parse,cleanText,simple,barText,match,without,isChords:isChordLine};
});
