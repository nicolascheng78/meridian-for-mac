// UI review on simulated native events. No fixtures are included in the app.
const {webkit,chromium}=require("playwright"),path=require("path"),fs=require("fs"),{pathToFileURL}=require('url'),sharp=require("sharp")
const output=path.resolve(__dirname,"../../scratch/screens");
const locations=[{id:"sg",country:"SG",host:"192.0.2.18",port:443,ready:true,expires:1895940967,city:"Singapore"},{id:"id",country:"ID",host:"192.0.2.91",port:443,ready:true,expires:1895940967,city:"Jakarta"}];
function sampleReport(server=false){
 const labels=["Client identity and destination","Client certificate lifetime","TLS 1.3 and server authentication","Tunnel routing and IPv6 settings","Local credential storage"];
 if(server)labels.push("VPN service and listener","Server configuration matches","VPN certificate authority matches","Private server key permissions","Server certificate and expiry","Meridian firewall and forwarding","Password sign-in disabled by default","Root password login restricted","No restart request found","OpenVPN matches cached update list");
 const findings=labels.map((name,i)=>({name,status:i===11?"review":"pass",explanation:i===11?"Passwords may be enabled. Use a unique password and restrict SSH in your provider firewall. Test a key and recovery access before changing sign-in settings.":"This check passed."}));
 const lines=findings.map(f=>f.name+" — "+f.status);
 const preview="Saved Mac VPN configuration\n"+lines.slice(0,5).join("\n")+"\n\n"+(server?"Read-only VPS checks\n"+lines.slice(5).join("\n"):"VPS not checked.")+"\n\nNo kill switch. Cloud firewall, live leaks and host integrity not verified.";
 return {kind:"safety",id:"sg",token:server?"fixture-2":"fixture-1",at:1797679380,server,findings,preview};
}
const mock=async page=>{
 await page.addInitScript(()=>{
  window.calls=[];
  window.webkit={messageHandlers:{meridian:{postMessage(m){window.calls.push(m);
   if(m.type==="hello")queueMicrotask(()=>{meridianReceive({kind:"prefs",login:false,hasKey:false});meridianReceive({kind:"state",locations:[],setupId:"",active:"",phase:"idle",down:0,up:0})})
   if(m.type==="clearIdentity")meridianReceive({kind:"identity",chosen:false});
  }}}};
 })
 page.on("pageerror",err=>console.error("js ERROR",err));page.on("console",m=>{if(m.type()==="error")console.log(m.text())})
 const resources=process.env.MERIDIAN_RESOURCES||path.join(__dirname,"..");
 if(page.context().browser().browserType().name()==="chromium"){
  // Managed Chromium can forbid file navigation. An in-memory fixture
  // provides only the exact resource files. There is no HTTP server.
  await page.route("https://meridian.test/**",r=>{
   const name=new URL(r.request().url()).pathname.slice(1);
   if(name==="Help.html")return r.fulfill({path:path.join(resources,process.env.MERIDIAN_RESOURCES?name:"docs/Help.html")});
   if(/^ui\/[\w.-]+\.(css|html|js|png)$/.test(name))return r.fulfill({path:path.join(resources,name)});
   return r.fulfill({status:404,body:""});
  });
  await page.goto("https://meridian.test/ui/index.html")
 }else await page.goto(pathToFileURL(path.resolve(resources,"ui/index.html")).href);
}
async function create(which='webkit',height=608,dpr=2){
 const browser=which==="chromium"?await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]}):await webkit.launch()
 const page=await browser.newPage({viewport:{width:386,height},deviceScaleFactor:dpr,reducedMotion:"reduce"})
 page.setDefaultTimeout(3000)
 try{await mock(page)}catch(e){await browser.close();throw e}
 return {browser,page}
}
async function snapAll(){
 fs.mkdirSync(output,{recursive:true});const which=process.env.ENGINE||"webkit";
 let {browser,page}=await create(which);
 try{
 const shots=[];
 const capture=async name=>{
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))});
    let file=path.join(output,name+".png");await page.screenshot({path:file,caret:"initial"});shots.push(file);
    const metrics=await page.evaluate(()=>[...document.querySelectorAll('.page:not([hidden]), .page:not([hidden]) [id]')].filter(n=>!n.hidden&&n.clientWidth&&(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)).map(n=>[n.id,n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]));
    console.log(name,JSON.stringify(metrics));
 };
 const click=action=>page.locator("button[data-do="+action+"]:visible").first().click();
 await capture("first");
 await click("primary");await capture("add");
 const state={kind:"state",phase:"idle",setupId:"",active:"",started:0,locations};
 const emit=m=>page.evaluate(m=>window.meridianReceive(m),m);
 await page.fill("#host","93.184.216.34");await click("review");await page.locator("#reviewData .detail b").first().evaluate(n=>n.textContent="203.0.113.42");await capture("review");await click("editDraft");
 await emit({kind:"identity",chosen:true});await page.fill("#user","ubuntu");await click("review");
 await page.locator("#reviewData .detail b").first().evaluate(n=>n.textContent="203.0.113.42");await capture("guided");await click("install");
 const installing={...state,locations:[{...locations[0],ready:false,host:"203.0.113.42"}],setupId:"sg"};
 await emit({...installing,progress:{step:"verify",algorithm:"ED25519",fingerprint:"SHA256:Vc5zKx9Z7CNg4h8YFeHVbKJze4nEgJAhHxUb7Qs2SVM"}});
 await capture("fingerprint");
 await emit({...installing,progress:{step:"install"}});await capture("installing");
 await emit(state);await capture("idle");
 await click("safety");await emit(sampleReport());await capture("safety");
 await click("inspect");await capture("vpscheck");await emit(sampleReport(true));await capture("report");
 await page.locator(".finding summary").first().click();await capture("finding");
 await click("previewReview");await capture("aiPreview");
 await emit({kind:"prefs",hasKey:true,login:false});await click("reviewSend");
 await emit({kind:"reviewDone",id:"sg",token:"fixture-2",text:"Review the SSH sign-in policy first. Passwords may still be allowed.\n\nCheck that you can sign in with your key in another window and that you have recovery access through the provider console before changing any settings.\n\nThe other checks passed, but they can’t prove the server is free of compromise."});await capture("aiResult");
 await click("reviewSend");await click("home");
 await emit({kind:"prefs",hasKey:false,login:false});
 const live={...state,active:"sg",phase:"connected",started:Math.floor(Date.now()/1000)-3032,down:815300000,up:35160000};
 await emit(live);await capture("sg");
 await emit({...live,active:"id",exit:{ipMatch:true,countryMatch:true,address:"192.0.2.91",country:"ID"}});await capture("id");
 await click("exit");await capture("exit");await page.keyboard.press("Escape");
 await click("settings");await capture("settings");await click("home");
 await click("chat");await capture("chat");await emit({kind:"prefs",hasKey:true,login:true});await capture("chatkey");
 await emit({kind:"question",text:"How much data do I need for YouTube?"})
 await emit({kind:"answer",text:"For one hour a day at 1080p, plan on about 68 GB of video per month. Allow extra for browsing and background traffic.\n\nA 500 GB plan is a comfortable start. Check if your provider counts uploads and downloads."});await capture("answer");
 const resized=await Promise.all(shots.map(p=>sharp(p).resize(386,608).png().toBuffer()))
 let cols=3,w=386,h=608
 const grid=sharp({create:{width:cols*(w+14)+14,height:Math.ceil(resized.length/cols)*(h+14)+14,channels:3,background:"#586473"}}).composite(resized.map((input,i)=>({input,left:14+(i%cols)*(w+14),top:14+Math.floor(i/cols)*(h+14)})))
 await grid.png().toFile(path.join(output,"all-"+which+".png"))
 }finally{await browser.close()}
}
module.exports={mock,create,locations,output,sampleReport}
if(require.main===module)snapAll().catch(e=>{console.error(e);process.exitCode=1})
