const {chromium}=require("playwright"),{pathToFileURL}=require("url"),fs=require("fs"),path=require("path");
const root=path.resolve(__dirname,'../..'),screens=path.join(root,'scratch/screens');
const dataURL=p=>"data:image/png;base64,"+fs.readFileSync(p).toString("base64");
(async()=>{
 const browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:1180,height:772},deviceScaleFactor:1.5});
 const tile=(id,c)=>`<figure style="--hue:${c}"><img src="${dataURL(path.join(screens,id+".png"))}" alt=""></figure>`
 await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
 *{box-sizing:border-box;margin:0} body{height:100vh;background:radial-gradient(ellipse at 10% 96%,#423c69,transparent 55%),radial-gradient(ellipse at 99% 0,#334566,transparent 60%),#1a2035;color:white;padding:35px 45px;font-family:system-ui,sans-serif}header,main{display:flex;align-items:center;justify-content:space-between}
 header{margin-bottom:29px}h1{display:flex;align-items:center;gap:7px;letter-spacing:-1.2px;font-size:31px;font-weight:620}h1 img{width:55px;height:55px;margin-left:-6px}p{font-size:15px;color:#d0d9f1;letter-spacing:.02px}
 main{gap:29px;align-items:flex-start}
 figure{flex:1;border-radius:21px;position:relative;background:#101422;box-shadow:0 0 0 1px #ffffff2e,0 16px 48px #07081870}
 figure:before{content:"";position:absolute;top:-7px;left:calc(50% - 9px);z-index:2;width:18px;height:18px;transform:rotate(45deg);border-radius:4px;background:var(--hue)}
 figure img{width:100%;display:block;border-radius:21px;position:relative;z-index:3}
 footer{margin-top:30px;display:flex;justify-content:space-between;align-items:center;color:#c5cbe0;font-size:13px}
 footer span{font-weight:550;color:#e8eafa}
 </style></head><body><header><h1><img src="${dataURL(path.join(root,"Meridian/assets/AppIcon.png"))}"> Meridian</h1><p>Personal VPN for the Mac menu bar</p></header>
 <main>${tile("first","#101d48")}${tile("sg","#14234e")}${tile("id","#101e46")}</main>
 <footer><span>Welcome &nbsp; / &nbsp; Singapore &nbsp; / &nbsp; Indonesia</span>Interface preview with example servers and traffic</footer></body></html>`)
 await page.screenshot({path:path.join(root,"Meridian-Preview.png")});
 await page.evaluate(({tiles,labels,title,caption})=>{
    document.querySelector("header p").textContent=title;
    document.querySelector("main").innerHTML=tiles;
    document.querySelector("footer span").textContent=labels;
    document.querySelector("footer").lastChild.textContent=caption;
 },{tiles:tile("safety","#202844")+tile("finding","#202844")+tile("aiResult","#202844"),title:"Safety check  ·  Optional DeepSeek review",labels:"Saved configuration   /   VPS findings   /   AI assessment",caption:"Illustrative results and a sample reply"});
 await page.screenshot({path:path.join(root,"Meridian-Safety.png")});await browser.close()
})().catch(err=>{console.log(err);process.exitCode=1})
