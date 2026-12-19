"use strict";
const $=id=>document.getElementById(id);
const topics=Array.from(document.querySelectorAll(".topic"));
const menu=Array.from(document.querySelectorAll("nav a"));
const base=topics.map(t=>t.id);
const titles=menu.map(a=>a.textContent);
let current=0;
const idx=[];
const compact=text=>text.replace(/\s+/g," ").trim();
for(const [i,t] of topics.entries()){
 for(const [j,el] of Array.from(t.querySelectorAll("article,.recipe,.calc,details")).entries()){
  el.id=el.id||("entry-"+i+"-"+j);
  const clone=el.cloneNode(true);
  clone.querySelectorAll("details,textarea").forEach(child=>child.remove());
  const title=compact(el.querySelector("h2,summary")?.textContent||titles[i]);
  const body=compact(clone.textContent);
  idx.push({title,body,tag:titles[i],id:el.id});
 }
}
function showTopic(id){
 let el=$(id)||$("start");
 let topic=el.closest(".topic")||$("start");
 $("search").value="";$("results").hidden=true;
 current=topics.indexOf(topic);
 topics.forEach(t=>{t.hidden=t!==topic});
 menu.forEach((a,i)=>{if(i===current)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
 $("prev").disabled=current===0;$("next").disabled=current===topics.length-1;
 $("breadcrumb").textContent=titles[current];
 $("continue").hidden=current===topics.length-1;
 if(!$("continue").hidden){
  $("continue").href="#"+base[current+1];
  $("continueName").textContent=titles[current+1]+" →";
 }
 if(el.tagName==="DETAILS")el.open=true;
 $("main").scrollTop=0;
 if(el!==topic)el.scrollIntoView({block:"start"});
 if(window.innerWidth<=740)menu[current].scrollIntoView({block:"nearest",inline:"nearest"});
 document.title="Meridian · "+titles[current];
}
window.showTopic=showTopic;
document.addEventListener("click",e=>{
 const link=e.target.closest("a[href]");
 if(!link||!link.getAttribute("href").startsWith("#"))return;
 e.preventDefault();showTopic(link.getAttribute("href").slice(1));
});
$("prev").onclick=()=>showTopic(base[Math.max(current-1,0)]);
$("next").onclick=()=>showTopic(base[Math.min(current+1,base.length-1)]);
document.addEventListener("keydown",e=>{
 if(e.key==="/"&&e.target.tagName!=="INPUT"&&e.target.tagName!=="TEXTAREA"){e.preventDefault();$("search").focus()}
 if(e.key==="Escape"&&document.activeElement===$("search")){e.preventDefault();showTopic(base[current]);$("search").blur()}
});
function searchable(t){return t.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim()}
$("search").oninput=e=>{
 const q=searchable(e.target.value);if(!q){showTopic(base[current]);return}
 topics.forEach(t=>t.hidden=true);
 $("results").hidden=false;$("continue").hidden=true;$("breadcrumb").textContent="Search";
 $("main").scrollTop=0;
 const parts=q.split(" ").filter(x=>!["how","where","what","is","the","my","can","i","a","do","to","are"].includes(x));
 const words=parts.length?parts:q.split(" ");
 const rows=idx.flatMap(x=>{
  const title=searchable(x.title),line=searchable(x.tag+" "+x.body);
  const hits=words.filter(w=>line.includes(w)||title.includes(w));
  if(!hits.length)return [];
  const score=hits.length*8+hits.filter(w=>title.includes(w)).length*3+(title.includes(q)?10:0);
  return [{...x,score,full:hits.length===words.length}];
 }).sort((a,b)=>Number(b.full)-Number(a.full)||b.score-a.score)
 const full=rows.filter(row=>row.full);
 const visible=full.length?full:rows.slice(0,6);
 $("matchCount").textContent=!visible.length?"No results. Try “ports”, “password” or “billing”.":full.length?visible.length+(visible.length===1?" result":" results"):"Closest matches";
 $("matches").replaceChildren(...visible.map(x=>{
  const a=document.createElement("a"),b=document.createElement("b"),span=document.createElement("span");
  a.className="result";a.href="#"+x.id;
  b.textContent=x.title;
  const text=x.body.startsWith(x.title)?x.body.slice(x.title.length).trim():x.body;
  span.textContent=x.tag+" · "+text.slice(0,144)+(text.length>144?"…":"");
  a.append(b,span);return a;
 }));
};
function estimate(){
 const rate=Number($("quality").value),h=rate?Number($("hours").value):0,legs=Number($("meter").value);
 const video=rate*h*30*.45;
 const total=Math.ceil((video+30)*1.2*legs-1e-7);
 $("hours").disabled=rate===0;
 $("hoursText").textContent=h+(h===1?" hour":" hours");
 $("total").textContent=total.toLocaleString("en-US")+" GB";
 const tier=[100,250,500,1000,2000,3000,5000,10000].find(n=>n>=total);
 $("suggest").textContent=tier?(tier>=1000?tier/1000+" TB":tier+" GB"):"Over 10 TB";
 $("equation").textContent=Number(video.toFixed(1))+" GB of video plus 30 GB for browsing and other traffic, with 20% extra room. "+(legs===2?"Both directions are counted.":"Only outgoing transfer is counted.");
}
for(const id of ["quality","hours","meter"])$(id).oninput=estimate;
$("copyPlan").onclick=async()=>{
 const list=$("shoppingList"),btn=$("copyPlan");
 try{
  await navigator.clipboard.writeText(list.value);
  btn.textContent="Copied shopping list";
 }catch{
  list.hidden=false;list.focus();list.select();
  try{
   if(document.execCommand("copy")){btn.textContent="Copied shopping list";list.hidden=true}
   else btn.textContent="Select the text and copy";
  }catch{btn.textContent="Select the text and copy"}
 }
};
addEventListener("beforeprint",()=>{for(const d of document.querySelectorAll("details")){d.dataset.preprint=String(d.open);d.open=true}});
addEventListener("afterprint",()=>{for(const d of document.querySelectorAll("details"))d.open=d.dataset.preprint==="true"});
estimate();showTopic(location.hash.slice(1)||"start");

