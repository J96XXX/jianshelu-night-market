"""Compare a fresh in-memory conversion against both files. Never replace a release."""
import gzip
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from convert import convert, BASE

source = Path(sys.argv[1]) if len(sys.argv)>1 else Path('outputs/assets/source/army_girl.fbx')
binary, measured = convert(source)
folder = BASE/'models'
stored = json.loads((folder/'army_girl.json').read_text())
assert binary == (folder/'army_girl.low.glb').read_bytes()
assert gzip.decompress((folder/'army_girl.low.glb.gz').read_bytes()) == binary
assert all(stored[k]==v for k,v in measured.items())
print(json.dumps(measured,indent=2))
