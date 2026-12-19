"use strict";
// The menu bar uses fictional addresses and a local clock. It never contacts a server.
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];

const navSwitch=$('.nav-toggle'),nav=$('#nav');
function mobileNav(open){
  navSwitch.setAttribute("aria-expanded",String(open));
  navSwitch.setAttribute("aria-label",open?"Close menu":"Open menu");
  $('use',navSwitch).setAttribute("href",open?"#cross":"#menu");
  nav.classList.toggle("open",open);
}
navSwitch.addEventListener('click',()=>mobileNav(!nav.classList.contains('open')));
document.addEventListener('click',e=>{
  if(nav.classList.contains('open')&&!navSwitch.contains(e.target)) mobileNav(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==="Escape" && nav.classList.contains('open')){mobileNav(false);navSwitch.focus()}
});
$('.top').addEventListener("focusout",e=>{
  if(e.relatedTarget && !$('.top').contains(e.relatedTarget)) mobileNav(false);
});
matchMedia('(max-width:680px)').addEventListener('change',()=>mobileNav(false));

const cities={
  SG:{country:"Singapore",caption:"Marina Bay, Singapore"},
  ID:{country:"Indonesia",caption:"Lake Bratan, Indonesia"}
};
const hero=$('.hero'), app=$('#demo');
let place="SG", connected=true, started=Date.now()-3032000;
let tx=35.2, rx=815.3, lastUpdate=Date.now();
const status=$('#status'), country=$('#country'), power=$('#power'), exit=$('#check-exit'), announce=$('#announcer');
function meter(){
  const elapsed=Math.max(0,Math.floor((Date.now()-started)/1000));
  const time=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(x=>String(x).padStart(2,'0')).join(':');
  const since=Math.max(0,Date.now()-lastUpdate)/1000;
  $('#elapsed').textContent=connected?time:"00:00:00";
  $('#down').textContent=connected?(rx+.16*since).toFixed(1)+" MB":"0 MB";
  $('#up').textContent=connected?(tx+.005*since).toFixed(1)+" MB":"0 MB";
}
function render(){
  const city=cities[place];
  hero.dataset.place=place;
  app.classList.toggle('offline',!connected);
  status.textContent=connected?"Connected":"Not connected";
  country.textContent=city.country;
  $('#caption').textContent=city.caption;
  $('#tray-text').textContent=connected?place:"";
  $('span',power).textContent=connected?"Disconnect":"Connect";
  exit.disabled=!connected;
  $('span',exit).textContent="Check exit";
  exit.classList.remove("verified");
  $$("[data-server]").forEach(button=>{
    const active=place===button.dataset.server;
    button.setAttribute("aria-pressed",String(active));
  });
  started=lastUpdate=Date.now();
  tx=rx=0;
  meter();
  announce.textContent="Demo "+(connected?"connected to ":"disconnected. Selected ")+city.country+". Your real connection is unchanged.";
}
function choose(code){
  if (place===code && connected) return;
  place=code;
  connected=true;
  render();
}
$$("[data-server]").forEach(button=>button.addEventListener("click",()=>choose(button.dataset.server)));
power.addEventListener("click",()=>{connected=!connected;render()});
exit.addEventListener("click",()=>{
  if(!connected)return;
  $('span',exit).textContent="Exit verified";
  exit.classList.add("verified");
  $('#chosen-country').textContent=cities[place].country;
  $('#chosen-address').textContent=$('#observed-address').textContent=place==="SG"?"203.0.113.18":"203.0.113.42";
  openDialog("example-exit",exit);
  announce.textContent="Demo exit matches "+cities[place].country+". No real IP address was checked.";
});
const tray=$('.tray');
function showDemo(open){
  app.classList.toggle("demo-fold",!open);
  tray.setAttribute("aria-expanded",String(open));
  $('#popover').inert=!open;
  $('#try span').textContent=open?"Interactive demo · Switch locations":"Open the menu bar demo";
}
tray.addEventListener("click",()=>showDemo(tray.getAttribute("aria-expanded")!=="true"));
$('#try').addEventListener('click',()=>{
  if(app.classList.contains("demo-fold"))showDemo(true);
  else choose(place==="SG"?"ID":"SG");
});
// Start with a still image. Only run ambient animation while the artwork
// is visible, and let a visitor override the system preference for this page.
const reduce = matchMedia("(prefers-reduced-motion:reduce)");
const motion = $('#motion'), root = document.documentElement;
let enabled = !reduce.matches, showingScene=true, showingDemo=true;
function playState(){
  root.classList.toggle("motion-on", enabled);
  hero.classList.toggle("resting", !showingScene || document.hidden || !!$('dialog[open]'));
  const action = enabled?"Pause animations":"Play animations";
  motion.title=action;
  motion.setAttribute("aria-label",action);
}
motion.hidden=false;
motion.addEventListener('click',()=>{enabled=!enabled;playState()});
reduce.addEventListener('change',()=>{enabled=!reduce.matches;playState()});
document.addEventListener('visibilitychange',playState);
if("IntersectionObserver" in window){
  const scene=$('.vista'), stamps=$('.letter');
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(entry.target===scene)showingScene=entry.isIntersecting;
      if(entry.target===app)showingDemo=entry.isIntersecting;
      if(entry.target===stamps && entry.isIntersecting){
        if(enabled)stamps.classList.add('printed');
        observer.unobserve(stamps);
      }
    }
    playState();
  });
  for(const element of [scene,app,stamps])observer.observe(element);
}
playState();
setInterval(()=>{
  if(enabled && showingDemo && !document.hidden && connected && !app.classList.contains('demo-fold') && !$('dialog[open]'))meter();
},1000);


