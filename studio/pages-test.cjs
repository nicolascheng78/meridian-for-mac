// Exercise the project under its Pages subpath. Fulfil requests from local files
// so a test run cannot contact GitHub, a VPN endpoint or an AI provider.
const {webkit,chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const root = path.resolve(__dirname,'../docs');
// Serve only the built files on a short-lived, loopback-only port to test
// real browser downloads. Some engines bypass request interception for ZIPs.
const http=require('node:http');
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript',webp:'image/webp',png:'image/png',woff2:'font/woff2',zip:'application/zip',txt:'text/plain',jpg:'image/jpeg'};
let address;
function fixture(){
  const server=http.createServer((req,res)=>{
    if(req.method!=='GET'||!req.url.startsWith('/meridian-for-mac/'))return res.writeHead(404).end();
    const key=req.url.slice('/meridian-for-mac/'.length).split('?')[0]||'index.html';
    if(!/^[a-zA-Z0-9/_.-]+$/.test(key)||key.includes('..'))return res.writeHead(404).end();
    const file=path.resolve(root,key);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':types[key.split('.').pop()]||'application/octet-stream','Content-Length':fs.statSync(file).size});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      address='http://127.0.0.1:'+server.address().port+'/meridian-for-mac/';
      resolve(server);
    });
  });
}


const shots = process.env.MERIDIAN_SHOTS;
if (shots) fs.mkdirSync(shots,{recursive:true});
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

