"""Export the public site and a local, double-clickable copy. No account files."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re
import stat
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

PROJECT = Path(__file__).resolve().parent.parent
WEB = PROJECT / "docs"
EXPORT = Path(sys.argv[1]) if len(sys.argv)>1 else PROJECT / "scratch" / "Meridian-Website.zip"


def hash64(value):
    return b64encode(sha256(value.encode()).digest()).decode()


def inline_fonts(source):
    for font in (WEB / "assets").glob("*.woff2"):
        data = b64encode(font.read_bytes()).decode()
        source = source.replace(f"url(assets/{font.name})", f"url(data:font/woff2;base64,{data})")
    return source


def local_pages():
    html = (WEB / "index.html").read_text()
    style = inline_fonts((WEB / "meridian.css").read_text())
    code = (WEB / "meridian.js").read_text()
    # Local fonts cannot always be loaded from a file URL, so embed them.
    # Pin the exact inline script and styles using content security policy.
    style = style.replace("url(assets/", "url(docs/assets/")
    html = re.sub('  <link rel="preload".*?\\n', '', html)
    for attribute in ("href", "src", "srcset"):
        for directory in ("assets/", "downloads/"):
            prefix = f'{attribute}="'
            html = html.replace(prefix+directory, prefix+"docs/"+directory)
    html = html.replace('href="guide.html', 'href="Setup%20guide.html')
    html = html.replace('  <link rel="stylesheet" href="meridian.css">', "<style>"+style+"</style>")
    html = html.replace('  <script src="meridian.js" defer></script>', "")
    html = html.replace('</body>', "<script>"+code+"</script>\n</body>")
    policy = f"script-src 'sha256-{hash64(code)}'; style-src 'sha256-{hash64(style)}'; img-src file: data:; font-src data:;"
    html = html.replace("script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self';",policy)
    assert policy in html and '<script src=' not in html
    guide = inline_fonts((WEB / "guide.html").read_text())
    guide = guide.replace("font-src 'self';","font-src data:;").replace("img-src data: 'self';","img-src data: file:;")
    guide = guide.replace('href="./index.html"','href="Open%20Meridian.html"')
    for directory in ("downloads/", "assets/"):
        guide = guide.replace('href="'+directory,'href="docs/'+directory)
    return html.encode(),guide.encode()


def write_item(archive, key, data):
    entry = ZipInfo("Meridian Website/"+key, date_time=(2026,12,19,0,0,0))
    entry.create_system = 3
    entry.external_attr = (stat.S_IFREG|0o644)<<16
    entry.compress_type = ZIP_STORED if key.endswith(".zip") else ZIP_DEFLATED
    archive.writestr(entry, data, compresslevel=7)


instructions = """Meridian for Mac · Website

Extract the whole folder and double-click Open Meridian.html.
Setup guide.html opens the searchable manual. Keep docs next to both.
The demo uses sample data. No VPN connection or AI request runs in the browser.

The Mac app is an early preview. It has not been tested on a Mac. It has
no Apple notarization or kill switch. Read docs/downloads/TESTING.txt
before installing. Keep macOS protections enabled.

The Mac app and complete corresponding source are in docs/downloads.
The site and GitHub Pages downloads are in docs. The artwork generators
and tests are in studio. See studio/README.md for development instructions.
"""


def export():
    home, guide = local_pages()
    EXPORT.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(EXPORT,"w") as archive:
        write_item(archive, "Read me.txt", instructions.encode())
        write_item(archive, "Open Meridian.html", home)
        write_item(archive, "Setup guide.html", guide)
        files = [WEB / name for name in ["index.html","guide.html","meridian.css","meridian.js",".nojekyll"]]
        for folder, extensions in [
            (WEB/"assets",{".txt",".woff2",".png",".jpg",".webp"}),
            (WEB/"downloads",{".zip",".html",".txt"}),
            (PROJECT/"studio",{".md",".py",".cjs"}),
        ]:
            files.extend(item for item in folder.iterdir()
                         if item.is_file() and item.suffix in extensions and not item.name.startswith("."))
        for file in sorted(files):
            if file.is_symlink():
                raise ValueError("Refusing to export symbolic link")
            write_item(archive, file.relative_to(PROJECT).as_posix(), file.read_bytes())
    with ZipFile(EXPORT) as archive:
        bad = archive.testzip()
        if bad:
            raise ValueError(bad)
        for line in (WEB/"downloads"/"SHA256SUMS.txt").read_text().splitlines():
            digest,name=line.split("  ")
            assert sha256(archive.read("Meridian Website/docs/downloads/"+name)).hexdigest()==digest
    print(EXPORT, EXPORT.stat().st_size, "bytes, checked")


if __name__ == "__main__":
    export()
