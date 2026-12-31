const S=require('../sideman/solo.js');let bad=0;const ok=(n,c,x)=>{if(!c){bad++;console.log('FAIL',n,JSON.stringify(x));}};
const k=(w,c,ch)=>{const x=S.keyOf(w,c,ch.split(' '));return x.note+(x.minor?'m':'');};
ok('key as written',k('D',0,'D G A D')==='D');ok('minor',k('A minor',0,'Am G F E7')==='Am'&&k('F#m',0,'F#m D E')==='F#m'&&k('Bb major',0,'Bb Eb F')==='Bb');
ok('sounding key with a capo',k('A',2,'G C D G')==='G',k('A',2,'G C D G'));ok('shape key with a capo',k('G',2,'G C D G')==='G');ok('tuned down',k('Eb',-1,'E A B7 E')==='E');
ok('no key',k('',0,'Am F C G Am')==='Am'&&k('',0,'G C D G')==='G'&&k('',0,'D C G D')==='D',[k('',0,'Am F C G Am'),k('',0,'D C G D')]);ok('a wrong key is not trusted',k('Eb',0,'D G A D')==='D');
ok('spelling',S.tones('A').join()==='A,C#,E'&&S.tones('Fm').join()==='F,Ab,C'&&S.tones('Bb7').join()==='Bb,D,F,Ab'&&S.tones('Cmaj7').join()==='C,E,G,B'&&S.tones('N.C.').length===0);
for(const minor of [false,true])for(const note of ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'])for(const capo of [0,2,5]){
  const n=S.pc(note),T=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'],at=(x,q='')=>T[(n+x)%12]+q,ch=minor?[at(0,'m'),at(8),at(10),'N.C.',at(7,'7'),at(0,'m')]:[at(0),at(5),at(10),at(7,'7'),at(9,'m'),'N.C.',at(2,'m7'),at(5,'maj7'),at(0)];
  const p=S.plan(ch,{note,minor},capo),tag=note+(minor?'m':'')+capo;
  ok(tag+' on the neck',p.lo>=1&&p.hi<=16&&p.hi===p.lo+3,[p.lo,p.hi]);
  ch.forEach((c,i)=>{const t=S.tones(c).map(S.pc);ok(tag+c+' lit notes are the chord',p.spots[i].every(x=>x.in===t.includes(x.p)&&S.pc(x.n)===x.p));ok(tag+c+' two notes or more on every string',!t.length||[1,2,3,4,5,6].every(s=>p.spots[i].filter(x=>x.s===s).length>1));
    ok(tag+c+' faint only when it rubs',p.spots[i].every(x=>x.ok===(x.in||!t.some(y=>[1,11].includes((x.p-y+12)%12)))));ok(tag+c+' landing',t.length?p.land[i]&&t.includes(p.land[i].p)&&p.land[i].s<=3:p.land[i]===null);});
  const l=p.land.filter(Boolean);ok(tag+' ends at home',l[l.length-1].deg===0);ok(tag+' small moves',l.every((x,i)=>!i||Math.abs(x.m-l[i-1].m)<=7),l.map(x=>x.m));}
const p=S.plan('D D G D G D A D'.split(' '),{note:'D',minor:false});ok('same as the mockup',p.lo===7&&p.land.map(x=>x.n).join()==='F#,F#,G,F#,B,D,C#,D',p.land.map(x=>x.n));
ok('G is low on the neck',S.plan(['G'],{note:'G',minor:false}).lo===2);
ok('headings',['Solo','Guitar Solo','Instrumental Break','Interlude 2'].every(S.isSolo)&&!['Verse 2','Breakdown','Outro'].some(S.isSolo));
console.log('solo bad',bad);process.exit(bad?1:0);
