const path=require('path'),fs=require("fs"),crypto=require("crypto"),sharp=require("sharp")
const root=path.resolve(__dirname,".."),imageDir=path.join(root,"docs/images")
async function run(){
 fs.mkdirSync(imageDir,{recursive:true})
 const read=name=>fs.readFileSync(path.join(root,"docs/guide."+name),"utf8")
 let html=read("html"),js=read("js");
 html=html.replace("{{STYLE}}",()=>read("css")).replace("{{SCRIPT}}",()=>js).replace("{{SCRIPT_HASH}}",crypto.createHash("sha256").update(js).digest("base64"))
 const map={ICON:"assets/AppIcon.png",LIGHTHOUSE:"ui/globe.png",ADD:"../scratch/screens/add.png",LIVE:"../scratch/screens/sg.png",CHAT:"../scratch/screens/chat.png",FINGERPRINT:"../scratch/screens/fingerprint.png",SAFETY:"../scratch/screens/safety.png",FINDING:"../scratch/screens/finding.png"}
 for(const [id,file] of Object.entries(map)){
   const source=path.join(root,file),dest=path.join(imageDir,id.toLowerCase()+".webp")
   if(fs.existsSync(source)){
    await sharp(source).resize(id==="ICON"?110:id==="LIGHTHOUSE"?980:522).webp({quality:92}).toFile(dest)
   }
   if(!fs.existsSync(dest))throw Error("Missing guide illustration "+id)
   html=html.replace("{{"+id+"}}","data:image/webp;base64,"+fs.readFileSync(dest).toString("base64"))
 }
 if(html.includes("{{"))throw Error("Unresolved guide field")
 fs.writeFileSync(path.join(root,"docs/Help.html"),html)
 fs.copyFileSync(path.join(root,"docs/Help.html"),path.join(root,"../Meridian-Guide.html"))
}
run().catch(e=>{console.error(e);process.exitCode=1})
