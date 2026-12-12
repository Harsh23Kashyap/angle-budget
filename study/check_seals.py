import hashlib,json
from pathlib import Path
for file,expected in json.loads(Path('EVIDENCE_SEAL.json').read_text()).items():
 assert hashlib.sha256(Path(file).read_bytes()).hexdigest()==expected,file
print('All recorded scientific file seals unchanged')
