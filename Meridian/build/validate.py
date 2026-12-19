#!/usr/bin/env python3
"""Offline consistency checks for Meridian's ad hoc signed Mac distribution.

This checks bytes and layout, not publisher identity, Gatekeeper or execution.
Use Apple's codesign on macOS for native signature verification.
"""
from pathlib import Path
from hashlib import sha256
from struct import unpack_from
import sys
import plistlib

def require(ok, message):
    if not ok:
        raise ValueError(message)

def digest(b):
    return sha256(b).digest()

def int32(b, offset=0):
    return unpack_from(">I", b, offset)[0]

def extract(b, offset, size):
    require(offset >= 0 and size > 0 and offset + size <= len(b), "invalid length")
    return b[offset:offset+size]

def signature(arch, offset, size, identifier, info, resources):
    sig=extract(arch,offset,size)
    require(int32(sig) == 0xfade0cc0 and int32(sig,4)<=size, "code signature superblob")
    parts={}
    for i in range(int32(sig,8)):
        key, ptr=unpack_from(">II",sig,12+8*i)
        require(key not in parts, "duplicate signature slot")
        parts[key]=extract(sig,ptr,int32(sig,ptr+4))
    cd=parts[0]
    require(int32(cd)==0xfade0c02 and int32(cd,12)&2, "expected ad hoc signature")
    hashes, name, special, pages, limit, length, kind, _, shift=unpack_from(">5I4B",cd,16)
    require(cd[name:].split(b'\0',1)[0].decode()==identifier, "code identifier")
    require(kind==2 and length==32 and shift in (12,14) and limit==offset, "SHA256 code limit")
    block=1<<shift
    require((limit+block-1)//block==pages, "code pages")
    for i in range(pages):
        expected=digest(arch[i*block:min(limit,(i+1)*block)])
        require(expected==extract(cd,hashes+length*i,length), f"changed code page {i} of {identifier}")
    special_data={2:parts.get(2),5:parts.get(5),7:parts.get(7)}
    if info:
        special_data.update({1:info,3:resources})
        require(special>=3,"missing main bundle hashes")
    for i in range(1,special+1):
        content=special_data.get(i)
        expected=digest(content) if content else bytes(length)
        require(expected==extract(cd,hashes-i*length,length),f"special hash #{i} of {identifier}")
    return digest(cd)[:20],pages

ARCH={0x01000007:"Intel 64",0x0100000c:"Apple silicon"}
def executable(path, identifier, info=None, resources=None):
    require(path.stat().st_mode & 0o111 == 0o111, f"missing execute bit {path}")
    fat=path.read_bytes()
    require(int32(fat)==0xcafebabe and int32(fat,4)==2, "expected two architectures")
    seen=set()
    hashes=[]
    end=48
    for i in range(2):
        cpu,subtype,begin,length,align=unpack_from(">5I",fat,8+i*20)
        require(cpu not in seen and cpu in ARCH, "invalid CPU")
        seen.add(cpu)
        require(begin>=end and begin%(1<<align)==0 and (cpu!=0x0100000c or begin%16384==0), "bad slice alignment")
        end=begin+length
        data=extract(fat,begin,length)
        magic,t,st,filetype,commands,command_bytes,flags,_=unpack_from("<8I",data)
        require(magic==0xfeedfacf and t==cpu and st==subtype and filetype==2 and flags&0x200000,"Mach-O executable or PIE")
        d=32
        sig=None
        ver=None
        libs=[]
        for _ in range(commands):
            cmd,size=unpack_from("<II",data,d)
            require(size>=8 and d+size<=command_bytes+32,"bad load command")
            if cmd==0x1d:
                sig=unpack_from("<II",data,d+8)
            elif cmd==0x32:
                platform,ver=unpack_from("<II",data,d+8)
                require(platform==1,"wrong platform")
            elif cmd in (0xc, 0x80000018, 0x8000001f):
                off=unpack_from("<I",data,d+8)[0]
                library=data[d+off:d+size].split(b"\0",1)[0].decode()
                require(library.startswith(("/usr/lib/","/System/Library/Frameworks/")), f"unexpected dylib {library}")
                libs.append(library)
            elif cmd==0x8000001c:
                raise ValueError("unexpected LC_RPATH")
            d+=size
        require(sig and ver and ver<=0x000d0000 and d==command_bytes+32 and libs,"deployment and signature")
        h,pages=signature(data,*sig,identifier,info,resources)
        hashes.append(h)
        print(f"{path.name} · {ARCH[cpu]} · macOS {ver>>16}.{(ver>>8)&255} · {pages} pages · {len(libs)} system libraries · {h.hex()}")
    return hashes

def verify(bundle):
    contents=bundle/'Contents'
    for p in bundle.rglob("*"):
        require(not p.is_symlink() and (p.is_dir() or p.is_file()), f"unsafe bundle member {p}")
        require(p.stat().st_mode&0o022==0, f"writable by group or others {p}")
    info=(contents/'Info.plist').read_bytes()
    plist=plistlib.loads(info)
    identifier=plist['CFBundleIdentifier']
    require(identifier=='local.meridian.vpn' and plist['CFBundleExecutable']=='Meridian' and plist['LSUIElement'] and plist['LSMinimumSystemVersion']=='13.0', "app plist")
    resources=(contents/'_CodeSignature/CodeResources').read_bytes()
    files=plistlib.loads(resources)['files2']
    actual={str(p.relative_to(contents)) for p in contents.rglob("*") if p.is_file()}
    require(set(files)==actual-{"Info.plist","MacOS/Meridian","_CodeSignature/CodeResources"}, "unsealed or missing resources")
    executable(contents/'MacOS/Meridian',identifier,info,resources)
    for path,meta in sorted(files.items()):
        p=contents/path
        if path.startswith("MacOS/"):
            tag={"MeridianCore":".core","openvpn":".openvpn"}[p.name]
            hashes=executable(p,identifier+tag)
            require(meta['cdhash'] in hashes and all(h.hex() in meta['requirement'] for h in hashes), f"nested requirement {path}")
        else:
            require(path.startswith("Resources/") and digest(p.read_bytes())==meta['hash2'],f"changed resource {path}")
    print(f"PASS · 6 signed architecture slices and {len(files)-2} resources. Ad hoc integrity only.")

if __name__=="__main__":
    verify(Path(sys.argv[1]))
