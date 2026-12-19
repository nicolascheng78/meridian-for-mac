"use strict";
window.safetyUI=(()=>{
 let server=null,report=null,checking=false,reviewing=false,answered=false,rechecking=false;
 const statuses={pass:"Passed",unknown:"Unknown",review:"Review",attention:"Attention"};
 const rank={attention:0,review:1,unknown:2,pass:3};
 const match=m=>report&&m.id===report.id&&m.token===report.token;
 const ref=()=>({id:report.id,token:report.token});
 const setText=(id,text)=>{$(id).textContent=text;$(id).hidden=!text};
 function buttons(){
  if(!server)return;
  $("inspectFileText").textContent=identity?"SSH key selected":"Choose SSH key file";
  $("inspectFileHint").textContent=identity?"Clear":"Optional";
  for(const name of ["checkUser","checkPort","inspectIdentity"])$(name).disabled=checking;
  $("inspectTerminal").hidden=checking||!identity;
  $("inspectNote").textContent=identity?"Choose Terminal if the key needs a passphrase. No key file will be uploaded.":"For a password or default key, use Terminal. SSH handles your password.";
  label($("runInspect"),checking?"close":identity?"shield":"terminal",checking?"Stop check":identity?"Check VPS now":"Check in Terminal");
  $("safetyGetKey").hidden=!!prefs.hasKey;
  $("reportPreview").hidden=reviewing||answered;
  $("responseAI").hidden=!reviewing&&!answered;
  label($("reviewSend"),reviewing?"stop":answered?"back":prefs.hasKey?"spark":"key",reviewing?"Stop review":answered?"Back to findings":prefs.hasKey?"Send to DeepSeek":"Add DeepSeek API key");
  $("reviewBilling").textContent=reviewing?"Stopping a request may still incur charges.":answered?"The original checks stay separate from AI advice.":prefs.hasKey?"Uses your DeepSeek API account. Fees may apply.":"Adding a key does not send your report.";
 }
 function open(l){
  if(!l||!l.ready)return;
  close();
  server=l;
  $("safetyName").textContent=countryName(l.country)+(l.city&&l.city!==countryName(l.country)?" · "+l.city:"");
  $("safetyScope").textContent="Checking the profile on this Mac.";
  $("safetyHeadline").textContent="Checking your configuration…";
  $("safetyTime").textContent="";$("findings").replaceChildren();
  $("safetyStatus").dataset.level="pending";
  $("inspectButton").disabled=$("previewReview").disabled=true;
  navigate("safety");$("safetyBody").scrollTop=0;
  send("safety",{id:l.id});
 }
 function close(){
  if(!server)return;
  server=report=null;checking=reviewing=answered=rechecking=false;
  $("safetyReply").textContent=$("previewPayload").textContent="";
  $("inspectSummary").replaceChildren();$("checkUser").value="";
  $("findings").replaceChildren();
  send("closeSafety");send("clearIdentity");
 }
 function back(){
  if(screen!=="vpsCheck"&&screen!=="reviewAI")return false;
  if(checking){send("cancelInspection",ref());checking=false}
  if(reviewing){send("stopReview",ref());reviewing=false}
  if(rechecking){open(server);return true}
  navigate("safety");send("clearIdentity");return true;
 }
 function display(r){
  report=r;checking=reviewing=answered=rechecking=false;
  const failed=r.findings.filter(x=>x.status==="attention").length;
  const unresolved=r.findings.filter(x=>x.status!=="pass").length;
  const total=r.findings.length,pass=total-unresolved;
  $("safetyStatus").dataset.level=failed?"attention":unresolved?"review":"pass";
  $("safetyHeadline").textContent=failed?failed+" check"+(failed===1?" needs":"s need")+" attention":unresolved?unresolved+" item"+(unresolved===1?"":"s")+" to review":pass+" checks passed";
  $("safetyScope").textContent=r.server?"Mac and VPS checked · "+pass+" of "+total+" passed":"Saved configuration only. VPS not checked.";
  $("inspectLabel").textContent=r.server?"Recheck VPS":"Check VPS too";
  $("safetyTime").textContent=new Date(r.at*1000).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
  $("inspectButton").disabled=$("previewReview").disabled=false;
  const sorted=r.findings.slice().sort((a,b)=>rank[a.status]-rank[b.status]);
  $("findings").replaceChildren(...sorted.map(f=>{
    const el=node("details","finding");el.dataset.level=f.status;
    const summary=node("summary"),status=node("small","result",statuses[f.status]);
    summary.append(node("span","",f.name),status,glyph("next"));
    el.append(summary,node("p","",f.explanation));
    return el;
  }));
  $("safetyReply").textContent="";
  $("previewPayload").textContent=r.preview;
  buttons();navigate("safety");$("safetyBody").scrollTop=0;
 }
 function inspect(){
  if(!report)return;
  checking=false;send("clearIdentity");
  $("inspectSummary").replaceChildren(summary(server,[["Server",server.host]]));
  $("checkUser").value=server.setupUser||"root";
  $("checkPort").value=server.setupPort||"22";
  setText("inspectStatus","");buttons();
  navigate("vpsCheck");$("inspectBody").scrollTop=0;
 }
 function runInspect(terminal){
  if(checking){send("cancelInspection",ref());return}
  const user=$("checkUser").value.trim(),port=$("checkPort").value.trim();
  if(!/^[a-z_][a-z0-9_-]{0,31}$/.test(user))return formError("checkUser","Enter your SSH username.");
  if(!/^\d+$/.test(port)||+port<1||+port>65535||+port===server.port)return formError("checkPort","Use your SSH port. It must differ from the VPN port.");
  const guided=identity&&!terminal;
  checking=true;rechecking=report.server;buttons();
  setText("inspectStatus",guided?"Checking your VPS…":"Sign in through Terminal if prompted. Then return here.");
  $("inspectStatus").className="hint";$("inspectStatus").scrollIntoView({block:"nearest"});
  if(!send("inspectServer",{...ref(),ssh:{user,sshPort:+port,guided}})){checking=false;buttons()}
 }
 function preview(){
  if(!report)return;
  setText("reviewProblem","");buttons();
  navigate("reviewAI");$("reviewAIBody").scrollTop=0;
 }
 function request(){
  if(answered){answered=false;$("safetyReply").textContent="";back();return}
  if(reviewing){send("stopReview",ref());return}
  if(!prefs.hasKey){send("editKey");return}
  if(!report)return;
  reviewing=true;setText("reviewProblem","");
  $("replyTitle").textContent="Reviewing the findings…";
  $("safetyReply").textContent="Waiting for DeepSeek…";buttons();
  $("reviewAIBody").scrollTop=0;
  if(!send("reviewSafety",ref())){reviewing=false;buttons()}
 }
 function receive(m){
  if(!server)return false;
  if(m.kind==="clearChat"){
   reviewing=answered=false;$("safetyReply").textContent="";buttons();return false;
  }
  if(m.kind==="safety"&&m.id===server.id){
   display(m);send("clearIdentity");return true;
  }
  if(!match(m))return false;
  switch(m.kind){
   case "inspectionStarted":break;
   case "inspectionError":
    checking=false;$("inspectStatus").className="inline-error";
    setText("inspectStatus",m.text);buttons();$("inspectStatus").scrollIntoView({block:"nearest"});break;
   case "reviewPartial":case "reviewDone":
    if(!reviewing)return true;
    $("safetyReply").textContent=m.text;
    if(m.kind==="reviewDone"){
     reviewing=false;answered=true;$("replyTitle").textContent="DeepSeek’s assessment";buttons();
    }
    break;
   case "reviewStopped":case "reviewError":
    reviewing=answered=false;$("safetyReply").textContent="";buttons();
    setText("reviewProblem",m.kind==="reviewError"?m.text:"Review stopped.");
    $("reviewProblem").scrollIntoView({block:"nearest"});break;
   default:return false;
  }
  return true;
 }
 function act(type){
  switch(type){
   case "safety":open(current());break;
   case "safetyHelp":send("help",{section:"safety"});break;
   case "refreshSafety":open(server);break;
   case "inspect":inspect();break;
   case "runInspect":case "inspectTerminal":runInspect(type==="inspectTerminal");break;
   case "safetyBack":back();break;
   case "previewReview":preview();break;
   case "reviewSend":request();break;
   default:return false;
  }
  return true;
 }
 return {open,receive,buttons,act,back,close};
})();