async function loadPage(engine, reduce=false, postcard=false) {
  const browser = engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const page = await browser.newPage({
      viewport:{width:1440,height:postcard?756:900}, deviceScaleFactor:postcard?5/6:1,
      reducedMotion:reduce?'reduce':'no-preference',
      acceptDownloads:true, serviceWorkers:'block'
    });
    const faults = [], seen = new Set();
    page.setDefaultTimeout(7000);
    page.on('pageerror',error=>faults.push(error.message));
    page.on('console',m=>{if(m.type()==='error') faults.push(m.text())});
    await page.route('**/*', async route=>{
      const url = route.request().url();
      if (url.startsWith(address)) {
        const key = decodeURIComponent(url.slice(address.length).split(/[?#]/)[0])||'index.html';
        const file = path.resolve(root,key);
        if (file.startsWith(root+path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
          seen.add(key);
          return route.continue();
        }
      }
      faults.push('Unexpected request '+url);
      return route.abort();
    });
    const ready = async()=>page.evaluate(async()=>{
      await document.fonts.ready;
      // Picture source selection can change asynchronously on viewport resize.
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      await Promise.all([...document.images].map(async image=>{
        try{await image.decode()}catch{
          await new Promise(done=>requestAnimationFrame(done));
          await image.decode();
        }
      }));
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    const shot = async(name,fullPage=false)=>{
      // WebKit's Playwright screenshot helper injects a temporary style.
      // Keep all WebKit tests under the page's real CSP without injecting styles.
      if (shots && engine==='chromium') await page.screenshot({path:path.join(shots,engine+'-'+name+'.png'),caret:'initial',fullPage});
    };
    await page.goto(address);
    await ready();
    return {page,browser,faults,seen,ready,shot};
  }catch(e){await browser.close();throw e}
}
async function shareImage(){
  const {page,browser,faults}=await loadPage("chromium",true,true);
  try{
    await page.screenshot({path:path.join(root,'assets/postcard.jpg'),quality:90,caret:'initial'});
    assert.deepEqual(faults,[]);
  }finally{await browser.close()}
}
async function assess(t, engine) {
  const {page,ready,shot}=t;
  const notes=[];
  const sizes=[[320,640],[360,780],[375,812],[390,844],[414,896],[500,780],[510,800],[640,960],[680,820],[681,920],[768,1024],[860,880],[861,800],[900,600],[1024,768],[1110,768],[1111,830],[1180,1024],[1280,720],[1366,768],[1440,900],[1512,982],[1920,1080],[2560,1400]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height}); await ready();
    const n=await page.evaluate(()=>{
      let el=q=>document.querySelector(q), box=q=>el(q).getBoundingClientRect();
      let failed=[];
      if(document.documentElement.scrollWidth>innerWidth) failed.push('scroll '+(document.documentElement.scrollWidth-innerWidth));
      if(box('.get').bottom>box('.scenery').top)failed.push('bottom');
      if(box('.intro h1').top<box('.top').bottom-1)failed.push('nav');
      if(innerWidth>860) {
        let app=box('.mini-app');
        for (let s of ['.intro h1','.intro p','.get']) if(box(s).right+11>app.left)failed.push('gap '+s+' '+(app.left-box(s).right));
        if(box('.apple-bar').top<box('.top').bottom-1)failed.push('tray '+Math.round(box('.apple-bar').top-box('.top').bottom));
        if(box('#try').bottom>box('.hero').bottom+.5)failed.push('demo');
      }
      for (let s of ['.intro h1','.get','.mini-app','#try','.apple-bar','.stamp-sg','.stamp-id','.sample','.questions','.foot-main','#nav']) {
        const r=box(s);if(r.left<-.5||r.right>innerWidth+.5)failed.push('edge '+s);
      }
      for(let s of ['.mini-actions a','.mini-actions button','.meters dd','.meters dt','.pop-header .brand','.places button','.foot-links nav','.places','.cta','summary','.results li','.view-tabs button','.demo-label','.get>span']){
        for (let el of document.querySelectorAll(s)) if(el.clientWidth && el.scrollWidth>el.clientWidth+1)failed.push('clip '+s);
      }
      return [...new Set(failed)];
    });
    if(n.length)notes.push([width,...n]);
    if([320,768,861,1024,1280,1512].includes(width))await shot('layout-'+width);
  }
  console.log('hero geometry',engine,JSON.stringify(notes));
  await page.goto(address+'guide.html#usage');
  const issues=[];
  for(const width of [320,390,740,748,1024,1440]){
    await page.setViewportSize({width,height:900});await ready();
    const bad=await page.evaluate(()=>{
      const failed=[];
      for(const a of document.querySelectorAll('nav a')){
        a.click();
        const m=document.querySelector('main');
        if(document.documentElement.scrollWidth>innerWidth+1||m.scrollWidth>m.clientWidth+1)failed.push([a.hash,m.scrollWidth-m.clientWidth]);
      }
      return failed;
    });
    if(bad.length)issues.push([width,bad]);
    await page.locator('nav a[href="#usage"]').evaluate(a=>a.click());await ready();
    if([320,390,1440].includes(width))await shot('guide-'+width);
  }
  console.log('guide geometry',engine,JSON.stringify(issues));
  return [...notes,...issues];
}


async function exercises(t,engine) {
  const {page,ready,shot,seen}=t;
  const q = s=>page.locator(s);
  const click = s=>q(s).click();
  const paused=async()=>q('#motion').getAttribute('aria-label');
  const animation = ()=>page.evaluate(()=>['.ferry','.wheel','.flock'].map(selector=>{
    const element=document.querySelector(selector);
    return [getComputedStyle(element).transform,getComputedStyle(element).animationPlayState];
  }));
  assert.equal(await paused(),'Play animations');
  const still=await animation();
  await page.waitForTimeout(150);
  assert.deepEqual(await animation(),still,'Reduced motion should start still');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await q('html.motion-on').waitFor();
  await shot('sg');
  const before=await animation();
  await page.waitForTimeout(310);
  const after=await animation();
  assert.notEqual(after[0][0],before[0][0],'Ferry should travel');
  assert.notEqual(after[1][0],before[1][0],'Flyer should turn');
  assert.equal(after[2][1],'paused','Hidden birds should rest');
  await click('#motion');
  await page.waitForTimeout(150);
  const stopped=await animation();
  const clock=await q('#elapsed').textContent();
  assert.equal(stopped[0][1],'paused');
  await page.waitForTimeout(1100);
  assert.deepEqual(await animation(),stopped,'Pause should freeze the scene');
  assert.equal(await q('#elapsed').textContent(),clock,'Pause should freeze the demo timer');
  await click('#motion');
  await click('[data-server=ID]');
  await page.waitForTimeout(810);
  await shot('id');
  assert.equal(await q('#country').textContent(),'Indonesia');
  const place=await animation();
  assert.equal(place[1][1],'paused');
  assert.equal(place[2][1],'running');
  await click('#check-exit');
  assert.equal(await q('#observed-address').textContent(),'203.0.113.42');
  assert.equal((await animation())[0][1],'paused','Dialog should suspend motion');
  await page.keyboard.press('Escape');
  await q('#example-exit').waitFor({state:'hidden'});
  await click('#power');
  assert.ok(await q('#check-exit').isDisabled());
  await click('#power');
  assert.ok(await q('#check-exit').isEnabled());
  await click('#try');
  assert.equal(await q('#country').textContent(),'Singapore');
  const pos=await q('.tray').boundingBox();
  await click('.tray');
  assert.equal(await q('#popover').evaluate(el=>el.inert),true);
  assert.ok(Math.abs((await q('.tray').boundingBox()).y-pos.y)<1,'Tray changed position');
  await click('#try');
  assert.equal(await q('#popover').evaluate(el=>el.inert),false);
  await page.emulateMedia({reducedMotion:'reduce'});
  await q('html:not(.motion-on)').waitFor();
  assert.ok(!Array.from(seen).some(key=>key.startsWith('downloads/')),'No preemptive downloads');
  console.log('PASS',engine,'animated scenery, reduced motion, pause and interactive demo');

  await click('.intro .cta');
  await q('#release[open]').waitFor();
  await shot('download');
  assert.match(await q('#release').textContent(),/hasn’t been tested on a Mac/);
  const fileCheck=async(selector,name)=>{
    assert.equal(await q(selector).getAttribute('href'),'downloads/'+name);
    assert.ok(await q(selector).evaluate(node=>node.hasAttribute('download')));
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:40000}),click(selector)]);
    assert.equal(d.suggestedFilename(),name);
    const stored=await d.path();
    assert.ok(stored);
    assert.equal(sha256(fs.readFileSync(stored)),sha256(fs.readFileSync(path.join(root,'downloads',name))));
    await d.delete();
  };
  await fileCheck('#release a.solid','Meridian-Mac.zip');
  await click('#release [data-dialog=source]');
  await fileCheck('#get-source','Meridian-Full-Source.zip');
  await page.keyboard.press('Escape');
  await q('#source').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement===document.querySelector('.intro .cta'));
  await click('#nav a[href="#safety"]');
  await click('#local-tab');
  await page.keyboard.press('ArrowRight');
  assert.equal(await q('#server li').count(),10);
  assert.ok(await q('#server').isVisible());
  await page.keyboard.press('End');
  await click('[data-dialog=report]');
  assert.ok(await q('#report').isVisible());
  await click('#report .close');
  await click('.questions details:first-child summary');
  assert.ok(await q('.questions details:first-child p').isVisible());
  await shot('long',true);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>scrollTo(0,0)); await ready();
  await shot('phone');
  await click('.nav-toggle');
  await page.keyboard.press('Escape');
  assert.equal(await q('.nav-toggle').getAttribute('aria-expanded'),'false');
  await click('.tray');
  assert.equal(await q('.tray').getAttribute('aria-expanded'),'false');
  await click('#try');
  assert.ok(await q('#popover').isVisible());
  await click('[data-dialog=deepseek]');
  await click('#view-advice');
  assert.ok(await q('#advice').isVisible());
  await page.evaluate(()=>scrollTo(0,0));
  await click('.nav-toggle');
  await click('#nav .guide');
  await page.waitForURL(address+'guide.html');
  await ready();
  await shot('start');
  await page.fill('#search','Ubuntu');
  assert.ok(await q('#matches a').count()>0);
  await q('#matches a').first().click();
  assert.equal(await q('#results').isVisible(),false);
  await q('nav [href="#usage"]').click();
  await page.waitForURL('**/guide.html#usage');
  const total=await q('#total').textContent();
  await q('#hours').press('ArrowRight');
  assert.notEqual(await q('#total').textContent(),total);
  await q('nav [href="#setup"]').click();
  await page.goBack();
  assert.ok(await q('#usage').isVisible());
  await fileCheck('#offline','Meridian-Guide.html');
  await click('.identity');
  await page.waitForURL(address+'index.html');
  await ready();
  await page.setViewportSize({width:320,height:640});
  await click('.intro .cta');
  for(const name of ['release','source']){
    if(name==='source')await click('#release [data-dialog=source]');
    assert.ok(await q('#'+name).evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Mobile overflow in '+name);
    await shot('small-'+name);
  }
  await page.keyboard.press('Escape');
  console.log('PASS',engine,'testing notice, download links, dialogs, keyboard, guide, search, calculator and history');
}
async function run(engine) {
  if (engine==="postcard")return shareImage();
  const t=await loadPage(engine,true);
  try{
    await exercises(t,engine);
    const errors=await assess(t,engine);
    assert.deepEqual(errors,[]);
    assert.deepEqual(t.faults,[]);
    console.log('PASS',engine,'24 home and 6 guide viewports, no unexpected network requests');
  }finally{await t.browser.close()}
}
(async()=>{
  const server=await fixture();
  try{
    for(const engine of process.argv.length>2?process.argv.slice(2):['chromium','webkit'])await run(engine);
  }finally{server.close();server.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
