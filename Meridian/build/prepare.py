"""Extract the two pinned release tarballs provided beside the project."""
from pathlib import Path
import hashlib, os, tarfile, shutil
root=Path(__file__).resolve().parents[1]
work=Path(os.environ.get("WORK",root.parent/"scratch")).resolve()
origin=Path(os.environ.get("SOURCES",root.parent/"upstream")).resolve()
out=work/"upstream"
out.mkdir(parents=True,exist_ok=True)
for name,expected in (
 ("openvpn-2.6.24","159bd402bac1dfba4aafb021bf788be6a18b2238d1214d60fdc6713a72cf1f32"),
 ("openssl-3.5.10","809c73022dfbda5dc7c6c6908cb838d59cbbace61c02f4e6b5cbf0b3c456ca03")):
    archive=out/(name+".tar.gz")
    if not archive.exists():
        shutil.copyfile(origin/archive.name,archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=expected:
        raise RuntimeError(f"{name} archive mismatch")
    if not (out/name).exists():
        with tarfile.open(archive) as tar:
            if not all(entry.name.split("/")[0]==name for entry in tar):
                raise RuntimeError("unexpected top-level entry")
            tar.extractall(out,filter="data")
    print("Verified",archive.name)
