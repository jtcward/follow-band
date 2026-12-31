// Which notes fit a solo, from the key and the chords alone. No screen or audio code. Test: node test/solo-test.js
// Chords are as you finger them, so with a capo the frets are counted from the capo.
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.Solo=make();})(this,function(){
const L='CDEFGAB',PC=[0,2,4,5,7,9,11],OPEN=[64,59,55,50,45,40]; // string 1 (high E) to 6
const mod=(n,m)=>(n%m+m)%m,pc=n=>mod(PC[L.indexOf(n[0])]+(n[1]==='#'?1:n[1]==='b'?-1:0),12);
// a note a few letters up from another, spelled the way a player expects: the third of A is C#, never Db
function up(from,letters,semis){
  const l=mod(L.indexOf(from[0])+letters,7),p=mod(pc(from)+semis,12),d=mod(p-PC[l]+6,12)-6;
  return Math.abs(d)<2?L[l]+['b','','#'][d+1]:['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][p];
}
function tones(chord){
  const m=/^([A-G][#b]?)(maj7|m7|m|7)?/.exec(chord);if(!m||/^N/.test(chord))return [];const q=m[2]||'',min=q[0]==='m'&&q!=='maj7';
  const t=[[0,0],[2,min?3:4],[4,7]];if(q==='maj7')t.push([6,11]);else if(/7/.test(q))t.push([6,10]);
  return t.map(([l,s])=>up(m[1],l,s));
}
const readKey=t=>{const m=/^\s*([A-Ga-g])\s*(#|b(?![a-z])|\u266f|\u266d|sharp|flat)?\s*(maj|m(?:in|\b)|-)?/i.exec(t||'');
  return m?{note:m[1].toUpperCase()+(!m[2]?'':/^(#|\u266f|sharp)$/i.test(m[2])?'#':'b'),minor:!!m[3]&&!/^maj/i.test(m[3])}:null;};
const SCALE={false:[0,2,4,5,7,9,11],true:[0,2,3,5,7,8,10]};
// how well a key explains the chords: its own notes, with a little more for starting and ending at home
function score(key,chords){
  const k=pc(key.note),own=SCALE[key.minor].map(x=>mod(x+k,12)),real=chords.filter(c=>tones(c).length);if(!real.length)return 0;
  const home=c=>pc(tones(c)[0])===k&&(/^m(?!aj)/.test(c.replace(/^[A-G][#b]?/,''))===key.minor);
  let n=0;for(const c of real){const t=tones(c);n+=t.filter(x=>own.includes(pc(x))).length/t.length;}
  return n/real.length+(home(real[0])?.12:0)+(home(real[real.length-1])?.12:0)+real.filter(home).length/real.length*.2;
}
const KEYS=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'],MINOR=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
// the key as you finger it. The one written on the song may be the key it sounds in, or the shapes under the capo: the chords settle which.
function keyOf(written,capo,chords){
  const w=readKey(written),all=[...KEYS.map(note=>({note,minor:false})),...MINOR.map(note=>({note,minor:true}))],top=l=>l.reduce((a,b)=>score(b,chords)>score(a,chords)+1e-9?b:a);
  const guess=top(all);if(!w)return guess;const own=capo?[{note:(w.minor?MINOR:KEYS)[mod(pc(w.note)-capo,12)],minor:w.minor},w]:[w],mine=top(own);
  return score(guess,chords)-score(mine,chords)>.35?guess:mine; // a written key the chords plainly do not fit is not trusted
}
// chords: one for each chord played, in order. lo to hi is the one spot on the neck, spots the notes for each chord, land the note to aim for.
function plan(chords,key,capo=0){
  const k=pc(key.note),names=(key.minor?[[0,0],[2,3],[3,5],[4,7],[6,10]]:[[0,0],[1,2],[2,4],[4,7],[5,9]]).map(([l,s])=>up(key.note,l,s)),scale=names.map(pc);
  // the pentatonic box, from the low E string. Very high up the neck, the next box an octave lower has the same notes.
  let lo=mod((key.minor?k:k+9)-4,12);if(lo<2)lo+=12;if(lo+Math.max(0,capo)>=11&&lo>10)lo-=10;const hi=lo+3,all=[];
  OPEN.forEach((o,i)=>{for(let f=lo;f<=hi;f++)all.push({s:i+1,f,m:o+f,p:(o+f)%12});});
  const spots=chords.map(c=>{const t=tones(c),tp=t.map(pc);
    // a note a half step from one in the chord rubs against it, so it is marked and drawn faintly
    return all.filter(x=>tp.includes(x.p)||scale.includes(x.p)).map(x=>{const i=tp.indexOf(x.p);return {...x,in:i>=0,deg:i,n:i>=0?t[i]:names[scale.indexOf(x.p)],ok:i>=0||!tp.some(y=>[1,11].includes(mod(x.p-y,12)))};});});
  // one landing note for each chord: small moves, the sweetest notes first (the third, then the root), and home at the end
  const land=chords.map(()=>null),real=chords.map((c,i)=>i).filter(i=>tones(chords[i]).length);let best=null;
  real.forEach((i,n)=>{let now=spots[i].filter(x=>x.in&&x.s<=3);if(n===real.length-1&&now.some(x=>x.deg===0))now=now.filter(x=>x.deg===0);
    best=now.map(x=>{const own=[2,0,4,2][x.deg];if(!best)return {cost:own,path:[x]};let b=null,low=1e9;
      for(const y of best){const d=Math.abs(y.path[n-1].m-x.m),c=y.cost+own+(d||4);if(c<low){low=c;b=y;}}return {cost:low,path:[...b.path,x]};});});
  if(best)best.reduce((a,b)=>b.cost<a.cost?b:a).path.forEach((x,n)=>land[real[n]]=x);
  return {lo,hi,spots,land};
}
return {plan,tones,keyOf,readKey,pc,isSolo:t=>/\b(solo|instrumental|interlude|break|jam|lead)\b/i.test(t||'')};
});
