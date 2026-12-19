// Offline file and interaction tests. No live network, VPN or AI traffic.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('jsdom'),css=require('css-tree'),crypto=require('node:crypto');
const root=path.join(__dirname,'../docs');
function file(name){
  const q=path.resolve(root,name);
  assert(q.startsWith(root+'/'),name);
  return fs.readFileSync(q);
}
const sha=(bytes,fmt="hex")=>crypto.createHash("sha256").update(bytes).digest(fmt);
const base="https://meridian.example/";
const drain=()=>new Promise(done=>setTimeout(done,5));
const faults=[];
const log = new VirtualConsole();
log.on('jsdomError',e=>{faults.push(e.message);console.error(e.message.slice(0,100))});
let callCount=0;

function build(name,hash="",width=1440){
 let dom=new JSDOM(file(name).toString(),{url:base+name+hash,runScripts:'outside-only',virtualConsole:log});
 const window=dom.window,document=window.document;
 window.matchMedia=()=>({matches:false,addEventListener(){}});
 window.innerWidth=width;
 window.HTMLElement.prototype.scrollIntoView=()=>{};
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 window.HTMLDialogElement.prototype.close=function(){this.open=false;window.setTimeout(()=>this.dispatchEvent(new window.Event("close")),0)};
 window.fetch=async()=>{callCount++;throw Error('Unexpected fetch')};
 let $=q=>document.querySelector(q);
 let all=q=>[...document.querySelectorAll(q)];
 for(let script of all('script')){
   let code=script.src?file(script.getAttribute('src')).toString():script.textContent;
   const cs=$('[http-equiv="Content-Security-Policy"]').content;
   if(!script.src)assert.ok(cs.includes("sha256-"+sha(code,'base64')),"CSP digest mismatch");
   window.eval(code);
 }
 return {dom,window,document,$,all}
}
function checkAssets(v,guide) {
  const {document,$,all}=v;
  const ids=all("[id]").map(x=>x.id);
  assert.equal(new Set(ids).size,ids.length,'Unique identifiers');
  for(let node of all('[href],[src],[srcset],[aria-controls],[aria-labelledby]')){
    for(let name of ['aria-controls','aria-labelledby']){
      const k=node.getAttribute(name);
      if(k)assert.ok(document.getElementById(k),"Missing "+k)
    }
    for(let name of ['href','src','srcset']){
      const val=node.getAttribute(name);if(!val||val.startsWith('data:'))continue;
      if(val.startsWith('#')){assert.ok(document.getElementById(val.slice(1)),"Unknown anchor "+val);continue}
      const u=new URL(val,base);
      if(u.origin!==base.slice(0,-1)){assert.equal(name,'href');assert.equal(u.protocol,'https:');continue}
      assert.ok(file(u.pathname.slice(1)).length>0,val);
      if(u.hash && u.pathname==='/guide.html')assert.ok(guide.document.getElementById(u.hash.slice(1)),val);
    }
  }
}
function checkCss(code){
 const tree=css.parse(code,{onParseError(e){throw e}});
 css.walk(tree,n=>{if(n.type==='Url'&&!n.value.startsWith('data:'))assert.ok(file(n.value).length>0,n.value)})
}
async function homeTest(){
 const v=build('index.html'),guide=build('guide.html','#buy');
 const {$,all,window}=v;
 checkAssets(v,guide);checkAssets(guide,guide);
 checkCss(file("meridian.css").toString());checkCss(guide.$('style').textContent);
 console.log("PASS · navigation, assets, guide links, CSP digests and stylesheet parsing");
 const click=selector=>{const target=$(selector);assert.ok(target,"Missing "+selector);target.click()};
 assert.equal($('#home').dataset.place,"SG");
 click('[data-server=ID]');
 assert.equal($('#home').dataset.place,"ID");assert.equal($('#country').textContent,'Indonesia');
 assert.match($('#caption').textContent,/Indonesia/);
 click('#check-exit');assert.ok($('#check-exit').classList.contains("verified"));
 assert.equal($('#example-exit').open,true);
 assert.equal($('#chosen-country').textContent,"Indonesia");
 click('#example-exit .close');
 click('#power');assert.equal($('#status').textContent,'Not connected');assert.ok($('#check-exit').disabled);
 assert.equal($('#down').textContent,"0 MB");
 click('#power');assert.ok(!$('#check-exit').disabled);
 click('#try');assert.equal($('#home').dataset.place,"SG");
 click('.tray');assert.equal($('#popover').inert,true);click('.tray');assert.equal($('#popover').inert,false);
 click('.nav-toggle');assert.ok($('#nav').classList.contains('open'));
 window.document.dispatchEvent(new window.KeyboardEvent('keydown',{key:"Escape"}));assert.ok(!$('#nav').classList.contains('open'));
 click('#server-tab');assert.equal($('#server').hidden,false);assert.equal(all('#server li').length,10);
 $('#server-tab').dispatchEvent(new window.KeyboardEvent('keydown',{key:"ArrowRight"}));
 assert.equal($('#advice').hidden,false);assert.equal($('#server').hidden,true);
 click('[data-dialog=report]');assert.ok($('#report').open);click('#report [data-close]');
 assert.equal($('#report').open,false);
 click('[data-dialog=deepseek]');assert.ok($('#deepseek').open);click('#view-advice');assert.equal($('#advice').hidden,false);
 click('[data-dialog=settings]');assert.ok($('#settings').open);click('#settings [data-close]');
 click('.steps details:nth-child(2) summary');await drain();
 assert.equal(all('.steps details[open]').length,1);
 for (const q of all(".questions summary")){q.click();assert.ok(q.closest("details").open)}
 click('.intro .cta');assert.equal($('#release').open,true);
 assert.equal($('#release a[download]').getAttribute("href"),"downloads/Meridian-Mac.zip");
 assert.equal(callCount,0,"Demo must not contact any service");
 console.log("PASS · simulated connect, disconnect, switch, exit, keyboard, navigation, questions and release dialog");
 click('#release [data-dialog=source]');assert.ok($('#source').open&&!$('#release').open);
 assert.equal($('#get-source').getAttribute('href'),'downloads/Meridian-Full-Source.zip');
 assert.ok($('#get-source').hasAttribute('download'));
 assert.match($('#release').textContent,/hasn’t been tested on a Mac/);
 assert.equal(callCount,0);
 assert.ok($('.motion-on'));
 click('#motion');assert.ok(!$('.motion-on'));
 click('#motion');assert.ok($('.motion-on'));
 const hashes=file("downloads/SHA256SUMS.txt").toString().trim().split("\n");
 for(const entry of hashes){
  const [expected,name]=entry.split("  ");
  const bytes=file('downloads/'+name);
  assert.equal(sha(bytes),expected,name);
 }
 console.log("PASS · app, source and guide hashes, testing notice and motion control");
 v.window.close();guide.window.close();
}
async function guideTest(){
 for(const width of [1440,834,390,320]){
  const v=build('guide.html','#usage',width);
  const {$,all,window}=v;
  assert.equal($('#usage').hidden,false);
  let total=$("#total").textContent;assert.ok(total.includes("GB"));
  $('#hours').value="4";$('#quality').value="5";$('#hours').dispatchEvent(new window.Event('input'));
  assert.notEqual($('#total').textContent,total);
  assert.equal(all('.topic').length,11);
  all('nav a').forEach((link,i)=>{
   link.click();assert.equal(all('.topic:not([hidden])').length,1);
   assert.equal(all('.topic')[i].hidden,false);assert.equal(window.location.hash,link.hash);
  });
  $('#search').value="server";$('#search').dispatchEvent(new window.Event('input'));
  assert.equal($('#results').hidden,false);assert.ok(all('#matches a').length>0);
  $('#matches a').click();assert.equal($("#results").hidden,true);
  $('#search').focus();$('#search').value="sdknksdhg";$('#search').dispatchEvent(new window.Event('input'));
  assert.equal(all('#matches a').length,0);
  window.document.dispatchEvent(new window.KeyboardEvent("keydown",{key:"Escape"}));
  assert.ok($("#results").hidden);v.window.close();
 }
 console.log("PASS · guide deep links, topics, search, calculator and keyboard with desktop and narrow window inputs");
}
(async()=>{await homeTest();await guideTest();assert.deepEqual(faults,[]);console.log("PASS · offline checks")})().catch(e=>{console.error(e);process.exit(1)});
