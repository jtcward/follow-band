// node test/voice-follow-test.js
const V=require('../sideman/voice-follow.js'),A=require('assert');
const T=['The river runs away from me','And carries every word I say','Hold on hold on to the morning light','A lantern swinging by the door','Will bring the sailors home once more','Hold on hold on to the morning light','Nobody sleeps in this old town'];
const L=T.map((raw,i)=>({raw,sec:[0,0,1,2,2,3,4][i],gap:i===3}));
let now=0;const run=(words,drop=0)=>{const f=V.follow(L,()=>now),seen=[];let t='';words.forEach((w,i)=>{now+=350;if(drop&&i%drop===drop-1)return;t+=' '+w;const c=f.hear(t);if(seen[seen.length-1]!==c)seen.push(c);});return seen.filter(x=>x>=0);};
const all=T.join(' ').toLowerCase().split(' ');
A.deepEqual(run(all),[0,1,2,3,4,5,6]);                  // every line, in order
A.deepEqual(run(all,5).slice(-1),[6]);                 // one word in five missed
A.deepEqual(run('hello there everybody thanks for coming tonight'.split(' ')),[]); // talking doesn't start it
const f=V.follow(L,()=>now);f.goTo(3);now+=5000;f.hear('a lantern swinging by the door will bring the sailors home');A.equal(f.line(),4);
A(!V.singable('ooh ooh')&&!V.singable('  ')&&V.singable('Hold on'));
console.log('voice follow ok');
