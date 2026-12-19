/* Two bespoke travel posters for the Meridian launch site. Node + sharp.
   Draw on a 1920 x 1080 artboard, reflect the shore, then print the grain.
   npm i --no-save sharp in a separate working directory to rebuild. */
const sharp = require("sharp"),path=require("path");
const out = path.join(__dirname,"../docs/assets");
let state=0;
const rnd=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0) / 4294967296);
const b=(a,z)=>a+(z-a)*rnd(), fl=n=>Math.floor(n), pick=a=>a[fl(a.length*rnd())];
const clamp=x=>Math.max(0,Math.min(x,1)), fq=x=>Number(x.toFixed(2));
const each=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const P=(d,c,o=1)=>`<path d="${d}" fill="${c}" fill-opacity="${fq(o)}"/>`;
const stroke=(d,c,w=1,o=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${fq(o)}"/>`;
const C=(x,y,r,c,o=1)=>`<circle cx="${fq(x)}" cy="${fq(y)}" r="${fq(r)}" fill="${c}" fill-opacity="${fq(o)}"/>`;
const E=(x,y,w,h,c,o=1)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}" fill-opacity="${o}"/>`;
const R=(x,y,w,h,c,o=1)=>`<rect x="${fq(x)}" y="${fq(y)}" width="${fq(w)}" height="${fq(h)}" fill="${c}" fill-opacity="${fq(o)}"/>`;
const g=(x,y,k,s,rot=0)=>`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${s}</g>`;
const L=(x,y,a,t,c,w=1,o=1)=>stroke(`M${fq(x)} ${fq(y)}L${fq(a)} ${fq(t)}`,c,w,o);
const stops=cs=>cs.map(([f,c,o=1])=>`<stop offset="${f}%" stop-color="${c}" stop-opacity="${o}"/>`).join("");
const grad=(id,cs)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(cs)}</linearGradient>`;
const rad=(id,cs)=>`<radialGradient id="${id}">${stops(cs)}</radialGradient>`;
const W=1920,H=1080,shore=885,px=1.5;
const navy="#111731",peach="#ffc297", gold="#ffde9c", ice="#97bcff";
const lights=[gold,peach,"#fd977d","#ff8567","#fff1c3","#fc8698","#b099e3",ice];
function defs(id){
 const sky=id?[[0,"#0a1c3c"],[35,"#234479"],[57,"#637da5"],[73,"#b48a9d"],[87,"#ed8781"],[100,"#ffc475"]]
             :[[0,"#0b1636"],[25,"#172b5a"],[46,"#34448a"],[63,"#685aab"],[79,"#bf789e"],[91,"#f79782"],[100,"#ffd38e"]];
 return `<defs>${grad("sky",sky)}
 ${grad("sun",[[0,"#fff6c3"],[60,"#ffdfa4"],[100,"#ffb972"]])}
 ${grad("cloud",[[0,"#524c95",.1],[75,"#f99a91",.77],[100,"#ffd8af",1]])}
 ${grad("crest",[[0,"#362d67"],[100,"#745385"]])}
 ${grad("facade",[[0,"#725386"],[50,"#513e73"],[100,"#222749"]])}
 ${grad("tower",[[0,"#363162"],[100,"#181c41"]])}
 ${grad("blues",[[0,"#635284"],[100,"#373167"]])}
 ${rad("dusk",[[0,"#ffd08b"],[23,"#ff9c7d",.87],[53,"#ef6983",.47],[84,"#eb7ca3",.11],[100,"#ecaebe",0]])}
 ${rad("corona",[[0,"#fffbb3"],[15,"#ffe193",.96],[48,"#ff9e46",.48],[100,"#ff6b73",0]])}
 ${rad("indigo",[[0,"#14264b",.9],[35,"#14254b",.75],[68,"#132454",.56],[100,"#1c2751",0]])}
 ${rad("frost",[[0,"#a5caff",.65],[100,"#7fc4fc",0]])}
 ${rad("fire",[[0,"#ffde8a",1],[20,"#ffb767",.68],[100,"#ff7d67",0]])}
 ${rad("star",[[0,"#fffffb",1],[22,"#f4fbff",.68],[100,"#bbdeff",0]])}
 </defs>`
}
function light(x,y,r,c=gold){
 return C(x,y,r*6,"url(#fire)",.36)+C(x,y,r,c,.95);
}
function star(x,y,r){
 return g(x,y,r,C(0,0,2,"url(#star)",.37)+P("M0-7Q.5-.35 5 0Q.4.33 0 7Q-.5.32-5 0Q-.43-.31 0-7","#fff9e7",.9));
}
function clouds(id){
 // Thin veils, broken into overlapping scalloped strokes.
 let s="";
 const deck=[[970,576,248,19],[1260,658,290,33],[1926,469,240,54],[1840,520,140,7],[94,626,322,52],[718,690,118,14],[-20,505,178,15],[1668,648,312,40],[868,635,78,6],[1647,553,92,7],[724,589,74,5],[1181,420,186,14],[1938,403,164,34],[1206,740,110,9]];
 for (let [cx,cy,w,h] of deck){
  if(id)cy-=32;
  const f=()=>{let a=[];for(let i=0;i<7;i++)a.push([b(-.85,.85),b(.07,.3),b(.15,.97)]);
   return u=>a.reduce((m,[o,z,h])=>m+h*Math.exp(-((u-o)**2)/(z*z)),0);};
  const A=f();let d='';
  for(let i=0;i<=172;i++){
   const u=i/86-1,x=cx+w*u,q=(Math.sin(i/172*Math.PI))**.48;
   const y=cy-h*(A(u)*.72+.055*Math.sin(i*.57)+b(-.04,.055))*q+.012*(cx-x);
   d+=(i?'L':'M')+fq(x)+' '+fq(y);
  }
  d+=`q${-w} ${h*.25+w*.016} ${-w*2} ${w*.024}Z`
  s+=P(d,"url(#cloud)",b(.49,.89)*clamp((cy-390)/306+.13));
  for(let j=0;j<15;j++){
   let dx=b(-.85,.85),len=w*b(.035,.48),x=cx+dx*w,y=cy+b(-5,19)-dx*w*.011;
   s+=P(`M${x} ${y}q${len*.6} ${-b(0,5)} ${len} ${-len*.016}l${-len*.85} ${len*.017+1}Z`,j%3?"#fda5a5":"#9d6597",b(.12,.35));
  }
 }
 return s;
}
function sky(id){
 const sx=id?939:988,sy=id?664:776;
 let s=R(0,0,1920,shore+3,"url(#sky)");
 s+=E(1640,250,830,540,"url(#frost)",.14);
 s+=E(sx,sy+35,996,475,"url(#dusk)");
 s+=E(sx,sy+26,385,313,"url(#corona)",.88);
 s+=C(sx,sy,72,"url(#sun)")+C(sx,sy,79,"#ffdc98",.15);
 s+=clouds(id);
 s+=E(218,390,852,520,"url(#indigo)",.88);
 for(let i=0;i<1240;i++){
  let x=b(0,W),y=b(0,745),a=clamp(1-Math.pow(y/700,2))*b(.18,.9);
  s+=C(x,y,.26+(rnd()**4)*.98,pick(["#ffefde","#b5d7fe","#fff4d6"]),a);
 }
 s+=each(58,i=>C(b(0,W),b(20,550),b(.78,1.55),"#fff8e3",b(.45,.88)));
 for(const [x,y,z] of [[75,315,.75],[740,130,.74],[1012,236,1],[1072,552,.51],[438,89,.46],[110,643,.62],[823,457,.65],[1873,621,.9],[1628,118,.7],[1782,348,.61],[964,388,.44],[53,80,.63]])s+=star(x,y,z);
 // Meteor trails, the ferry and the wheel's moving parts are in the HTML.
 return s;
}
function ridge(y,h,c,frequency,phase=0){
 let d=`M-8 893V${y} `;
 for(let x=-8;x<1932;x+=3){
  let u=x/frequency+phase;
  let k=Math.cos(u)*.34+Math.cos(u*.44)*.43+Math.sin(u*2.27)*.17+Math.sin(u*3.52)*.12+Math.cos(u*9)*.066;
  d+=`L${x} ${fq(y+h*k+b(-1.8,1.8))} `;
 }
 return P(d+"V895Z",c)
}
function buildings(x0,x1,base,lo,hi,palette,lit=0,scale=1){
 let s="";
 for(let x=x0;x<x1;){
  const w=b(9,36)*scale,h=b(lo,hi),y=base-h,c=pick(palette),f=b(.16,.42)*w;
  s+=R(x,y,w,h,c)+R(x+w-f,y,f,h,"#32154d",.26);
  if(rnd()>.43)s+=R(x+w*.1,y-3,w*.7,3.3,c);
  if(rnd()>.67)s+=L(x+w*.5,y,x+w*.5,y-b(5,21),c,.85);
  if(lit){
   for(let vy=y+5;vy<base;vy+=4.8*scale)
   for(let vx=x+1.7;vx<x+w-2;vx+=4.55*scale)if(rnd()<lit)s+=R(vx,vy,b(.75,2.4),b(.71,1.9),pick(lights),b(.36,.93));
   s+=R(x,y,1,h,peach,.53)
  }
  x+=w+b(-2.2,3.8);
 }
 return s;
}
function highrise(x,y,w,k,c=0){
 let a=["url(#tower)","url(#blues)","#292852","#4e417b"][c];
 let s=R(0,0,w,885-y,a)+R(w*.66,0,w*.34,885-y,"#1a2145",.48);
 if(k===0)s+=P(`M0 0L${w*.15} -11H${w*.55}L${w} 0Z`,"#3b3066")+R(w*.25,-17,1.2,8,navy)+C(w*.25,-18,1,"#ff9575");
 if(k===1)s+=P(`M0 0L${w*.66} -24L${w} -16V0Z`,"#373660")+R(w*.66,-40,1.2,18,navy)+C(w*.66,-40,1,"#ffa677");
 if(k===2)s+=R(4,-10,w-8,10,"#3d315c")+R(11,-14,w-22,5,"#623e61")+R(w*.5,-34,1.4,28,navy)+light(w*.5,-34,1.3,"#ff8178");
 for(let z=4;z<878-y;z+=5.1){
  if(k===1)s+=L(1,z,w*.6,z,ice,1,b(.13,.6));
  else s+=L(1,z,w*.64,z,peach,.85,b(.08,.44));
  for(let i=2;i<w-2;i+=4.4)if(rnd()>.48)s+=R(i,z,b(.9,2.9),b(1,2.13),pick(lights),b(.4,.99));
 }
 s+=L(w*.65,0,w*.65,885-y,peach,.89,.51)+L(w,0,w,885-y,gold,1.14,.78);
 return g(x,y,1,s);
}
function bay(){
 let s='';
 // Skytop, with warm facets on the three towers.
 for(let i=0;i<3;i++){
  let t=126+i*5,w=42;
  let card=P(`M3 0H${w}L49 ${t}H0Q12 66 3 0Z`,"url(#tower)");
  card+=P(`M6 0H21Q19 82 21 ${t}H-14Q9 53 6 0Z`,"url(#facade)");
  card+=P(`M30 0H42L50 ${t}H37Z`,"#36325f");
  for(let j=3;j<t;j+=3.42){
   let f=5-16*(j/t)**2;
   card+=L(f,j,20,j+.13,pick(["#a775a0",peach,"#b9abef"]),1,b(.57,1));
   for(let x=22;x<41;x+=3.5) if(rnd()>.34)card+=R(x+4*j/t,j,2.6,.98,pick(lights),b(.45,1));
  }
  card+=stroke(`M6 0Q9 53-14 ${t}M42 0L49 ${t}`,"#ffcca0",1.58);
  card+=L(20,0,20,t,"#9675a0",1);
  s+=g(640+i*66,730-i*5,1,card);
 }
 s+=P("M608 722Q717 701 879 700C872 711 861 718 835 719L641 736Q622 735 608 722Z","#262143");
 s+=P("M608 722Q728 713 872 704L877 701Q737 702 608 722","#48345b");
 s+=stroke("M618 729Q762 709 871 710M637 735L841 718","#fc9479",1.36);
 s+=R(717,698,30,9,"#473052")+R(723,695,21,8,"#673c68");
 s+=each(114,i=>{let x=618+2.15*i;return C(x,697.25+.00032*(x-867)**2-b(0,3),b(.47,3.57),"#4b3254")});
 s+=stroke("M608 722Q717 701 879 700","#ffe9ae",1.75);
 s+=each(48,i=>light(i*4.75+624,721.5-.107*(i*4.75)+.00012*(i*4.75)**2,b(.3,.79)));
 // ArtScience Museum
 s+=P("M559 860Q515 855 507 803Q528 801 547 821Q541 796 562 780Q584 786 586 817Q605 799 627 804Q616 853 575 863Z","#c9849d");
 s+=P("M555 857Q519 844 507 803Q540 810 555 857 M565 859Q553 814 563 780Q584 804 565 859 M572 857Q587 811 627 804Q607 816 572 857Z","#ffe0b4");
 s+=P("M555 862Q550 833 521 816Q552 822 568 856Q570 830 608 821Q585 835 581 858Z","#eea19c");
 s+=R(553,858,34,11,"#39305d");
 s+=stroke("M596 861Q689 814 880 846","#261e4e",7.8)+stroke("M596 857Q689 810 880 842","#ffc699",2);
 for(let i=0;i<15;i++)s+=R(634+i*14,836+Math.pow(i-7,2)*.24,3,37,"#2b214a");
 return s;
}
function flyer(){
 let s=stroke("M-27 66 0 0 26 66M-19 66 0 0 20 66","#57407d",4);
 for(const r of [53,56,57.5])s+=`<circle r="${r}" fill="none" stroke="${r===56?"#513159":"#fdae92"}" stroke-width="1.5"/>`;
 return g(1114,801,1,s+C(0,0,5,"#55335f")+light(1,0,2))
}
function supertree(x,y,k){
 let s=P("M-6 0Q-1-39-26-65L-47-78Q-7-67 47-78Q18-62 13-48Q5-27 6 0Z","#3f2d60");
 s+=E(0,-78,48,7,"#f27c96")+E(0,-79,47,5,"#63366f");
 for(let i=-8;i<=8;i++){
  s+=stroke(`M${i*.57} -1Q${i*1.11} -61 ${i*5.75} ${-71-(i*i*.102)}`,i%2?"#ffb994":"#97578b",1.18);
 }
 s+=stroke("M-37-73Q0-53 37-73M-27-62Q0-44 27-62","#f5899b",1.1);
 return g(x,y,k,s)
}
function sing(){
 let s=ridge(825,34,"#d17c91",82)+buildings(-4,1926,877,14,60,["#a2658e","#a46089","#9e5b89"]);
 s+=buildings(1134,1926,871,23,135,["#6a4b82","#80508c","#8b5883"],.39);
 s+=buildings(-4,580,866,23,135,["#6a4b82","#80508c","#8b5883"],.39);
 s+=buildings(410,1526,868,22,53,["#854e81","#895286"],.59,.75);
 s+=flyer();
 for(let [x,y,w,a,k] of [[45,704,66,0,0],[103,636,65,2,2],[181,709,58,2,1],[238,681,37,0,3],[280,735,56,2,1],[345,729,44,0,2],[391,695,41,1,3],[449,758,49,2,0],[506,769,29,0,1],[1244,696,51,0,3],[1305,680,60,2,2],[1718,677,44,0,2],[1782,610,60,1,1],[1823,576,52,2,0],[1881,660,48,0,2]])
  s+=highrise(x,y,w,a,k);
 s+=buildings(-2,508,873,20,94,["#313058","#342b59","#242a58","#423774"],.57);
 s+=buildings(1537,1930,873,20,138,["#313058","#443164","#242252"],.58);
 s+=bay();
 s+=stroke("M1150 797Q1259 862 1406 766","#473068",3)+stroke("M1150 794Q1259 859 1406 763",peach,1.6);
 for(const tree of [[1177,869,1.05],[1256,870,1.62],[1339,874,.87],[1375,874,1.57],[1438,872,1.25]])s+=supertree(...tree);
 s+=stroke("M781 861Q918 855 1092 861T1355 842","#583764",8)+stroke("M776 858Q918 852 1092 858T1355 839","#ffbf80",1.93);
 for(let i=0;i<=31;i++)s+=R(851+i*16,858,4,26,"#563566");
 for(let i=0;i<12;i++)s+=E(520+100*i,869,145,2.25,"#ff9f86",.62);
 s+=R(0,876,W,11,"#191d41");
 for(let i=0;i<W;i+=2){
  let u=Math.abs(i-988),f=clamp(u/279),y=876-b(2,19)*f;
  s+=R(i,y,4,877-y,"#222047")+C(i,y,b(1,9)*f,"#242045")+
    C(i,y-b(.1,6)*f,b(1,4)*f,"#242046");
 }
 s+=R(0,880,W,5.5,"#121a32")+L(0,884,W,884,"#ff9d75",1,.68);
 for(let i=0;i<790;i++)s+=light(b(0,W),b(868,883),b(.29,1.53),pick(lights));
 return s;
}
function volcano(){
 const layers=[[867,183,1,"#b66383"],[724,244,1.15,"#915480"],[1144,244,.79,"#744a73"]];
 let s="";
 for(const [x,y,k,c] of layers){
  const z="M-542 0Q-357-16-205-85L-172-101L-110-148L-63-196L-36-221L-20-241L-12-236L-4-242L11-239L28-226L57-194L98-165L134-130L180-108Q339-12 565 0Z";
  s+=g(x,864,k,P(z,c));
  for(let i=0;i<55;i++){
   const a=b(15,285),q=b(.27,.95);
   let d=`M${x+a*k*q} ${864-k*(236-a*.75*q)}q${a*.13} ${a*.15} ${a*.43} ${a*.41}l-12 2Z`;
   s+=P(d,"#ff9988",b(.04,.20))
  }
 }
 return s
}
function palm(x,y,k,d,c){
 let s=P("M-8 0Q-23-84-3-160L4-160Q-9-86 9 0Z",c)+stroke("M-4 0Q-20-82 0-160",c,4);
 for(let a=0;a<9;a++){
  let f=a%2?1:-1,h=b(45,114),w=b(57,132),R=a*17-55;
  let leaves="";
  for(let i=0;i<38;i++){
   let t=i/38,px=w*t,py=-h*t*.92+h*t*t*.93,sz=(Math.sin(Math.PI*t)**.65)*b(10,27)+1;
   leaves+=P(`M${px} ${py-3}q8 4 ${2+sz*.24} ${sz+7}l-3 -11 -3 5Z`,c);
   leaves+=P(`M${px} ${py}q0 -3 ${sz} ${-sz*.65}l-8 9 4 -2Z`,c);
  }
  let s1=stroke(`M0 0Q${w*.5} ${-h*.47} ${w} 0`,c,3)+leaves;
  s+=`<g transform="translate(0 -159) scale(${f} 1) rotate(${R})">${s1}</g>`;
 }
 return `<g transform="translate(${x} ${y}) scale(${k*d} ${k})">${s}</g>`;
}
function pagoda(x,y,k,floors){
 let s=P("M-42 0V-11H-33V-21H-23V-57H23V-21H33V-11H42V0Z","#151634");
 for(let i=0;i<floors;i++){
  let y0=-36-i*17,w=48-2.95*i;
  s+=R(-w*.45,y0-22,w*.9,21,"#272244")
  s+=P(`M${-w} ${y0} Q${-w*.56} ${y0-6} ${-w*.4} ${y0-22}H${w*.4}Q${w*.58} ${y0-6} ${w} ${y0}Q0 ${y0+4} ${-w} ${y0}`,"#191732");
  s+=L(w*.40,y0-22,w*.89,y0-1,peach,.82,.94);
  s+=P(`M${-w} ${y0}l-3 -5 9 4H${w-6}l8 -4 -3 6 H${-w}Z`,"#181832")
 }
 let y0=-33-floors*17;
 s+=P(`M-13 ${y0}l13 -34 12 34Z`,"#111331")+C(0,y0-28,2,"#20182f");
 s+=each(3,i=>R(i*12-14,-27,2.1,8,"#ff9955"));
 return g(x,y,k,s)
}
function islands(){
 let s=ridge(785,44,"#e3897e",68,1)+volcano();
 s+=ridge(811,52,"#643f72",73,3)+ridge(841,52,"#443766",92,1);
 s+=ridge(857,23,"#363262",39,4);
 for(let i=0;i<115;i++)s+=light(b(0,W),b(840,862),b(.2,1.15));
 s+=P("M-18 879Q155 825 375 851T663 878L757 887H0Z","#211836");
 s+=P("M960 882Q1123 856 1297 866Q1487 803 1920 811V899H893Z","#1b1833");
 for(let [x,y,k] of [[232,849,.76],[266,849,.51],[1014,881,.51],[1054,880,.71],[1341,873,1.29],[1533,869,.81],[1738,827,1.18]])s+=palm(x,y,k,1,"#221934");
 for(let t of [[450,865,.62,5],[578,874,.91,9],[679,879,.58,4],[1160,879,.76,6],[1230,877,.51,3]])s+=pagoda(...t);
 s+=each(300,i=>C(i*2.5,853+24*(i/300)**2,b(3,14),"#201934"));
 s+=each(457,i=>C(i*2.15+983,874-40*(i/457)**2,b(4,11),"#1a1835"));
 for(let i=0;i<87;i++)s+=light(b(145,716),b(868,880),b(.7,1.6));
 return s;
}
function boat(x,y,k,dir){
 let s=P("M-44-9Q6-3 45-9L32 0H-31Z","#191633")+L(-44,-9,45,-9,"#ffd593",1.17)
 s+=P("M-21-12H30V-21H-19Z","#2d203a")+R(-22,-23,55,2,"#15193c")+R(-21,-18,46,3,peach)+L(-12,-23,-14,-32,"#171631",1.6);
 s+=each(7,i=>R(i*6.54-19,-19,1,5,navy))+light(-14,-32,1.28)+light(24,-23,1.2);
 s+=stroke("M-37 1Q6-1 33 2T139 2",gold,1.3,.66)+stroke("M-12 4Q60 7 113 5",peach,1.9,.74);
 return `<g transform="translate(${x} ${y}) scale(${k*dir} ${k})">${s}</g>`
}
function front(id){
 let s=boat(1213,920,.35,-1);
 if(!id)s+=boat(381,930,.38,-1);
 for(let side of [0,1]){
 let f=P("M-14 862Q82 949 207 991Q285 1045 569 1097H-14Z","#111635");
 for(let i=-8;i<=481;i+=2.87){
  let y=920+324*Math.pow(i/919+.025,.76);
  f+=C(i,y,b(4,21),"#101332");
  for(let k=0;k<5;k++){
   let cx=i+b(-15,19),cy=y-b(0,36)*(1-clamp(i/397));
   f+=E(cx,cy,b(2,7),b(2,7),"#111432");
   f+=P(`M${cx} ${cy+17}l${b(-14,13)} ${b(-24,-8)} -1 29Z`,"#111432");
  }
 }
 for(let i=0;i<49;i++){
  let x=b(-10,245),y=925+x*.64,len=b(14,94);
  for(let j=0;j<10;j++)f+=g(x,y,.7+rnd()*.29,P(`M0 0Q-15 -23 0 ${-len}Q-9 -26 8 -1Z`,"#101432"),b(-87,88));
 }
 if(id||side===1){
  f+=palm(46,989,1.68,1,"#101431");
  f+=palm(119,1012,.94,-1,"#101431");
 }
 s+=side?`<g transform="translate(1920,0) scale(-1,1)">${f}</g>`:f;
 }
 return s;
}
function svg(s){return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W*px}" height="${H*px}" viewBox="0 0 1920 1080">${s}</svg>`)}
async function draw(code){
 state=1513;let id=code==="bali";
 const {data,info}=await sharp(svg(defs(id)+sky(id)+(id?islands():sing()))).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const w=info.width,l=fl(shore*px),h=info.height;
 const watercolor=[24,32,74];
 let sx=(id?939:988)*px;
 for(let y=l;y<h;y++){
  const t=(y-l)/(h-l),k=.6+t*2;
  let d1=b(0,7)*k,d2=b(-5,5)*k,drift=b(-4,5)*k;
  for(let x=0;x<w;x++){
   if(rnd()<.18/k)drift=b(-5,5)*k;
   const shift=d2+drift+Math.sin(x*.047+y*.2)*d1;
   const ox=Math.abs(fl(x+shift))%w;
   let oy=Math.abs(fl(l-3-(y-l)*.95+shift*1.6+b(-1,1)*k));
   if(oy>=l)oy=l-(oy-l)-1;
   const dd=Math.abs(x-sx)/(w*.082),beam=Math.exp(-dd*dd*2.5);
   const fire=[255,150,101],lum=beam*(1-t*.84)*.65;
   for(let j=0;j<3;j++){
    let a=data[(oy*w+ox)*3+j],haze=[181,111,157][j];
    let c=(a*.72+.28*haze)*(1-.73*t)+watercolor[j]*(.73*t);
    data[(y*w+x)*3+j]=Math.min(c*(1-lum)+fire[j]*lum,255);
   }
  }
 }
 let s=defs(id);
 for(let i=0;i<10400;i++){
  let x=b(-8,W),y=b(shore,H),u=(y-shore)/(H-shore),a=u*.95+.4,len=b(2,21)*a;
  let within=Math.abs(x-sx/px)<b(29,91+u*33),c=within?pick(["#fff4a8","#ffc885",peach,"#ffca99"]):pick(["#ff926b","#c96898","#222260",navy,peach,"#eba0c7","#f88883"]);
  let o=b(.14,.58)*(1-.58*u)*(within?1.47:.85);
  s+=L(x,y,x+len,y+b(-.45,.4),c,b(.52,1.93)*a,o)
 }
 for(let i=0;i<170;i++){
  let y0=b(shore+8,H-37),x0=sx/px+(rnd()+rnd()-1)*112;
  s+=L(x0,y0,x0+b(3,29),y0,"#ffe0aa",b(.8,2.8),b(.28,.8))
 }
 s+=front(id);
 const finish=await sharp(data,{raw:info}).composite([{input:svg(s)}]).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const buf=finish.data,n=finish.info.channels;
 for(let y=0;y<h;y++){
  let v=y/h;
  for(let x=0;x<w;x++){
   let noise=(rnd()+rnd()-1)*(15+v*6);
   let shade=1-.14*Math.pow(2*x/w-1,4)-.29*clamp((v-.91)/.09);
   for(let j=0;j<3;j++){
    let p=n*(y*w+x)+j;
    buf[p]=fl(Math.max(0,Math.min(255,buf[p]*shade+noise)));
   }
  }
 }
 let file=path.join(out,code+'.webp');
 const small=await sharp(buf,{raw:finish.info}).removeAlpha().resize(1140).webp({quality:85,effort:5,smartSubsample:true}).toFile(path.join(out,code+"-s.webp"));
 console.log(code+" small",small.size);
 let res=await sharp(buf,{raw:finish.info}).removeAlpha().resize(2560).webp({quality:85,effort:5,smartSubsample:true}).toFile(file);
 console.log(code, res.size);
}
(async()=>{for(const c of process.argv.length>2?process.argv.slice(2):["bay","bali"])await draw(c)})().catch(e=>{console.error(e);process.exitCode=1});