const tabs=$$('[role=tab]');
function setTab(tab){
  tabs.forEach(item=>{
    const on=item===tab;
    item.setAttribute("aria-selected",String(on));
    item.tabIndex=on?0:-1;
    document.getElementById(item.getAttribute("aria-controls")).hidden=!on;
  });
}
tabs.forEach((tab,i)=>{
  tab.addEventListener("click",()=>setTab(tab));
  tab.addEventListener("keydown",e=>{
    const destination={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
    if(destination===undefined)return;
    e.preventDefault();
    setTab(tabs[destination]);
    tabs[destination].focus();
  });
});

const steps=$$(".steps details");
for(const step of steps)step.addEventListener("toggle",()=>{
  if(step.open) for(const other of steps)if(other!==step)other.open=false;
});
let openedBy=null;
function openDialog(name,opener){
  const dialog=document.getElementById(name);
  if(!(dialog instanceof HTMLDialogElement))return;
  let prior=$('dialog[open]');
  if(prior)prior.close();
  else openedBy=opener;
  dialog.showModal();
  playState();
  dialog.scrollTop=0;
}
$$("[data-dialog]").forEach(opener=>{
  opener.setAttribute('aria-haspopup','dialog');
  opener.setAttribute('aria-controls',opener.dataset.dialog);
  opener.addEventListener("click",e=>{
    if(opener.tagName==="A" && (e.ctrlKey||e.metaKey||e.shiftKey||e.altKey))return;
    e.preventDefault(); openDialog(opener.dataset.dialog,opener)
  });
});
for(let dialog of $$("dialog")){
  dialog.addEventListener("click",e=>{
    if(e.target.closest("[data-close]")){dialog.close();return}
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener("close",()=>{
    playState();
    if(!$("dialog[open]")&&openedBy){
      openedBy.focus({preventScroll:true});
      openedBy=null;
    }
  });
}
$('#view-advice').addEventListener("click",()=>{
  openedBy=null;
  $("#deepseek").close();
  setTab($("#advice-tab"));
  $("#advice-tab").focus({preventScroll:true});
});
