// node test/chord-sheet-test.js
const S=require('../sideman/chord-sheet.js'),A=require('assert');
const names=s=>s.slots.map(c=>c.name).join(' ');
for(const [a,b] of [['G','G'],['Gsus4','G'],['Cadd9','C'],['D/F#','D'],['Em7','Em7'],['F#m7b5','F#m7'],['A7sus4','A7'],['Bb9','Bb7'],['Gmaj7','Gmaj7'],['CM7','Cmaj7'],['Bdim','Bm'],['C6','C'],['E7#9','E7'],['A-7','Am7'],['G5','G'],['Amaj','A'],['Dadd11','D']])A.equal(S.simple(a),b,a);
for(const x of ['Am I','Go','Every','Bad','Dad'])A(!S.isChords(x),x);
A(!S.parse('Tuning: E A D G B E').sections.length&&!S.isChords('A long time ago')&&S.isChords('G   D/F#  Em7 (C) x2')&&S.isChords('| G | D C |'));
let p=S.parse('My Song\nCapo 2\nTempo: 84 bpm\n\n[Intro]\nG D x2\n\n[Verse 1]\nG         D\nHello there friend\nEm    C\nGoodbye now\n\n[Chorus]\nC G\nSing it\n\n[Verse 2]\nHello again\nGoodbye again\n\n[Chorus] x2\n\nOutro: G\ne|--3--2--0--|\n');
A.deepEqual([p.capo,p.bpm],[2,84]);
A.deepEqual(p.sections.map(s=>s.title+':'+names(s)+':'+s.reps),['Intro:G D G D:1','Verse 1:G D Em C:1','Chorus:C G:1','Verse 2:G D Em C:1','Chorus:C G:2','Outro:G:1']);
A.equal(p.items.filter(i=>i.t==='tab').length,1);A.equal(p.items.find(i=>i.words==='Hello there friend').chords[1].at,10);
const v2=p.sections[3];A.deepEqual(v2.slots.map(s=>p.items[s.line].words),['Hello again','Hello again','Goodbye again','Goodbye again']);
A.equal(S.barText(p.sections[1]),'G D Em C');A.equal(S.barText(p.sections[1],0.5),'G,D Em,C');A.equal(S.barText(p.sections[1],2),'G G D D Em Em C C');
p=S.parse('[Verse]\n| G | D C | % | Em |\n');A.equal(S.barText(p.sections[0],2),'G D,C D,C Em');
p=S.parse('G D\nla la\nEm C\nla la\n\nG D\nla\nEm C\nla\n\nC D G G\nla');A.equal(p.sections.length,3);A.equal(p.sections[0].title,'Part 1');
p=S.parse('[G]Amazing [D]grace\n[Em]how');A.equal(p.items[1].words,'Amazing grace');A.equal(p.items[1].chords[1].at,8);A.equal(names(p.sections[0]),'G D Em');
A.equal(S.parse('[ch]G[/ch] [ch]D[/ch]\nhey').sections[0].slots.length,2);A.equal(S.parse('tuned down half step\nG').capo,-1);A.equal(S.parse('Tuning: Eb Ab Db Gb Bb Eb').capo,-1);
A.equal(S.parse('Hello\nworld').sections.length,0);A.equal(S.parse('Just take a verse and sing').sections.length,0);A.equal(S.parse('').items.length,1);
const sl=x=>x.split(' ').map(name=>({name}));
A.deepEqual(S.match(['G','G','D','D'],sl('G D')),[0,0,1,1]);A.deepEqual(S.match(['G','G','D'],sl('G D')),[0,0,1]);A.deepEqual(S.match(['G','G','D'],sl('G G D')),[0,1,2]);
A.deepEqual(S.match(['G','D','C','C','C'],sl('G D C')),[0,1,2,2,2]);A.deepEqual(S.match(['G'],[]),[-1]);A.deepEqual(S.match(['Am','G','D'],sl('G D')),[0,0,1]);
p=S.parse('[Solo]\n|CMaj7 - - - | - - - - |E7sus4 - E7 - |\n');A.equal(S.barText(p.sections[0]),'Cmaj7 Cmaj7 E7,E7');
console.log('chord sheet ok');
// N.C. is a rest: it takes up its bar like any chord
const bt=(t,per)=>S.barText(S.parse(t).sections[0],per);
A.equal(bt('[Verse]\nG  N.C.  C\n'),'G N.C. C');A.equal(bt('[Verse]\n| G N.C. | C |\n'),'G,N.C. C');A.equal(bt('[Verse]\nG  NC\nla\n(N.C.)\nla la\nN/C\nla\nN. C.   D\nla'),'G N.C. N.C. N.C. N.C. D');
A.equal(bt('[Verse]\nG N.C.\n',2),'G G N.C. N.C.');A.equal(bt('[Verse]\nN.C. x2\nG\n'),'N.C. N.C. G');A.equal(bt('Intro: N.C.\n'),'N.C.');A.equal(bt('[Verse]\nG\n[N.C.]Hello there\n'),'G N.C.');A.equal(bt('[G]Amazing [N.C.]grace\n'),'G N.C.');
p=S.parse('[Verse]\n[A]\nla\n\n[Chorus]\nD\n[N.C.]Hello\n');A.deepEqual(p.sections.map(s=>s.title+':'+S.barText(s)),['Verse:','Chorus:D N.C.'],'a lone [A] stays a name, not a chord');A.equal(S.barText(S.without(S.parse('[V]\n| G N.C. | N.C. | C |\n').sections[0])),'G C');
console.log('no chord ok');
// a verse typed out by hand keeps its place on the sheet, also where a chord comes twice in a row
A.deepEqual(S.match('C C Dm7 Dm7 Am Am C C C C Dm7 Dm7 Am Am C C C C Dm7 Dm7 Am Am Am Am'.split(' '),sl('C Dm7 Am C C Dm7 Am C C Dm7 Am')),[0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,10,10]);
A.deepEqual(S.match([],sl('G')),[]);A.deepEqual(S.match('G C D G'.split(' '),sl('G D G')),[0,1,1,2]);
console.log('match ok');
