// Follows a singer: given the words heard so far, says which line of the song they are on.
// The matching is from Jonah's Sing-Along Scroller. No screen or audio code. Test: node test/voice-follow-test.js
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.VoiceFollow=make();})(this,function(){
var STOP=new Set(['the','a','an','and','i','you','to','of','in','it','is','my','me','that','on','oh','yeah','we','be','so','but']);
function norm(s){return s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9' ]+/g,' ').split(/\s+/).filter(Boolean)}
var VOC=/^(a+h+|a+a+h*|o+h+|o+o+h*|u+h+|m+h*m+|h+m+|la+|na+|da+|doo+|whoa+|woah|ha+|sha+|shoo+|h?oo+|woo+)$/;
function content(w){var nv=w.filter(function(x){return !VOC.test(x)});if(!nv.length)return [];var c=nv.filter(function(x){return !STOP.has(x)});return c.length?c:nv}function lev(a,b,max){
  if(Math.abs(a.length-b.length)>max)return max+1;
  var prev=[],i,j;for(j=0;j<=b.length;j++)prev[j]=j;
  for(i=1;i<=a.length;i++){var cu=[i],mn=i;
    for(j=1;j<=b.length;j++){var v=Math.min(prev[j]+1,cu[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));cu[j]=v;if(v<mn)mn=v}
    if(mn>max)return max+1;prev=cu}
  return prev[b.length];
}
function ph(w){return w.replace(/ph/g,'f').replace(/ck/g,'k').replace(/(.)\1+/g,'$1').replace(/(?!^)[aeiouy]/g,'')}
var wc={},wn=0;
function wsim(a,b){
  if(a===b)return 1;
  var key=a+'|'+b;if(key in wc)return wc[key];
  var v=wsim0(a,b);if(++wn>20000){wc={};wn=0}wc[key]=v;return v;
}
function wsim0(a,b){
  var m=Math.max(a.length,b.length);if(m<3)return 0;
  if(ph(a)===ph(b))return 0.8;
  var lim=m>=7?2:1;if(lev(a,b,lim)<=lim)return 0.75;
  if(m>=5&&a.slice(0,4)===b.slice(0,4))return 0.6;
  return 0;
}
function lineScore(tail,words){
  var n=tail.length,used=[],raw=0,wsum=0,j,k;for(j=0;j<words.length;j++)used.push(false);
  function wt(x){return n>1?0.4+0.6*x/(n-1):1}
  tail.forEach(function(t,x){var bi=-1,bs=0;
    for(j=0;j<words.length;j++){if(used[j])continue;var s=wsim(t,words[j]);if(s>bs){bs=s;bi=j}}
    if(bi>=0){used[bi]=true;raw+=bs;wsum+=bs*wt(x)}});
  var m=Math.max(1,Math.min(n,words.length)),den=0;
  for(k=n-m;k<n;k++)den+=wt(k);
  return {sum:raw,score:wsum/den};
}
// lines: [{raw, sec, gap}], gap when only playing comes before the line
function follow(lines,clock){
var nowMs=clock||function(){return Date.now()};
var L=lines.map(function(x){return {raw:x.raw,sec:x.sec,gap:x.gap,words:content(norm(x.raw)),nw:Math.max(1,norm(x.raw).length)}});
var cur=-1,advN=0,arrW=0,moveAt=0,weakI=-1,weakN=0,lastTotal=0,moveBase=0;
function goTo(i){cur=i;moveBase=lastTotal;moveAt=nowMs();arrW=0;weakI=-1;weakN=0}
function process(text){
  var all=norm(text),total=all.length;
  var tail=content(all.slice(-10)).slice(-8);
  if(!tail.length||!L.length)return;
  if(total<lastTotal-2){if(cur>=0)arrW+=Math.max(0,lastTotal-moveBase);moveBase=0}
  lastTotal=total;
  /* Forward only. The position never moves backward by itself, and never skips a section.
     Leaving a line needs enough of it to have been sung, plus a short cool-down. */
  var strict=false,now=nowMs(),cd=strict?1800:900;
  var scores=[],i;for(i=0;i<L.length;i++)scores.push(lineScore(tail,L[i].words));
  var reach=strict?3:4,secLim;
  if(cur<0)secLim=L[0].sec;
  else{
    var last=(cur+1>=L.length)||L[cur+1].sec!==L[cur].sec;
    secLim=(advN<3&&!last)?L[cur].sec:L[cur].sec+1;
    if(advN<3)reach=Math.min(reach,2);
  }
  var lo=Math.max(0,cur),hi=Math.min(L.length-1,cur<0?(strict||advN<3?1:2):cur+reach);
  var fresh=total-moveBase,heardCur=cur>=0?arrW+fresh:0,nwCur=cur>=0?L[cur].nw:0;
  function mayLeave(j){
    if(j<=cur)return true;
    if(L[j].sec>secLim)return false;
    if(cur<0)return true;
    var gapped=j===cur+1&&L[j].gap;
    if(now-moveAt<(gapped?Math.min(cd,500):cd))return false;
    var sim=lineScore(L[j].words,L[cur].words).score;
    var need=sim>=0.85?nwCur+1:sim>=0.5?Math.ceil(nwCur*0.9):Math.ceil(nwCur*(strict?0.7:0.6));
    if(gapped)need=Math.min(need,Math.ceil(nwCur*0.5));
    return heardCur>=need;
  }
  function strong(s,n,sumMin,scMin){return s.sum>=Math.min(sumMin,0.8*n)&&s.score>=scMin}
  function go(t){
    var prev=cur>=0?arrW+(total-moveBase):total-moveBase,pn=cur>=0?L[cur].nw:0;
    var na=Math.max(0,Math.min(L[t].nw,prev-pn));
    var from=cur;goTo(t);arrW=na;advN++;
  }
  /* skipping a line: only words sung after the current line is finished may count as evidence,
     so the previous line's own words cannot pull us onto a later identical copy */
  var nn=cur>=0?heardCur-nwCur:99;
  var tailNew=nn>=2?content(all.slice(-Math.min(10,nn))).slice(-8):[];
  if(cur>=0){
    var skipBest=tailNew.length?lineScore(tailNew,L[cur+1]?L[cur+1].words:[]).score:0;
    for(i=cur+2;i<=hi;i++){
      var ss=(tailNew.length&&nn>=(strict?3:2))?lineScore(tailNew,L[i].words):{sum:0,score:0};
      if(ss.score<=skipBest+0.25)ss={sum:0,score:0};
      scores[i]=ss;if(tailNew.length)skipBest=Math.max(skipBest,lineScore(tailNew,L[i].words).score);
    }
  }
  var bi=-1,bv=0;
  for(i=lo;i<=hi;i++){
    if(!mayLeave(i))continue;
    var prior=i===cur+1?1.15:i===cur?1:1.05,v=scores[i].score*prior;
    if(v>bv){bv=v;bi=i}
  }
  if(bi>=0&&strong(scores[bi],L[bi].words.length,1.6,0.5)){
    weakI=-1;weakN=0;if(bi!==cur)go(bi);
  }else if(bi>=0&&scores[bi].sum>=0.8&&scores[bi].score>=0.3){
    if(bi===weakI)weakN++;else{weakI=bi;weakN=1}
    if(weakN>=2){weakI=-1;weakN=0;if(bi!==cur)go(bi)}
    
  }else{weakI=-1;weakN=0}
  return cur;
}

return {hear:function(text){process(text);return cur},goTo:function(i){goTo(Math.max(-1,Math.min(L.length-1,i)));advN=3},line:function(){return cur}};
}
return {follow:follow,singable:function(raw){return content(norm(raw)).length>0}};
});
