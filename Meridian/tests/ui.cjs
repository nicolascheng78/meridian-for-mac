// Drive the same local WebKit assets as the app, with explicit synthetic
// messages for native actions. No real accounts, network or secrets.
const {create,locations,sampleReport}=require("./capture.cjs");
const assert=require("node:assert/strict"),path=require("path"),{pathToFileURL}=require("url");
const idle={kind:"state",phase:"idle",active:"",started:0,setupId:"",locations};
const live={...idle,phase:"connected",active:"sg",started:Math.floor(Date.now()/1000)-120,up:17000,down:2500000};
const setup={...idle,setupId:"sg",locations:[{...locations[0],host:"93.184.216.34",ready:false,setupUser:"ubuntu",setupPort:2222}]};
async function check(which,height){
 const {browser,page:p}=await create(which,height,1);
 try{
  p.setDefaultTimeout(3600);
  const errors=[],remote=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https?:\/\/(?!meridian\.test\/)/,r=>{remote.push(r.request().url());return r.abort()});
  const emit=m=>p.evaluate(m=>window.meridianReceive(m),m);
  const action=name=>p.locator("button:visible[data-do="+name+"]").first().click();
  const calls=type=>p.evaluate(t=>calls.filter(x=>x.type===t),type);
  const last=async t=>(await calls(t)).at(-1);
  const text=id=>p.locator("#"+id).textContent();
  const screen=async id=>{
    assert.equal(await p.locator(".page:visible").getAttribute("id"),id);
    const overflow=await p.evaluate(()=>[...document.querySelectorAll(".page:not([hidden]),.page:not([hidden]) .view-scroll,.page:not([hidden]) .footer,.page:not([hidden]) .actions")].filter(el=>el.offsetWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className));
    assert.deepEqual(overflow,[]);
  };
  assert.match(await text("mainButton"),/Add your first/);
  await action("buy");assert.equal((await last("help")).section,"buy");
  await action("primary");await screen("setup");
  for(const bad of ["192.168.1.5","203.0.113.42","100.65.0.1","1.2.3","999.0.0.1","198.18.0.1","10.0.0.9"]){
   await p.fill("#host",bad);await action("review");await screen("setup");assert.match(await text("toastText"),/public IPv4/);
   await action("dismiss");
  }
  await p.fill("#host","93.184.216.34");
  await p.locator("button[data-value=other]").click();
  await p.selectOption("#country","JP");await action("review");await screen("review");
  assert.match(await text("reviewData"),/Japan/);
  await action("editDraft");await p.locator("button[data-value=ID]").click();
  await p.fill("#user","ubuntu");await action("advanced");await p.fill("#ssh","443");await action("review");
  assert.match(await text("toastText"),/different/);await action("dismiss");
  await p.fill("#ssh","2222");
  await action("identity");await emit({kind:"identity",chosen:true});await action("review");
  await screen("review");assert.match(await text("install"),/Meridian/);
  await action("install");
  assert.deepEqual((await last("add")).ssh,{user:"ubuntu",sshPort:2222,guided:true});
  assert.equal((await last("add")).location.country,"ID");
  await emit({...setup,progress:{step:"contact"}});await screen("provision");
  const fingerprint="SHA256:"+"a".repeat(43);
  await emit({...setup,progress:{step:"verify",algorithm:"ED25519",fingerprint}});
  assert.equal(await text("hostFingerprint"),fingerprint);
  assert.equal((await calls("confirmHost")).length,0);
  await action("fingerprintHelp");assert.equal((await last("help")).section,"fingerprint");
  await action("confirmHost");assert.equal((await last("confirmHost")).fingerprint,fingerprint);
  await emit({...setup,progress:{step:"install"}});await screen("provision");
  await action("home");await action("primary");await screen("provision");
  await action("cancelSetup");await p.locator("#dialogButtons button.danger").click();
  assert.equal((await last("cancelSetup")).id,"sg");
  await emit({...setup,setupId:"",error:"Setup stopped."});await screen("home");await action("dismiss");
  await action("primary");await screen("setup");assert.equal(await p.inputValue("#user"),"ubuntu");
  await action("review");await action("install");assert.equal((await last("retry")).ssh.guided,false);
  await emit(setup);await screen("home");await emit(idle);await emit({kind:"installed",id:"sg"});await action("dismiss");
  await action("primary");assert.equal((await last("connect")).id,"sg");
  await emit({...idle,active:"sg",phase:"authorizing"});assert.match(await text("statusText"),/approval/);
  await emit(live);await screen("home");assert.match(await text("down"),/2.5 MB/);
  await action("exit");assert.equal((await calls("check")).length,0);
  await p.locator("#dialogButtons button.primary").click();assert.equal((await calls("check")).length,1);
  await emit({...live,checking:true});
  await emit({...live,exit:{ipMatch:false,countryMatch:false,address:"192.0.2.65",country:"US"}});
  assert.match(await text("dialogTitle"),/differs/);await p.keyboard.press("Escape");
  await emit({...live,exit:{ipMatch:true,countryMatch:true,address:"192.0.2.18",country:"SG"}});
  assert.match(await text("exitButton"),/verified/);
  await p.locator("[data-do=select][data-id=id]").click();
  assert.match(await text("dialogTitle"),/Indonesia/);await p.locator("#dialogButtons .primary").click();
  assert.equal((await calls("disconnect")).length,1);assert.equal((await calls("connect")).length,1);
  await emit({...live,phase:"disconnecting"});await emit(idle);
  assert.equal((await last("connect")).id,"id");
  await p.locator("[data-do=select][data-id=sg]").click();await action("safety");
  assert.equal((await last("safety")).id,"sg");
  const local=sampleReport(),remoteReport=sampleReport(true);
  await emit(local);await screen("safety");assert.equal(await p.locator(".finding").count(),5);
  assert.match(await text("safetyScope"),/VPS not checked/);
  assert.equal((await calls("inspectServer")).length,0);assert.equal((await calls("reviewSafety")).length,0);
  await action("inspect");await screen("vpsCheck");await action("runInspect");assert.equal((await last("inspectServer")).ssh.guided,false);
  await emit({kind:"inspectionError",id:"sg",token:local.token,text:"Failed to sign in."});
  assert.match(await text("inspectStatus"),/Failed/);
  await action("identity");await emit({kind:"identity",chosen:true});
  await action("runInspect");assert.equal((await last("inspectServer")).ssh.guided,true);
  await emit(remoteReport);await screen("safety");assert.equal(await p.locator(".finding").count(),15);
  assert.match(await text("safetyHeadline"),/1 item/);
  await p.locator(".finding summary").first().click();assert.ok(await p.locator(".finding[open]").count());
  await action("previewReview");await screen("reviewAI");assert.equal(await text("previewPayload"),remoteReport.preview);
  await action("reviewSend");assert.equal((await calls("editKey")).length,1);
  await emit({kind:"prefs",hasKey:true,login:false});assert.equal((await calls("reviewSafety")).length,0);
  await action("reviewSend");assert.deepEqual(await last("reviewSafety"),{type:"reviewSafety",id:"sg",token:remoteReport.token});
  await emit({kind:"reviewPartial",id:"sg",token:local.token,text:"stale"});assert.doesNotMatch(await text("safetyReply"),/stale/);
  await emit({kind:"reviewError",id:"sg",token:remoteReport.token,text:"Your balance needs attention."});assert.match(await text("reviewProblem"),/balance/);
  await action("reviewSend");
  const hostile="<a href='https://example.invalid'>click</a><img src=x onerror=alert(1)>";
  await emit({kind:"reviewDone",id:"sg",token:remoteReport.token,text:hostile});
  assert.equal(await p.locator("#safetyReply a,#safetyReply img").count(),0);
  assert.equal(await text("safetyReply"),hostile);
  await action("reviewSend");await screen("safety");
  await action("previewReview");await action("reviewSend");await action("reviewSend");
  assert.equal((await last("stopReview")).token,remoteReport.token);
  await emit({kind:"reviewStopped",id:"sg",token:remoteReport.token,text:""});
  await action("safetyBack");await action("home");assert.equal(await text("previewPayload"),"");
  await action("chat");await screen("chat");await action("suggest");assert.equal((await calls("ask")).length,0);
  await action("send");await emit({kind:"question",text:"Which server?"});await emit({kind:"answer",text:hostile});
  assert.equal(await p.locator("#messages img, #messages a").count(),0);await action("clearChat");await p.locator("#dialogButtons .danger").click();
  await emit({kind:"clearChat"});assert.equal(await text("messages"),"");await action("home");
  await action("settings");await screen("settings");await action("login");assert.equal((await last("setLogin")).value,true);
  await action("checkMac");await emit({kind:"macCheck",vpn:true,keychain:true,tools:true,network:true,applications:true});
  assert.match(await text("dialogTitle"),/passed/);await p.keyboard.press("Escape");await action("home");
  await p.locator("button[data-do=manage]").first().click();await p.locator("#dialogButtons .danger").click();
  assert.match(await text("dialogTitle"),/Remove/);await p.keyboard.press("Escape");assert.equal((await calls("forget")).length,0);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log("PASS",which,height,"panel, guided/Terminal setup, switch sequencing, exit, safety, assistant, consent, settings");
  if(height===608)await checkGuide(p,errors,remote);
 }finally{await browser.close()}
}
async function checkGuide(p,errors,remote){
 const guide=process.env.MERIDIAN_RESOURCES?path.join(process.env.MERIDIAN_RESOURCES,"Help.html"):path.join(__dirname,"../docs/Help.html");
 await p.setViewportSize({width:980,height:760});
 await p.goto(p.url().startsWith("https://meridian.test/")?"https://meridian.test/Help.html":pathToFileURL(guide).href);
 const links=await p.locator("nav a").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href").slice(1)));
 assert.equal(links.length,11);
 for(const width of [980,690,366]){
   await p.setViewportSize({width,height:690});
   for(const id of links){
     await p.evaluate(id=>window.showTopic(id),id);
     assert.ok(await p.locator("#"+id).isVisible());
     assert.equal(await p.evaluate(()=>document.querySelector("main").scrollWidth-document.querySelector("main").clientWidth),0,id+" overflow "+width);
   }
 }
 await p.setViewportSize({width:980,height:760});
 await p.locator('nav [href="#usage"]').click();
 assert.equal(await p.locator("#total").textContent(),"198 GB");
 await p.selectOption("#meter","2");assert.equal(await p.locator("#total").textContent(),"396 GB");
 await p.selectOption("#quality","0");assert.equal(await p.locator("#total").textContent(),"72 GB");
 assert.ok(await p.locator("#hours").isDisabled());
 for(const term of ["Ubuntu","Debian","RAM","video","fingerprint","safety report","DeepSeek","SSH","YouTube","API key","port 443"]){
   await p.fill("#search",term);
   assert.ok(await p.locator("#matches a").count(),term);
 }
 await p.fill("#search","fingerprint");await p.locator("#matches a").first().click();
 assert.ok(await p.locator("#setup").isVisible());
 assert.ok(await p.locator("#fingerprint[open]").count());
 assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll("a[href^='#']")].map(a=>a.hash.slice(1)).filter(h=>h&&!document.getElementById(h))),[]);
 assert.ok(await p.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)));
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 console.log("PASS guide, 11 topics at 3 widths, search, internal links, offline illustrations and metering");
}
(async()=>{for(const engine of (process.env.ENGINE?[process.env.ENGINE]:["webkit","chromium"]))for(const h of [608,460])await check(engine,h)})().catch(e=>{console.error(e);process.exitCode=1})

