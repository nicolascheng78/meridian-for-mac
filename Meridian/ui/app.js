"use strict";
const $=id=>document.getElementById(id);
const icons={
 meridian:'<g transform="rotate(28 12 12)"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.6" ry="9.5"/><path d="M2.5 12Q12 16 21.5 12"/></g><path d="M20 1Q20.3 4.6 23.5 5Q20.3 5.4 20 9Q19.7 5.4 16.5 5Q19.7 4.6 20 1" stroke="currentColor" fill="currentColor" stroke-width=".7"/>',
 help:'<circle cx="12" cy="12" r="9.3"/><path d="M9.2 9a2.9 2.9 0 0 1 5.7 0c0 2.3-2.9 2.2-2.9 4.3M12 16.9v.1"/>',
 settings:'<path d="M9.5 3.7 10 2h4l.6 2 2.3 1.3 2.1-.5 2 3.5-1.5 1.7v3.8l1.5 1.9-2 3.5-2.1-.5-2.3 1.3-.6 2h-4l-.6-2-2.3-1.3-2.1.5-2-3.5L4.5 14v-4L3 8.3l2-3.5 2.1.5z"/><circle cx="12" cy="12" r="3.2"/>',
 server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.1M7 17.5h.1"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
 external:'<path d="M6 18 18 6M7 6h11v11"/>',
 down:'<path d="M12 3v17m-7-7 7 7 7-7"/>',up:'<path d="M12 21V4m-7 7 7-7 7 7"/>',
 clock:'<circle cx="12" cy="12" r="9.3"/><path d="M12 6v6l4 2.5"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 shield:'<path d="M12 2c2 1.7 6 3 8 3v7c0 5-5.7 8.7-8 10-2.3-1.3-8-5-8-10V5c2 0 6-1.3 8-3z"/><path d="m8.5 11.6 2.5 2.5 4.6-5"/>',
 spark:'<path d="M10 4Q11.7 12.1 18 13Q11.7 14.6 10 22 8.3 14.6 2 13Q8.3 11.6 10 4ZM18 2Q18.7 5.2 22 6Q18.7 6.8 18 10 17.3 6.8 14 6Q17.3 5.2 18 2Z"/>',
 back:'<path d="m14.7 5.2-6.8 6.8 6.8 6.8"/>',next:'<path d="m9 5 7 7-7 7"/>',right:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
 globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19"/>',
 key:'<path d="M13 13a6 6 0 1 0-2-2L3 19v3h4v-3h3v-3h.5z"/><circle cx="17" cy="7" r=".9"/>',
 sliders:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
 terminal:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6.5 9 3.5 3-3.5 3m6 0h5"/>',
 mac:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',
 lock:'<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
 power:'<path d="M12 2v10m-5.6-7a9 9 0 1 0 11.2 0"/>',
 check:'<circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="m7.8 12.2 2.9 2.9 5.7-6" stroke="#122e2d" stroke-width="2.1"/>',
 dots:'<g stroke-width="3.3"><path d="M5 12h.1m6.9 0h.1m6.9 0h.1"/></g>',
 stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>'
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">${icons[name]||""}</svg>`;
document.querySelectorAll("[data-icon]").forEach(n=>n.innerHTML=icon(n.dataset.icon));
function node(tag,cls,text){
 const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x;
}
function glyph(name,cls=""){
 const n=node("i",cls);n.dataset.icon=name;n.innerHTML=icon(name);return n;
}
function label(b,name,s){if(b.dataset.label===name+s)return;b.dataset.label=name+s;b.replaceChildren(...(name?[glyph(name),s]:[s]));}
const names=new Intl.DisplayNames(["en"],{type:"region"});
const countries="AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(" ");
const countryName=c=>{try{return names.of(c)||c}catch{return c}};
const multiCountry=c=>!["SG","ID"].includes(c);
$("country").append(new Option("Choose a country…",""),...countries.filter(multiCountry).sort((a,b)=>countryName(a).localeCompare(countryName(b))).map(c=>new Option(countryName(c),c)));
function flag(c){
 const f=node("span","flag "+c.toLowerCase());f.setAttribute("aria-hidden","true");
 if(multiCountry(c))f.textContent=String.fromCodePoint(...c.split("").map(t=>t.charCodeAt(0)+127397));return f;
}
let snapshot={kind:"state",locations:[],phase:"idle",active:"",setupId:"",started:0},selected="",screen="home";
let prefs={hasKey:false,login:false},identity=false,editing=null,draft=null,waiting=false,switchTo="",busyChat=false,partial=null,modalFocus=null;
let lastList="",lastError="",failed="",verifying=false;
const ready=()=>snapshot.phase==="connected";
const busy=()=>!!(snapshot.active||snapshot.setupId);
const loc=id=>snapshot.locations.find(l=>l.id===id);
const current=()=>loc(snapshot.active)||loc(snapshot.setupId)||loc(selected)||snapshot.locations[0];
function send(type,extra={}){
 if(!window.webkit?.messageHandlers?.meridian){
   toast("Open Meridian.app on your Mac to use the VPN.");return false;
 }
 window.webkit.messageHandlers.meridian.postMessage({type,...extra});return true;
}
function toast(msg){$("toastText").textContent=msg;$("toast").hidden=false}
function hideToast(){$("toast").hidden=true}
function navigate(page){
 closeModal();hideToast();
 if(page==="home")window.safetyUI?.close();
 screen=page;
 for(const s of document.querySelectorAll(".page"))s.hidden=s.id!==page;
 if(page==="home"){render();requestAnimationFrame(()=>document.querySelector(".server.selected")?.scrollIntoView({block:"nearest"}))}
 if(page==="chat")renderChat();
 if(page==="settings")renderPrefs();
 if(page==="provision")renderProgress();
}
function timeString(){
 const seconds=Math.max(0,Math.floor(Date.now()/1000)-snapshot.started);
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,"0")).join(":");
}
const formatBytes=v=>{
 if(!v)return "0 B";
 let i=Math.min(4,Math.floor(Math.log(v)/Math.log(1000)));
 return (v/Math.pow(1000,i)).toFixed(i>1?1:0)+" "+["B","KB","MB","GB","TB"][i];
};
function seconds(){ $("duration").textContent=ready()?timeString():"—" }
setInterval(()=>{if(screen==="home"&&ready()&&!document.hidden)seconds()},1000);
function render(){
 const l=current(),s=snapshot,on=ready(),setting=!!s.setupId;
 const switching=s.phase==="disconnecting";
 $("empty").hidden=!!l;$("saved").hidden=!l;
 $("poster").dataset.scene=l&&!multiCountry(l.country)?l.country:"globe";
 const c=l?countryName(l.country):"Your private VPN";
 $("place").textContent=c;$("place").title=c;$("place").classList.toggle("long",c.length>17);
 $("statusText").textContent=failed?"App unavailable":s.progress?.step==="verify"?"Check the fingerprint":setting?"Setup in progress":s.phase==="authorizing"?"Waiting for approval":s.phase==="connecting"?"Connecting…":switching?"Disconnecting…":on?"Connected":l&&!l.ready?"Setup incomplete":"Not connected";
 $("badge").className="badge"+(on?" on":busy()?" busy":"");
 const b=$("mainButton");b.classList.toggle("connected",on);
 b.disabled=!!failed||switching;
 if(failed)label(b,"","Restart required");
 else if(s.progress)label(b,"shield",s.progress.step==="verify"?"Check server identity":"View setup progress");
 else if(setting)label(b,"terminal","Finish setup in Terminal");
 else if(switching)label(b,"","Disconnecting…");
 else if(on)label(b,"power","Disconnect");
 else if(s.active)label(b,"close","Cancel connection");
 else if(!l)label(b,"plus","Add your first server");
 else if(!l.ready)label(b,"terminal","Continue setup");
 else label(b,"power","Connect");
 $("down").textContent=on?formatBytes(s.down):"—";
 $("up").textContent=on?formatBytes(s.up):"—";seconds();
 $("addButton").disabled=busy();
 const listKey=JSON.stringify([s.locations,l?.id,s.phase,s.setupId]);
 if(listKey!==lastList){
  lastList=listKey;
  $("locations").replaceChildren(...s.locations.map(v=>{
    const picked=l?.id===v.id;
    const item=node("div","server"+(picked?" selected":""));
    const btn=node("button","pick"),copy=node("span","copy");
    btn.dataset.do="select";btn.dataset.id=v.id;btn.setAttribute("aria-pressed",picked?"true":"false");
    btn.disabled=busy()&&!on;
    const sub=v.city&&v.city.toLowerCase()!==countryName(v.country).toLowerCase()?v.city:("VPS •••."+v.host.split(".").at(-1));
    copy.append(node("b","",countryName(v.country)),node("small","",s.setupId===v.id?(s.progress?"Setting up":"Open Terminal"):sub));
    btn.append(flag(v.country),copy);
    if(!v.ready)btn.append(node("span","pill",s.setupId===v.id?"Setting up":"Retry"));
    else if(picked)btn.append(glyph("check","check"));
    const more=node("button","iconbutton");
    more.dataset.do="manage";more.dataset.id=v.id;more.setAttribute("aria-label","Manage "+countryName(v.country));more.append(glyph("dots"));
    item.append(btn,more);return item;
  }))
 }
 const exit=$("exitButton"),verified=on&&s.exit&&s.exit.ipMatch&&s.exit.countryMatch;
 $("safetyButton").hidden=!l?.ready||setting;
 $("homeFooter").classList.toggle("three",!$("safetyButton").hidden);
 exit.classList.toggle("verified",!!verified);exit.classList.toggle("caution",!!s.exit&&!verified&&on);
 exit.disabled=!!s.checking;
 if(!l)label(exit,"book","Help & FAQ");
 else if(!on)label(exit,"lock","VPN details");
 else if(s.checking)label(exit,"globe","Checking…");
 else if(verified)label(exit,"check","Exit verified");
 else if(s.exit)label(exit,"globe","Check location");
 else label(exit,"globe","Check exit");
}
function closeModal(){
 $("cover").hidden=true;$("app").inert=false;
 if(modalFocus?.isConnected)modalFocus.focus({preventScroll:true});modalFocus=null;
}
function modal(title,body,buttons,cancel="Cancel"){
 hideToast();
 if($("cover").hidden)modalFocus=document.activeElement;
 $("dialogTitle").textContent=title;
 $("dialogBody").replaceChildren(...body.map(b=>typeof b==="string"?node("p","",b):b));
 const all=buttons.slice();
 if(cancel)all.push([cancel,()=>{},"cancel"]);
 $("dialogButtons").replaceChildren(...all.map(([txt,fn,style])=>{
   const b=node("button",style||"primary",txt);b.addEventListener("click",()=>{closeModal();fn()});return b
 }));
 $("app").inert=true;$("cover").hidden=false;$("dialog").scrollTop=0;
 const btn=$("dialogButtons").querySelector("button");if(btn)btn.focus({preventScroll:true});
}
function summary(l,rows){
 const block=node("div","summary"),head=node("div","row");
 head.append(flag(l.country),node("b","",countryName(l.country)));block.append(head);
 for(const [label,value] of rows){const row=node("div","detail");row.append(node("span","",label),node("b","",value));block.append(row)}
 return block;
}
function privacy(){
 modal("Connection & privacy",["OpenVPN uses TCP, TLS 1.3 and a separate certificate for each server. Meridian directs ordinary internet traffic and Cloudflare DNS through the VPN and blocks routed IPv6.","There’s no kill switch. When the VPN drops, switches or quits, your usual connection can resume. Local network traffic and system exceptions may use other routes.","A VPN doesn’t make you anonymous. Your VPS provider can observe traffic metadata."],[["Open Help & FAQ",()=>send("help",{section:"privacy"}),"secondary"]],"Done");
}
function verify(){
 const x=snapshot.exit,l=current();
 if(!ready()||!l)return;
 if(!x){
  modal("Check your exit",["Meridian will ask Cloudflare which public IPv4 address and country it sees, then compare them with your VPS.","Cloudflare receives this request through the tunnel. No VPN keys are sent."],[["Check now",()=>{verifying=true;send("check")}]]);
  return;
 }
 const good=x.ipMatch&&x.countryMatch;
 modal(good?"Exit verified":"Exit differs from setup",[summary(l,[["VPS address",l.host],["Observed IPv4",x.address],["Observed country",countryName(x.country)]]),good?"Cloudflare saw your server’s IPv4 address and the expected country. Individual services can still apply their own access rules.":"Check the region and public IP in your hosting dashboard. Some providers use a separate outbound IP. Location databases can also disagree."],[["Check again",()=>{verifying=true;send("check")},"secondary"]],"Done");
}
function manage(l){
 if(!l)return;
 const rows=[["VPS address",l.host],["VPN port","TCP "+l.port],["Certificate expires",new Date(l.expires*1000).toLocaleDateString()]];
 if(l.city)rows.unshift(["City",l.city]);
 const actions=busy()?[]:l.ready?[["Edit location",()=>form(l,"rename"),"secondary"]]:[["Retry setup",()=>form(l,"retry"),"secondary"]];
 if(l.ready&&!snapshot.setupId)actions.unshift(["Safety check",()=>window.safetyUI.open(l),"secondary"]);
 if(!busy())actions.push(["Remove from Mac",()=>modal("Remove this server?",["This deletes the Mac’s saved credentials. You can’t reconnect with them afterward.","The VPS keeps running and billing continues. To stop service, remove Meridian on the server or delete a dedicated VPS in its hosting dashboard."],[["Read removal steps",()=>send("help",{section:"remove"}),"secondary"],["Delete saved keys",()=>send("forget",{id:l.id}),"primary danger"]]),"danger secondary"]);
 modal("Server details",[summary(l,rows),...(busy()?["Disconnect or finish setup before editing this location."]:[])],actions,"Done");
}
function selectLocation(id){
 const l=loc(id);if(!l)return;
 if(ready()&&id!==snapshot.active){
  if(!l.ready){toast("Disconnect first to finish this setup.");return;}
  modal("Switch to "+countryName(l.country)+"?",["Your current VPN will disconnect first. Until the new connection succeeds, internet traffic can use your normal connection."],[["Switch server",()=>{switchTo=id;send("disconnect")}]]);return;
 }
 if(busy())return;
 selected=id;render();if(!l.ready)form(l,"retry");
}

