// Website assets from the exact Meridian release. Run node studio/assets.cjs /path/to/release
const sharp=require('sharp'), fs=require('fs'), path=require('path'), crypto=require('node:crypto');
const read=(p)=>fs.readFileSync(path.join(process.argv[2]||path.resolve(__dirname,'../..'),p));
const home=path.resolve(__dirname,"../docs");
const write=(p,b)=>fs.writeFileSync(path.join(home,p),b);
const digest=(body,type="hex")=>crypto.createHash('sha256').update(body).digest(type);
async function assets(){
 const expected = ['Meridian-Mac.zip','Meridian-Full-Source.zip','Meridian-Guide.html'];
 const manifest = read('SHA256SUMS.txt').toString().trim().split(/\r?\n/);
 const verified = expected.map(name=>{
   const bytes=read(name), line=digest(bytes)+'  '+name;
   if (!manifest.includes(line))throw Error('Missing or incorrect checksum for '+name);
   return {name,bytes,line};
 });
 for(const item of verified)write('downloads/'+item.name,item.bytes);
 write('downloads/SHA256SUMS.txt',verified.map(item=>item.line).join('\n')+'\n');
 for(const name of ['SG','ID']){
   write("assets/"+name+".webp",await sharp(read("Meridian/ui/"+name+".png")).resize(840).webp({quality:92,effort:6,smartSubsample:true}).toBuffer());
 }
 write('assets/mark.png',await sharp(read('Meridian/assets/AppIcon.png')).resize(180).png().toBuffer());
 write('downloads/TESTING.txt',read('Meridian/TESTING.md'));
 // Bring the Mac's offline manual to the browser, with links back to the product page,
 // URL history, accessible sizing and a direct download of the offline original.
 let guide=read('Meridian-Guide.html').toString('utf8');
 const inline=guide.match(/<script>([\s\S]*?)<\/script>/)[1];
 let script=inline.replace('function showTopic(id){',`function showTopic(id, fromHistory=false){
 if(!fromHistory && (location.hash.slice(1)||"start")!==id){
   try{history.pushState({}, "", "#"+id)}catch{}
 }
`).replace('estimate();showTopic(location.hash.slice(1)||"start");',`addEventListener('popstate',()=>showTopic(location.hash.slice(1)||'start',true));
estimate();showTopic(location.hash.slice(1)||"start",true);`);
 script=script.replace(" +\" →\"","").replaceAll(" →\"","\"");
 guide=guide.replace('<script>'+inline+'</script>','<script>'+script+'</script>').replace(/sha256-[a-zA-Z0-9+/=]+/, 'sha256-'+digest(script,'base64'))
 .replace("img-src data:;","img-src data: 'self'; font-src 'self';")
 .replace('<title>', '<link rel="icon" href="assets/mark.png"><title>')
 .replace('<div class="identity">','<a class="identity" aria-label="Meridian homepage" href="./index.html">')
 .replace('<span>Help & FAQ</span></div></div>','<span>Back to home</span></div></a>')
 .replace('<div class="side-bottom"><i></i> Offline guide <span>1.0</span></div>','<a class="side-bottom" href="downloads/Meridian-Guide.html" download="Meridian-Guide.html">Save offline guide</a>')
 .replace('<span id="offline">Available offline</span>','<a id="offline" href="downloads/Meridian-Guide.html" download="Meridian-Guide.html">Save guide</a>')
 .replaceAll(' <em>→</em>','').replaceAll('<em>→</em>', '')
 .replace('  <div class="two">', `  <div class="note"><b>Before you rent a server</b>
    <p>This preview hasn’t been tested on a Mac. Apple hasn’t notarized it, and there’s no kill switch. Read the <a href="downloads/TESTING.txt">test record</a> and run <a href="#maccheck">Check this Mac</a> first.</p>
  </div>
  <div class="two">`)
 .replace('<div class="recipe"><span>Good starting plan', `<p class="preflight">Mac testing is still pending. Before paying, <a href="#maccheck">check your Mac</a> and read the <a href="downloads/TESTING.txt">test record</a>.</p>
  <div class="recipe"><span>Good starting plan`)
 .replace('id="prev" aria-label="Previous topic">←','id="prev" aria-label="Previous topic">‹')
 .replace('id="next" aria-label="Next topic">→','id="next" aria-label="Next topic">›')
 .replace('</style>',`
 @font-face{font-family:DM;src:url(assets/dm.woff2) format("woff2");font-weight:100 900;font-display:swap}
 :root{font-family:DM,-apple-system,sans-serif;font-size:16px}
 .identity{color:white;text-decoration:none}.identity:hover span{text-decoration:underline}
 .identity span,.side-bottom{font-size:13px}
 nav a,.search input{font-size:14px}
 .toolbar{font-size:14px}
 .toolbar button{width:38px;height:38px;font-size:23px}
 #offline{font-size:14px;display:none}
 aside{background:#131f39}
 p,li,article p,.lead{font-size:1rem}
 button{min-height:38px}
 nav strong{font-size:12px}
 .calc select{appearance:auto;padding-inline-end:8px}
 @media(max-width:740px){.search kbd{display:none}.search{padding:0 8px;gap:5px}.search input,.calc select{font-size:16px}.calc select{padding-left:7px}}
 @media(max-width:359px){.search input::placeholder{font-size:14px}.search{padding:0 6px}.search svg{width:14px}.calc select{font-size:15px}}
 @media(max-width:740px){.identity span{display:block;font-size:12px}nav a{font-size:14px}.search{flex:1;min-width:0}#offline{font-size:13px;display:block}}
 @media(max-width:440px){#offline{max-width:5em} .toolbar{gap:4px} .toolbar button{width:30px} .identity img{width:30px;height:30px} .identity b{font-size:15px}}
 </style>`);
 write("guide.html",guide);
 console.log("Verified app and source archives. Prepared the guide and website assets.");
}
assets().catch(e=>{console.error(e);process.exitCode=1})
