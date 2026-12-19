// Draw the three travel posters at 3x, with deterministic lights and ripples.
// Build dependency: sharp. The desktop app does not depend on Node or sharp.
const sharp=require("sharp"),fs=require("fs"),path=require("path");
const root=path.join(__dirname,".."),out=path.join(root,"ui"),assets=path.join(root,"assets");
let seed=42;
function r(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const between=(a,b)=>a+(b-a)*r(),int=(a,b)=>Math.floor(between(a,b+1)),pick=a=>a[int(0,a.length-1)],fix=x=>x.toFixed(2)
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const rect=(x,y,w,h,c,a=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" opacity="${a}"/>`
const circle=(x,y,d,c,a=1)=>`<circle cx="${x}" cy="${y}" r="${d}" fill="${c}" opacity="${a}"/>`
const line=(x,y,u,v,c,w=1,a=1)=>`<path d="M${x},${y}L${u},${v}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${a}"/>`
const shape=(d,c,a=1)=>`<path d="${d}" fill="${c}" opacity="${a}"/>`
const stroke=(d,c,w=1,a=1)=>`<path d="${d}" stroke="${c}" fill="none" stroke-width="${w}" opacity="${a}"/>`
const stops=colors=>colors.map(([x,c,o=1])=>`<stop offset="${x}%" stop-color="${c}" stop-opacity="${o}"/>`).join('')
const grad=(id,colors,end=1)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="${end}">${stops(colors)}</linearGradient>`
const radial=(id,colors)=>`<radialGradient id="${id}">${stops(colors)}</radialGradient>`
const spark=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})"><path fill="${c}" d="M0 -5Q.35 -.45 4 0Q.35 .45 0 5Q-.35 .45 -4 0Q-.35 -.45 0 -5"/></g>`
const p={
 SG:{sun:[277,147,32],sky:[[0,'#172752'],[31,'#5756a7'],[56,'#db799e'],[79,'#ffaf77'],[100,'#ffd797']],sea:['#b36390','#433981','#121727'],far:'#97558b',lay:'#644683',near:'#39316d',ink:'#191b42',edge:'#ffb289',light:'#ffdeb2',cloud:'#ffa48c',glow:'#ffb86e'},
 ID:{sun:[289,126,33],sky:[[0,'#122447'],[33,'#416297'],[66,'#de8586'],[86,'#ffb66e'],[100,'#ffdf98']],sea:['#aa6686','#37326a','#111827'],far:'#ad5b76',lay:'#804777',near:'#4a3262',ink:'#1b193f',edge:'#ffbb83',light:'#ffe9ab',cloud:'#ffae77',glow:'#ffbf6c'},
 globe:{sun:[297,132,36],sky:[[0,'#101f47'],[29,'#294b91'],[57,'#9065bf'],[78,'#f4889f'],[100,'#ffd09d']],sea:['#c4719e','#413877','#101827'],far:'#9b6499',lay:'#564594',near:'#353070',ink:'#181b42',edge:'#ffaaa5',light:'#ffe5be',cloud:'#ffbda1',glow:'#ffc391'}
}
function buildings(x0,x1,base,min,max,palette,lit){
 let b="";
 for(let x=x0;x<x1;){
  let w=between(3,13),h=between(min,max),y=base-h,c=pick(palette),side=between(.16,.45)*w;
  b+=rect(x,y,w,h,c)+rect(x+w-side,y,side,h,"#1a1136",.22)
  if(r()>.33)b+=rect(x+w*.15,y-3,w*.55,3.1,c)
  if(r()>.6)b+=line(x+w/2,y,x+w/2,y-between(2,9),c,.5)
  if(lit){
   for(let vy=y+2;vy<base-1;vy+=2.25)for(let vx=x+1;vx<x+w-1;vx+=2.1)if(r()>.46)b+=rect(vx,vy,between(.5,1.35),.67,pick(['#ffd595','#d28da9','#98c9ff','#ffe5be']),between(.35,.95))
   b+=rect(x,y,.55,h,"#ffb598",.44)
  }
  x+=w+between(-.5,2.3)
 }
 return b
}
function mountain(y,h,step,c,phase=0){
 let d=`M-5,193 L-5,${y} `
 for(let x=0;x<398;x+=step)d+=`L${x},${fix(y+h*(.45*Math.cos(x/24+phase)+.35*Math.sin(x/14+phase)+.2*(r()-.5)))} `
 return shape(d+"L396,193Z",c)
}
function wheel(x,y,size,c){
 let b=`<g transform="translate(${x} ${y}) scale(${size})">`;
 b+=stroke("M-10,25 0,0 10,25",c,1.5)+stroke("M-9,25 1,-1 10,25","#ffab98",.45)
 b+=`<circle r="20" stroke="${c}" fill="none" stroke-width=".85"/><circle r="19" fill="none" stroke="#e5acbf" stroke-width=".45"/>`
 b+=many(28,i=>`<g transform="rotate(${i*360/28})">${line(0,0,0,-20,c,.37,.86)}${rect(-1.35,-21,2.7,1.27,c)}${circle(0,-20.7,.43,"#ffe8bb")}</g>`)
 return b+circle(0,0,1.8,c)+'</g>'
}
function tree(x,y,s,c){
 let b=`<g transform="translate(${x} ${y}) scale(${s})">`;
 b+=shape('M-3 0 Q-1 -16 -7 -25 Q-11 -32 -20 -35 Q-2 -31 20 -35 C8 -31 2 -22 3 0Z',c)
 b+=`<ellipse cx="0" cy="-35" rx="21" ry="3.2" fill="#cb6993" stroke="#ffb5ad" stroke-width=".5"/>`
 b+=many(17,i=>{
  let d=(i-8)*2.6;
  return stroke(`M${d/10} 0 Q${d/5} -22 ${d} ${-34+Math.cos(i/8)*1.5}`,i%3?'#925590':'#ff8ca2',.5)
 })
 return b+stroke('M-6 -24Q0 -22 7 -24','#feb386',.75)+stroke('M-20 -35Q0 -29 20 -35','#ffce99',.8)+'</g>'
}
function singapore(t){
 let b=mountain(168,9,3,t.far);
 b+=buildings(-2,390,188,6,27,[t.far,'#93538e','#804c8c'])
 b+=buildings(-3,136,190,14,42,[t.lay,'#493877','#55397a'],true)
 b+=wheel(158,163,.86,t.lay)
 b+=buildings(125,393,191,5,19,[t.lay,'#493777'],true)
 b+=buildings(-8,102,191,13,54,[t.near,'#32285d','#412d62'],true)
 b+=shape('M41 189V133L50 127 59 131V189Z','#35285c')+line(50,127,50,116,t.near,.75)+circle(50,116,.8,'#ff9e99')
 for(let i=0;i<17;i++)b+=line(43,136+i*3,57,136+i*3,'#c486a8',.65,.63)
 // Three towers and the cantilevered SkyPark
 for (let i=0;i<3;i++){
  const x=213+i*31,y=126-i*3,h=186-y;
  b+=`<g transform="translate(${x} ${y})">`
  b+=shape(`M0 0 H19 L22 ${h} H4 Q-2 ${h-21} 0 0Z`,'#282555')
  b+=shape(`M0 0 H8 L8 ${h} H-4 Q1 25 0 0Z`,'#534179')
  b+=shape(`M15 0 H19 L22 ${h} H17Z`,'#39336b')
  for(let k=2;k<h-3;k+=1.95){
   b+=line(-1.5*k/h,k,7.5,k,pick(['#e39dad','#ffa793','#78a1df']),.56,.83)
   for(let a=0;a<4;a++) if(r()>.27)b+=rect(9+k*.04+a*2.45,k,1.65,.53,pick(['#e19bb0','#ffc584','#a3aad7']),between(.29,.97))
  }
  b+=stroke(`M0,0 Q1,25 -4,${h}`,t.edge,.85)+'</g>'
 }
 b+=shape('M201 122 Q255 111 317 112 C318 116 313 119 305 120 L217 128 Q206 128 201 122Z','#232047')
 b+=shape('M201 122 Q255 111 317 112 L314 114 Q266 114 202 124Z','#523366')
 b+=stroke('M202 122 Q253 111 317 112',t.light,.85)+stroke("M209 126L309 117","#ff9e86",.68)+rect(249,111,16,4,'#49305f')
 b+=many(50,i=>{let x=210+i*1.98;return circle(x,116+.00083*(x-307)**2-r()*2.3-3.5,between(.3,1.35),'#3c2856')})
 b+=stroke('M197 186 Q240 167 318 177',t.ink,3)+stroke('M197 184Q240 165 318 175',t.edge,.8)
 // Lotus-shaped museum at the waterfront
 b+=shape("M187,186Q170,181 165,165 Q174,164 181,172 Q179,164 186,157 Q195,162 195,172 Q203,164 211,166 Q206,182 195,186Z","#c889ad")
 b+=shape("M188,186Q173 178 165 165Q181 168 188 186Z","#ffe1c6")
 b+=shape("M190 186 Q183 168 186 157 Q195 167 190 186 M192 185 Q197 167 211 166Q209 179 192 185Z","#ffc0ab")
 b+=rect(183,184,16,4,t.near)
 b+=stroke("M306 164 Q330 171 369 144","#44254c",2)+stroke("M306 163 Q330 170 369 143","#ffab93",.85)
 b+=tree(324,190,1,t.near)+tree(353,189,1.68,t.ink)+tree(382,191,1.12,t.ink)
 b+=many(200,i=>circle(i*2,190,between(1,6),pick([t.ink,t.ink,t.near])))
 b+=rect(0,189,386,5,t.ink)
 b+=many(136,()=>rect(between(0,386),between(187,191),between(.6,2.2),between(.5,1.3),pick([t.edge,t.light,'#d495ae']),r()*.88+.12))
 return b
}
function palm(x,y,h,c,dir=1){
 let b=`<g transform="translate(${x} ${y}) scale(${dir*h/90} ${h/90})">`
 b+=shape("M0 0H6Q-3 -59 11 -83H8Q-7 -60 0 0",c)
 for(let i=0;i<10;i++){
  b+=`<g transform="translate(10,-82) rotate(${(i<5?i*22-55:(i-5)*24+123)}) scale(${between(.65,1.2)},${i<5?1:-1})">`
  b+=shape("M0 0 Q21 -12 43 12 L27 4L31 8L20 1L21 5L14 1L15 3Z",c)
  b+=many(13,k=>{let x1=6+k*2.55,y1=.017*(x1-15)**2-2.8;return shape(`M${x1} ${y1}q1 1 8 10 l-4 -10Z`,c)})
  b+='</g>'
 }
 return b+'</g>'
}
function temple(x,y,h,c,levels=7){
 let b=`<g transform="translate(${x},${y}) scale(${h/94})">`+rect(-11,-33,22,31,c)+rect(-18,-6,36,6,c)+rect(-14,-11,28,5,c)
 b+=rect(-3,-91,6,65,c)+line(0,-86,0,-100,c,1.3)+circle(0,-95,1.6,c)
 for(let i=0;i<levels;i++){
  let w=6+2.65*i,dy=-89+i*65/levels
  b+=shape(`M${-w*.38} ${dy} Q${-w*.7} ${dy+8} ${-w} ${dy+8} Q-7 ${dy+12} ${w} ${dy+8} Q${w*.72} ${dy+8} ${w*.38} ${dy}Z`,c)
  b+=line(-w,dy+8,-w*.38,dy,'#fb9d74',.57,.86)
 }
 return b+rect(-6,-15,3,5,"#f29865")+rect(3,-15,3,5,"#e78769")+"</g>"
}
function indonesia(t){
 let b=mountain(164,18,6,t.far)
 b+=shape("M31 182Q81 146 105 143L131 122 148 118 160 124 179 130 221 162 301 185Z","#a45476")
 b+=shape("M63 180L146 120 129 143 112 151 100 164Z","#ce7579")
 b+=shape("M87 189Q167 163 213 114L233 95 247 96 275 123 319 157 370 184Z",t.lay)
 b+=shape("M240 96L247 96 270 118 291 140 323 160 291 150 262 127 254 113 252 123 234 105 239 117 219 126Z","#cc777b")
 b+=stroke("M153 161Q194 140 233 95L247 96 307 151",t.edge,.8)
 b+=shape("M0 155Q92 120 147 156T246 162Q287 143 389 128V193H0Z","#76416c",.85)
 b+=mountain(165,14,4,t.near,2)
 b+=mountain(178,12,3,"#3b2e59",.8)
 b+=many(145,i=>circle(i*2.8,184+4*Math.cos(i*.2),between(1,3.6),t.near))
 b+=many(93,i=>circle(i*4.3,184+between(-1,3),between(.2,.9),t.light,between(.3,.94)))
 b+=temple(212,189,48,"#352749",5)+temple(274,193,81,t.ink,9)+temple(319,191,55,t.ink,7)+temple(188,189,26,t.ink,3)
 b+=shape("M136 193Q191 181 238 186Q328 182 386 170V196H123Z",t.ink)
 b+=many(83,i=>circle(171+i*2.7,189,between(1,5),t.ink))
 b+=palm(379,188,86,t.ink,-1)+palm(389,191,63,t.ink,-1)+palm(9,198,68,t.ink,1)
 return b
}
function general(t){
 let b=mountain(157,19,3,t.far,1)+mountain(166,12,5,t.lay,5)
 b+=shape("M112 190Q162 177 184 153T229 145T270 151T302 135Q355 120 395 78V193Z",t.near)
 b+=shape("M0 141Q47 146 80 165T139 183L162 192H0Z",t.near)
 b+=shape("M217 192L251 184 263 176 306 165 353 146 386 152V193Z",t.ink)
 b+=shape("M0 154L35 163 64 184 115 193 H0Z",t.ink)
 for(let i=0;i<65;i++){
  let x=259+i*2,y=176-(x-259)*.25,h=between(2,15)
  b+=shape(`M${x-3} ${y+3}l3 ${-h} 3 ${h}Z`,t.ink)
 }
 b+=shape('M270 185L274 124H286L290 180Z',"#241f4d")+shape('M270 179L274 124H279L277 178Z','#eb8499')
 b+=rect(271,132,16,4,t.ink)+rect(269,123,21,4,t.ink)+rect(273,110,14,14,t.ink)+rect(275,112,10,9,'#ffdaa1')
 b+=shape("M269 111L280 102 290 111Z",t.ink)+line(280,107,280,99,t.ink)+circle(280,100,1.2,t.ink)
 b+=shape("M277,113L44,83 56,140 277,118Z","#ffebbd",.17)
 b+=circle(280,117,18,"url(#beacon)")
 b+=shape("M196 189L210 190 205 193H198ZM201 172V188H193Z",t.ink)
 return b
}
function poster(name) {
 const t=p[name], [sx,sy,sr]=t.sun
 let b=`<svg xmlns="http://www.w3.org/2000/svg" width="1158" height="780" viewBox="0 0 386 260"><defs>${grad('sky',t.sky)}${grad('sea',[[0,t.sea[0]],[33,t.sea[1]],[92,t.sea[2]]])}${grad('shade',[[0,"#101422",0],[18,"#101422",.12],[72,"#101422",.85],[100,"#101422"]])}${radial('haze',[[0,t.glow,.96],[55,t.glow,.29],[100,t.glow,0]])}${radial('beacon',[[0,'#fff8da'],[12,'#ffeb99',.65],[100,'#ffab7a',0]])}${grad('sun',[[0,'#fffbdc'],[100,'#ffc795']])}</defs>`
 b+=rect(0,0,386,194,"url(#sky)")
 b+=circle(sx,sy,120,"url(#haze)")
 b+=many(95,i=>circle(between(0,386),between(0,126),between(.2,.76),'#fff4de',between(.27,.83)))
 b+=spark(189,48,.77,"#f2eaff")+spark(304,68,.47,"#faf2d8")+spark(64,64,.44,"#fff")
 b+=circle(sx,sy,sr,"url(#sun)")+circle(sx,sy,sr+5,"#fff1b4",.1)
 b+=many(47,()=>{
   let x=between(-80,390),y=between(84,184),w=between(8,75),h=between(1,5)
   return shape(`M${x} ${y}q${w*.38} ${-h*.6} ${w*.53} ${-h}q${w*.26} ${-h*.5} ${w*.47} ${h}l-${w*.84} 1Z`,t.cloud,between(.06,.26))
 })
 b+=many(20,()=>line(between(-10,344),between(99,185),between(156,415),between(95,196),t.light,.25,.088))
 if(name==="SG")b+=singapore(t);else if(name==="ID")b+=indonesia(t);else b+=general(t)
 b+=rect(0,193,386,67,"url(#sea)")
 b+=many(1350,()=>{
  let x=between(-5,386),y=between(193,252),w=between(.6,10)*(1+(y-193)/50),op=between(.1,.61)*(1-(y-193)/69)
  let highlight=Math.abs(x-sx)<r()*(yj(y)+12)
  function yj(y){return (y-185)/2}
  return rect(x,y,w,between(.24,1.02),highlight?pick([t.light,t.edge,"#f6a296"]):pick([t.near,t.ink,t.edge,t.cloud]),op)
 })
 if(name!=="SG"){
  b+=shape("M0 193Q21 191 61 210T166 236L386 234V260H0Z",t.ink)
  b+=shape("M386 191Q353 197 339 217T232 240H386Z",t.ink)
  b+=many(65,i=>circle(i*1.35,193+i*.42,between(.3,4),t.ink))
 }
 b+=rect(0,190,386,70,"url(#shade)")
 return b+"</svg>"
}
async function paint(name){
 const src=poster(name)
 const {data,info}=await sharp(Buffer.from(src)).removeAlpha().raw().toBuffer({resolveWithObject:true})
 for(let i=0;i<data.length;i+=3){
  let grain=(r()+r()-1)*9.5
  for(let j=i;j<i+3;j++)data[j]=Math.min(255,Math.max(0,Math.round(data[j]+grain)))
 }
 await sharp(data,{raw:info}).png({compressionLevel:9}).toFile(path.join(out,name+".png"))
}
function emblem(active,c="#000",w=1.75){
 return `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"><circle cx="12" cy="12" r="9.65"/><path d="M2.4 12Q12 15 21.6 12 M12 2.35C5 7 5 17 12 21.65C19 17 19 7 12 2.35Z" transform="rotate(31 12 12)"/></g>${active?circle(12,12,6.25,c):""}`
}
async function icons(){
 for(let active of [true,false]){
  let svg=`<svg width="76" height="76" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${emblem(active)}</svg>`
  await sharp(Buffer.from(svg)).png().toFile(path.join(assets,active?"Connected.png":"Menu.png"))
 }
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>
 ${grad('bg',[[0,"#1a2563"],[32,"#4d52a8"],[64,"#c97eb8"],[84,"#ff957d"],[100,"#ffbe89"]])}
 ${grad('glass',[[0,'#fff',.22],[70,'#fff',0]])}${grad('ink',[[0,"#fbfbfb"],[50,"#fff7db"],[100,"#9cf2de"]])}
 <clipPath id="cut"><rect x="100" y="100" width="824" height="824" rx="188"/></clipPath>
 </defs><rect x="100" y="114" width="824" height="824" rx="188" fill="#0b0d31" opacity=".13"/>
 <g clip-path="url(#cut)"><rect width="1024" height="1024" fill="url(#bg)"/>
 ${many(65,i=>circle(between(100,924),between(100,800),between(1,3),"white",r()*.7+.2))}
 <path d="M100 260Q500 569 951 326L948 0H90Z" fill="url(#glass)"/>
 <g transform="translate(512 512) rotate(27)" fill="none" stroke="url(#ink)" stroke-width="36" stroke-linecap="round">
 <circle r="280"/><ellipse rx="132" ry="280"/><path d="M-280 0 Q0 119 280 0" stroke="#fff8e4"/></g>
 <g transform="translate(747 277)"><path d="M0 -96Q11 -10 89 0Q10 12 0 96Q-11 12 -89 0Q-11 -11 0 -96" stroke="#4c4b96" stroke-width="32" stroke-linejoin="round" fill="#fff4cd"/>${spark(0,0,21,"#fff8db")}</g>
 </g><rect x="102" y="102" width="820" height="820" rx="186" fill="none" stroke="white" stroke-opacity=".22" stroke-width="4"/></svg>`
 fs.writeFileSync(path.join(assets,'AppIcon.svg'),svg)
 const png=await sharp(Buffer.from(svg)).png().toBuffer()
 fs.writeFileSync(path.join(assets,'AppIcon.png'),png)
 let chunks=[]
 for(const [key,sz] of Object.entries({icp4:16,icp5:32,icp6:64,ic07:128,ic08:256,ic09:512,ic10:1024,ic11:32,ic12:64,ic13:256,ic14:512})){
  let d=await sharp(png).resize(sz).png().toBuffer()
  let head=Buffer.alloc(8);head.write(key);head.writeUInt32BE(8+d.length,4);chunks.push(head,d)
 }
 let payload=Buffer.concat(chunks),head=Buffer.alloc(8);head.write("icns");head.writeUInt32BE(8+payload.length,4)
 fs.writeFileSync(path.join(assets,'Meridian.icns'),Buffer.concat([head,payload]))
}
(async()=>{for(let n of ["SG","ID","globe"])await paint(n);await icons()})().catch(e=>{console.error(e);process.exitCode=1})