function choose(code){
 for(const b of document.querySelectorAll("#choices button"))b.setAttribute("aria-pressed",String(b.dataset.value===code));
 $("country").hidden=code!=="other";
}
function advanced(show){
 $("advanced").hidden=!show;$("advancedButton").setAttribute("aria-expanded",String(show));
}
function form(l=null,mode="add"){
 editing={l,mode};draft=null;waiting=false;
 const retry=mode==="retry",rename=mode==="rename";
 $("setupTitle").textContent=retry?"Retry setup":rename?"Edit location":"Add server";
 $("reviewButton").replaceChildren(rename?"Save location":"Review setup",glyph("right"));
 $("countryArea").hidden=retry;$("connectionFields").hidden=rename;$("ports").hidden=rename;
 $("host").disabled=retry;$("port").disabled=retry;$("city").disabled=retry;
 $("host").value=l?.host||"";$("user").value=l?.setupUser||"root";$("ssh").value=l?.setupPort||"22";$("port").value=l?.port||"443";$("city").value=l?.city||"";
 const c=l?.country||"SG";choose(multiCountry(c)?"other":c);$("country").value=multiCountry(c)?c:"";
 advanced(rename);send("clearIdentity");
 navigate("setup");$("serverForm").scrollTop=0;
}
function formError(which,text){const el=$(which);el.focus();el.scrollIntoView({block:"center"});toast(text)}
function review(){
 if(!editing)return;
 const {l,mode}=editing;
 const code=document.querySelector("#choices button[aria-pressed=true]").dataset.value;
 const country=code==="other"?$("country").value:code;
 if(!country)return formError("country","Choose the country where your VPS is located.");
 const city=$("city").value.trim();
 if(mode==="rename"){send("rename",{id:l.id,location:{country,city}});navigate("home");return}
 const host=$("host").value.trim(),user=$("user").value.trim(),sshPort=Number($("ssh").value),port=Number($("port").value);
 const groups=host.split(".");
 if(groups.length!==4||groups.some(x=>!/^(0|[1-9]\d{0,2})$/.test(x)||+x>255)||/^(0|10|127|169\.254|192\.168|192\.0\.[02]|198\.51\.100|198\.1[89]|203\.0\.113|172\.(1[6-9]|2\d|3[01]))\./.test(host)||(+groups[0]===100&&+groups[1]>=64&&+groups[1]<=127)||+groups[0]>=224)
   return formError("host","Paste the public IPv4 from your hosting dashboard. The example address won’t work.");
 if(!/^[a-z_][a-z0-9_-]{0,31}$/.test(user))return formError("user","Enter the SSH username, usually root or ubuntu.");
 if(![$("ssh"),$("port")].every(i=>/^\d+$/.test(i.value)&&+i.value>=1&&+i.value<=65535)||port===sshPort){
  advanced(true);return formError("ssh","Use different SSH and VPN ports from 1 to 65535.");
 }
 const location={host,country,city,port}, ssh={user,sshPort};
 draft={location,ssh,id:l?.id||""};
 $("install").disabled=$("useTerminal").disabled=false;
 label($("install"),identity?"shield":"terminal",identity?"Set up in Meridian":"Set up in Terminal");
 $("useTerminal").hidden=!identity;
 $("reviewSignIn").textContent=identity?"Check the server fingerprint if asked. For a key with a passphrase, choose Terminal.":"In Terminal, check the host fingerprint against the provider’s console and sign in if asked.";
 $("reviewData").replaceChildren(summary(location,[["Address",host],["SSH login",user+"  ·  port "+sshPort],["Sign in with",identity?"Selected key file":"SSH defaults or password"]]));
 $("reviewPort").textContent="TCP "+port;navigate("review");document.querySelector(".review-body").scrollTop=0;
}
const setupSteps={
 contact:[0,"Contacting the server…","Your Mac is opening an SSH connection. Keep Meridian running while it checks your server."],
 verify:[0,"Is this your server?","Compare this fingerprint with the one in your provider’s console before signing in."],
 authenticate:[1,"Signing in…","Your Mac’s SSH client is using the selected key. The key file stays on this Mac."],
 install:[2,"Installing OpenVPN…","Your server is downloading the packages it needs. This can take a few minutes."],
 start:[3,"Checking the service…","Waiting for the server to start accepting VPN connections."],
 stopping:[-1,"Stopping setup…","Your server entry stays saved so you can finish later."]
};
function renderProgress(){
 const l=loc(snapshot.setupId),p=snapshot.progress;
 if(!l||!p)return;
 const [step,title,hint]=setupSteps[p.step]||setupSteps.contact;
 const verify=p.step==="verify";
 $("progressSummary").replaceChildren(summary(l,[["Address",l.host]]));
 $("stepTitle").textContent=title;$("stepHint").textContent=hint;
 $("confirmServer").hidden=$("matchHost").hidden=!verify;
 $("steps").hidden=verify||step<0;$("cancelSetup").disabled=step<0;
 $("matchHost").disabled=false;
 $("hostAlgorithm").textContent=verify?p.algorithm+" host fingerprint":"";
 $("hostFingerprint").textContent=p.fingerprint||"";
 for(const [i,li] of Array.from($("steps").children).entries()){
   li.className=i===step?"current":i<step?"complete":"";
 }
 $("provisionBody").scrollTop=0;
}
$("serverForm").addEventListener("submit",e=>{e.preventDefault();review()});
$("serverForm").addEventListener("input",hideToast);
function renderPrefs(){
 $("toggleLogin").setAttribute("aria-checked",String(!!prefs.login));
 $("loginLabel").textContent=prefs.needsApproval?"Approve in Login Items":"Open at login";
 $("keyLabel").textContent=prefs.hasKey?"Replace API key":"Add API key";
 $("removeKey").hidden=!prefs.hasKey;
}
function showMacCheck(m){
 $("checkMac").disabled=false;$("checkMacLabel").textContent="Check this Mac";
 if(screen!=="settings")return;
 const tests=[
  ["applications","In Applications","Move Meridian to Applications and reopen it."],
  ["keychain","Server list unlocked","Allow access to your login Keychain and reopen Meridian."],
  ["vpn","OpenVPN launches","Reinstall a complete, trusted copy of Meridian."],
  ["tools","Mac tools present","Your Mac may be managed or missing system tools. Check with your administrator."],
  ["network","Active IPv4 network","Connect to Wi-Fi or Ethernet with IPv4 access."]
 ];
 const list=node("div","summary results");
 for(const [key,name] of tests){
  const row=node("div","detail");
  row.append(node("span","",name),node("b",m[key]?"pass":"issue",m[key]?"Ready":"Check"));
  list.append(row);
 }
 const missing=tests.filter(([key])=>!m[key]);
 modal(missing.length?"A few things to check":"Local checks passed",[list,...missing.map(t=>t[2]),"This checks your Mac only. Connect to a server and choose Check exit to test the VPN."],[["Help with these checks",()=>send("help",{section:"maccheck"}),"secondary"]],"Done");
}
function renderChat(){
 $("needKey").hidden=!!prefs.hasKey;
 $("suggestions").hidden=!prefs.hasKey;
 $("compose").hidden=!prefs.hasKey;
 $("chatWelcome").hidden=$("messages").childElementCount>0;
 const b=$("send");b.setAttribute("aria-label",busyChat?"Stop":"Send");b.replaceChildren(glyph(busyChat?"stop":"up"));
 b.disabled=!busyChat&&!$("question").value.trim();
 $("question").disabled=busyChat;
}
function toBottom(){const c=$("conversation");c.scrollTop=c.scrollHeight}
function ask(){
 if(busyChat){send("stopChat");return;}
 const question=$("question").value.trim();if(!question)return;
 $("chatError").hidden=true;busyChat=true;renderChat();
 if(!send("ask",{question})){busyChat=false;renderChat()}
}
function resetChat(){
 partial=null;busyChat=false;$("chatError").hidden=true;$("messages").replaceChildren();$("question").value="";renderChat();
}
$("question").addEventListener("input",renderChat);
$("question").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask()}});
function showState(s){
 const before=snapshot;
 snapshot=s;
 if(!loc(selected))selected=s.locations[0]?.id||"";
 if(s.active)selected=s.active;
 if(s.setupId){
  selected=s.setupId;
  if(waiting||(!before.setupId&&s.progress&&screen==="home")){waiting=false;navigate(s.progress?"provision":"home")}
  else if(screen==="provision")renderProgress();
 }
 if(!s.setupId&&screen==="provision")navigate("home");
 if(!s.error)lastError="";
 render();
 if(s.error&&s.error!==lastError){lastError=s.error;toast(s.error);switchTo="";verifying=false}
 if(!s.active&&before.active){
  if(verifying||$("dialogTitle").textContent.includes("exit"))closeModal();
  verifying=false;
  const next=loc(switchTo);switchTo="";
  if(next&&!s.error&&before.phase==="disconnecting"){selected=next.id;render();send("connect",{id:next.id})}
 }
 if(s.exit&&!s.checking&&verifying&&ready()){verifying=false;if(screen==="home")verify()}
}
window.meridianReceive=m=>{
 if(window.safetyUI?.receive(m))return;
 switch(m.kind){
  case "state":showState(m);break;
  case "macCheck":showMacCheck(m);break;
  case "installed":selected=m.id;navigate("home");toast("Server ready. Choose Connect to start your VPN.");break;
  case "prefs":prefs=m;renderPrefs();renderChat();window.safetyUI?.buttons();break;
  case "identity":identity=m.chosen;$("fileText").textContent=identity?"SSH key selected":"Choose SSH key file";$("fileHint").textContent=identity?"Clear":"Optional";window.safetyUI?.buttons();break;
  case "fatal":failed=m.text;render();toast(m.text);break;
  case "error":waiting=false;verifying=false;$("install").disabled=$("useTerminal").disabled=false;toast(m.text);break;
  case "chatError":busyChat=false;if(partial){partial.remove();partial=null}$("chatError").hidden=false;$("chatError").textContent=m.text;renderChat();toBottom();if(screen!=="chat")toast(m.text);break;
  case "question":
    busyChat=true;$("question").value="";$("chatError").hidden=true;
    partial=node("div","bubble ai","Thinking…");$("messages").append(node("div","bubble user",m.text),partial);
    while($("messages").childElementCount>10)$("messages").firstChild.remove();
    renderChat();toBottom();break;
  case "partial":case "answer":
    if(!partial)break;
    partial.textContent=m.text;
    if(m.kind==="answer"){busyChat=false;partial=null;renderChat()}
    toBottom();break;
  case "stopChat":if(partial){partial.textContent="Stopped.";partial=null}busyChat=false;renderChat();break;
  case "clearChat":resetChat();break;
 }
};
function primary(){
 const l=current();
 if(snapshot.progress)navigate("provision");
 else if(snapshot.setupId)modal("Finish in Terminal",["Find the Terminal window named “Set up Meridian”. Check the host fingerprint and sign in if prompted. Return here once you see “Ready”.","If the window has closed, wait for a setup error before retrying."],[["Read the walkthrough",()=>send("help",{section:"setup"}),"secondary"]],"Done");
 else if(snapshot.active)send("disconnect");
 else if(!l)form();
 else if(!l.ready)form(l,"retry");
 else {hideToast();send("connect",{id:l.id})}
}
function action(type,b){
 if(type!=="dismiss")hideToast();
 if(window.safetyUI?.act(type))return;
 switch(type){
 case "home":navigate("home");break;
 case "primary":primary();break;
 case "settings":navigate("settings");break;
 case "help":case "buy":case "walk":send("help",{section:{help:"start",buy:"buy",walk:"setup"}[type]});break;
 case "add":form();break;
 case "select":selectLocation(b.dataset.id);break;
 case "manage":manage(loc(b.dataset.id));break;
 case "exit":if(!current())send("help",{section:"start"});else if(!ready())privacy();else verify();break;
 case "country":choose(b.dataset.value);break;
 case "advanced":advanced($("advanced").hidden);if(!$("advanced").hidden)$("advanced").scrollIntoView({block:"end"});break;
 case "identity":send(identity?"clearIdentity":"chooseIdentity");break;
 case "review":review();break;
 case "editDraft":navigate("setup");break;
 case "install":case "useTerminal":
  if(waiting||!draft)return;
  waiting=true;$("install").disabled=$("useTerminal").disabled=true;
  if(!send(editing.mode,{...draft,ssh:{...draft.ssh,guided:identity&&type==="install"}})){
   waiting=false;$("install").disabled=$("useTerminal").disabled=false;
  }
  break;
 case "confirmHost":
  if(snapshot.progress?.step==="verify"){
   b.disabled=true;
   send("confirmHost",{id:snapshot.setupId,fingerprint:snapshot.progress.fingerprint});
  }
  break;
 case "cancelSetup":{
  const id=snapshot.setupId;
  if(!id||!snapshot.progress)return;
  if(snapshot.progress.step==="verify"){send("cancelSetup",{id});break}
  modal("Stop setup?",["Your server may be partly configured. Retry this same entry later to finish. Stopping setup doesn’t cancel your VPS bill."],[["Stop setup",()=>send("cancelSetup",{id}),"primary danger"]],"Keep going");
  break;
 }
 case "fingerprintHelp":send("help",{section:"fingerprint"});break;
 case "login":send("setLogin",{value:!prefs.login});break;
 case "checkMac":
  if(failed){toast(failed);break;}
  if(send("checkMac")){b.disabled=true;$("checkMacLabel").textContent="Checking this Mac…"}
  break;
 case "privacy":privacy();break;
 case "chat":navigate("chat");toBottom();break;
 case "send":ask();break;
 case "suggest":$("question").value=b.textContent;renderChat();$("question").focus();break;
 case "clearChat":if($("messages").childElementCount||$("question").value)modal("Clear this chat?",["Your conversation will be removed from Meridian. This won’t delete information already sent to DeepSeek."],[["Clear chat",()=>send("clearChat"),"danger primary"]]);break;
 case "removeKey":modal("Remove the API key?",["This clears the current chat and removes your key from this Mac’s Keychain. To revoke the key, use DeepSeek’s website."],[["Remove from Keychain",()=>send("deleteKey"),"danger primary"]]);break;
 case "editKey":case "getKey":case "quit":send(type);break;
 case "dismiss":hideToast();if(snapshot.error)send("dismiss");break;
 }
}
document.addEventListener("click",e=>{
 if(e.target===$("cover")){closeModal();return}
 const b=e.target.closest("[data-do]");if(!b||b.disabled)return;
 e.preventDefault();action(b.dataset.do,b);
});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"){
   if(!$("toast").hidden){e.preventDefault();hideToast()}
   else if(!$("cover").hidden){e.preventDefault();closeModal()}
   else if(screen!=="home"){e.preventDefault();if(!window.safetyUI?.back())navigate("home")}
 }
 if(e.key==="Tab"&&!$("cover").hidden){
  let bs=$("dialogButtons").querySelectorAll("button"),first=bs[0],last=bs[bs.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
});
if(!send("hello")){$("statusText").textContent="Mac app required";$("mainButton").textContent="Open Meridian.app"}

