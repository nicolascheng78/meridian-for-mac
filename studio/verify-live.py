"""Read public Pages files over HTTPS and compare with a local build.

Run after a deployment from this commit completes. No credentials needed.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import sys
from urllib.parse import quote
from urllib.request import Request, urlopen

SITE = 'https://nicolascheng78.github.io/meridian-for-mac/'
ROOT = Path(__file__).resolve().parent.parent / 'docs'


def digest(stream):
    checksum = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 512), b""):
        checksum.update(chunk)
    return checksum.digest()


def verify(file):
    key = file.relative_to(ROOT).as_posix()
    path = '' if key == 'index.html' else quote(key)
    request = Request(SITE + path, headers={'User-Agent': 'Meridian-release-check/1.0'})
    try:
        with file.open('rb') as local, urlopen(request, timeout=75) as response:
            if response.url != request.full_url or response.status != 200:
                raise ValueError('unexpected response')
            if digest(local) != digest(response):
                raise ValueError('content differs from this checkout')
        print('OK', key, flush=True)
        return True
    except Exception as error:
        print('FAIL', key, error, flush=True)
        return False


if __name__ == '__main__':
    files = [path for path in ROOT.rglob('*') if path.is_file() and not path.name.startswith('.')]
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(verify, files))
    print(sum(results), 'of', len(files), 'public files match')
    sys.exit(0 if all(results) else 1)
