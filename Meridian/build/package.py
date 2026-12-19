#!/usr/bin/env python3
"""Write a Mac ZIP and optional matching source package without private data."""
import os, sys, zipfile, stat, hashlib
from pathlib import Path
from validate import verify

project=Path(__file__).resolve().parent.parent
dest=Path(os.environ.get("DEST",project.parent)).resolve()
work=Path(os.environ.get("WORK",project.parent/"scratch")).resolve()
bundle=Path((work/"current-app").read_text().strip())
sources={"openvpn-2.6.24.tar.gz":"159bd402bac1dfba4aafb021bf788be6a18b2238d1214d60fdc6713a72cf1f32",
         "openssl-3.5.10.tar.gz":"809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03"}
def check(value,message):
    if not value: raise ValueError(message)
def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def add(z,path,name,executable=False):
    check(path.is_file() and not path.is_symlink(),f"expected regular file {path}")
    check(".." not in Path(name).parts and not name.startswith("/"),"unsafe archive path")
    info=zipfile.ZipInfo.from_file(path,name)
    info.create_system=3
    info.external_attr=(stat.S_IFREG | (0o755 if executable else 0o644))<<16
    info.compress_type=zipfile.ZIP_STORED if name.endswith(".tar.gz") else zipfile.ZIP_DEFLATED
    z.writestr(info,path.read_bytes(),compresslevel=7)
def save(path,fn):
    temp=path.with_suffix(".zip.part")
    with zipfile.ZipFile(temp,"w") as z:fn(z)
    with zipfile.ZipFile(temp) as z:
        check(z.testzip() is None,"CRC")
        check(len(z.namelist())==len(set(z.namelist())),"duplicate archive path")
    temp.replace(path)
    path.chmod(0o644)
    print(path.name,f"{path.stat().st_size/1e6:.2f} MB")
def app_zip(z):
    root="Meridian for Mac/"
    guide=project/"docs/Help.html"
    check(guide.read_bytes()==(bundle/"Contents/Resources/Help.html").read_bytes(),"guide mismatch")
    add(z,guide,root+"Start Here.html")
    add(z,project/"docs/Welcome.txt",root+"Read Me.txt")
    for p in sorted(bundle.rglob("*")):
        if not p.is_file():continue
        rel=p.relative_to(bundle).as_posix()
        add(z,p,root+"Meridian.app/"+rel,rel.startswith("Contents/MacOS/"))
def source_zip(z):
    root="Meridian-Source/"
    allow={"assets","build","docs","engine","native","server","tests","ui","vendor","go.mod","go.sum","README.md","TESTING.md"}
    for path in sorted(project.rglob("*")):
        relative=path.relative_to(project)
        if relative.parts[0] not in allow or any(f.startswith(".") or f=="__pycache__" for f in relative.parts) or not path.is_file():continue
        check(path.suffix.lower() not in {".ovpn",".pem",".key",".p12",".vault",".log",".img",".so",".pyc"},"private or temporary file")
        add(z,path,root+"Meridian/"+relative.as_posix(),path.suffix in (".sh",".py") and relative.parts[0] in {"build","tests"})
    for filename,expected in sources.items():
        path=work/"upstream"/filename
        check(checksum(path)==expected,"source checksum")
        add(z,path,root+"upstream/"+filename)
    for name in ["README.md","TESTING.md","build/package.py","server/check.sh","vendor/golang.org/x/sys/LICENSE"]:
        check(root+"Meridian/"+name in z.namelist(),"missing "+name)
    add(z,bundle/"Contents/Resources/Licenses/Go-LICENSE.txt",root+"upstream/Go-LICENSE.txt")
    add(z,project/"README.md",root+"Read Me.md")

if __name__=="__main__":
    verify(bundle)
    dest.mkdir(exist_ok=True,parents=True)
    save(dest/"Meridian-Mac.zip",app_zip)
    if "--app-only" not in sys.argv:
        save(dest/"Meridian-Full-Source.zip",source_zip)
        files=[dest/n for n in ("Meridian-Mac.zip","Meridian-Full-Source.zip","Meridian-Guide.html","Meridian-Preview.png","Meridian-Safety.png")]
        (dest/"SHA256SUMS.txt").write_text("".join(checksum(p)+"  "+p.name+"\n" for p in files if p.is_file()))
        (dest/"SHA256SUMS.txt").chmod(0o644)
