// Every style: rows of one length, a bass part on every kind of chord, and a place on the style page
const fs=require('fs'),path=require('path'),src=fs.readFileSync(path.join(__dirname,'../sideman/index.html'),'utf8'),B=require('../bass-lines.js');
let bad=0;const ok=(n,c,x)=>{if(!c){bad++;console.log('FAIL',n,x||'');}};
const a=src.indexOf('const P={'),P=eval('('+src.slice(a+8,src.indexOf('\n};',a)+2)+')'),kits=['country','train','soft','rock','motown','latin'],names=Object.keys(P);
for(const n of names){const p=P[n],len=[].concat(p.k)[0].length;ok(n+' kit',kits.includes(p.kit));ok(n+' tempo',p.bpm>=50&&p.bpm<=200);ok(n+' name',/^[^()]+( \([^()]+ feel\)|\(3\/4\)| \(3\/4\))?$/.test(n),n);
  for(const r of 'ksrhopdtqvwczlb')for(const row of [].concat(p[r]||[]))if(row)ok(n+' row '+r,row.length===len&&(r==='b'?/^[R35678x.]+$/:/^[1-9.]+$/).test(row),row);
  const beat=/6\/8/.test(n)?6:4,rows=[].concat(p.b),c=(root,type='')=>({root,type});
  for(const [x,y] of [[c(43),c(48)],[c(45,'m'),c(50)],[c(50,'7'),null]]){const g=B.plan({style:n,rows,beat,chords:Array(len).fill(x),next:y,key:7,hits:null,end:0,from:0,taste:B.newTaste()});ok(n+' bass',g.notes.length&&g.notes.every(z=>z.m>=28&&z.m<=52&&z.i<len),JSON.stringify(g.notes));}}
// by genre: every style once, and nothing a saved song could be using has gone or changed
const g=src.indexOf('const GENRES={'),G=eval('('+src.slice(g+13,src.indexOf('};',g)+1)+')'),listed=Object.values(G).flat(),short=n=>n.replace(/ \(.*$/,'');
ok('each style in one genre',listed.length===names.length&&names.every(n=>listed.filter(x=>x===short(n)).length===1),names.filter(n=>!listed.includes(short(n)))+'');
ok('new songs start as before',names[0]==="Southern rock lope (Can't You See feel)",names[0]);
console.log(names.length+' styles, bad '+bad);process.exit(bad?1:0);
