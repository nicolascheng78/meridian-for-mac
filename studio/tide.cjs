/* Draw the animated layers on the same coordinate grid as dusk.cjs.
   The result is inline and includes a complete still frame without JavaScript. */
const fs=require('node:fs'), path=require('node:path');
const index=path.resolve(__dirname,'../docs/index.html');
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const pair=(x,y,inside)=>`<g transform="translate(${x} ${y})">${inside}</g>`;
const star='<path fill="#fff5de" d="M0-6Q.4-.4 4 0Q.45.6 0 6Q-.5.6-4 0Q-.5-.6 0-6"/>';
function stars(){
  const points=[[75,315,.75],[740,130,.74],[1012,236,1],[1072,552,.51],[438,89,.46],[110,643,.62],[823,457,.65],[1873,621,.9],[1628,118,.7],[1782,348,.61],[964,388,.44],[53,80,.63]];
  return points.map(([x,y,s],i)=>pair(x,y,`<g transform="scale(${s})"><g class="anim twinkle t${i%4}"><circle r="15" fill="url(#haze)"/>${star}</g></g>`)).join('');
}
function meteor(x,y,scale,angle,number){
  return pair(x,y,`<g transform="rotate(${angle}) scale(${scale})">
    <g class="anim meteor m${number}">
      <path d="M195 0 0 1.2 0-1.2Z" fill="url(#tail)"/>
      <circle r="11" fill="url(#haze)"/>
      <circle r="1.6" fill="#fff7db"/>
    </g>
  </g>`);
}
function flyer(){
  // Foreground canopy and road mask the lower right of the rotating wheel.
  const spokes=repeat(32,i=>`<use href="#capsule" transform="rotate(${i*11.25})"/>`);
  return `<g class="city" clip-path="url(#canopy)">
    <g transform="translate(1114 801)">
      <g class="anim wheel">${spokes}</g>
      <circle r="4.3" fill="#523257"/><circle r="1.8" fill="#ffefbe"/>
    </g>
  </g>`;
}
function birds(){
  // Stagger wing beats within a loose V silhouetted above the lake.
  return `<g class="mountain"><g class="anim flock">`+
    [[0,0,1],[-23,-7,.75],[-40,-18,.86],[-23,11,.71],[-51,18,.86],[-75,21,.69]]
    .map(([x,y,k],i)=>pair(x,y,`<g transform="scale(${k})"><use href="#wings" class="anim beat t${i%4}"/></g>`)).join('')+
    '</g></g>';
}
function ripples(){
  let seed=801;
  function random(){seed = Math.imul(48271,seed)>>>0;return seed/4294967296}
  return `<g class="light-path" fill="none" stroke-linecap="round">`+
    repeat(8,i=>{
      const lines=repeat(14,()=>{
        const t=random();
        const x=988+(random()+random()-1)*(64+t*100);
        return `M${x.toFixed(1)} ${(896+t*161).toFixed(1)}h${(3+random()*(14+t*15)).toFixed(1)}`;
      });
      return `<path class="anim reflection wave-${i}" stroke="${['#fff8c2','#ffcc7e','#fff2ad','#ffc2a7'][i%4]}" stroke-width="${i%3===0?2:1.5}" d="${lines}"/>`;
    })+'</g>';
}
function ferry(){
  return `<g class="anim ferry">
    <g transform="scale(.82)">
      <g stroke-linecap="round" fill="none">
        <path stroke="#34203c" opacity=".5" stroke-width="3" d="M-33 1h77"/>
        <path class="anim wake" stroke="#ffdc9d" stroke-width="1.7" d="M-38 1q19 2 73 0t103 2M-16 4q55 3 116 1m11-1h9"/>
        <path class="anim wake-far" stroke="#ffc3a3" stroke-width="2" d="M-6 8h28m17 0h39m-96 5h42m-32 4h32m-33 5h13"/>
      </g>
      <g class="anim bob">
        <path fill="#191633" d="M-44-9H45L32 0H-32Z"/>
        <path fill="#2d203a" d="M-25-10H32V-23H-20Z"/>
        <path stroke="#15193c" stroke-width="2" d="M-23-23H34M-12-23l-2-10"/>
        <path stroke="#ffdc9d" stroke-width="1.35" d="M-44-9H45"/>
        <path stroke="#ffc087" stroke-width="4" stroke-dasharray="5.4 1.5" d="M-20-17H29"/>
        <circle cx="-14" cy="-33" r="2" fill="#ffe3a2"/>
        <circle class="anim beacon" cx="-14" cy="-33" r="10" fill="url(#haze)"/>
        <circle cx="28" cy="-24" r="1.5" fill="#ffded0"/>
      </g>
    </g>
  </g>`;
}
const layers=`<!-- Begin moving illustration -->
          <svg class="moving" viewBox="0 0 1920 1080" preserveAspectRatio="none" focusable="false">
            <defs>
              <radialGradient id="haze"><stop stop-color="#fff5c3" stop-opacity=".75"/><stop offset="1" stop-color="#ffe3d9" stop-opacity="0"/></radialGradient>
              <linearGradient id="tail"><stop stop-color="#fff7d6" stop-opacity=".86"/><stop offset="1" stop-color="#d2dfef" stop-opacity="0"/></linearGradient>
              <clipPath id="canopy"><path d="M1050 733H1180V779L1151 782Q1111 786 1146 793L1163 805V854H1050Z"/></clipPath>
              <g id="capsule"><path stroke="#613966" stroke-width=".96" opacity=".87" d="M0-3V-56"/>
                <rect x="-3.5" y="-59" rx="1" width="7" height="3.7" fill="#4d315e"/>
                <circle cy="-57" r="1.2" fill="#fff6ca"/></g>
              <path id="wings" d="M0 1Q-5-5-11-3Q-6-4 0-1Q4-6 11-5Q5-4 0 1Z" fill="#362743"/>
            </defs>
            ${stars()}
            ${meteor(1232,153,1,-29,1)}
            ${meteor(388,85,.66,-31,2)}
            ${meteor(1903,203,.85,-23,3)}
            ${flyer()}
            ${birds()}
            ${ripples()}
            ${ferry()}
          </svg>
          <!-- End moving illustration -->`;
const existing=fs.readFileSync(index,'utf8');
const marker=/<!-- Begin moving illustration -->[\s\S]*?<!-- End moving illustration -->/;
if(!marker.test(existing))throw Error('Missing artboard');
fs.writeFileSync(index,existing.replace(marker,()=>layers));
