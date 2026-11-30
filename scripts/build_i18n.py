"""Compile the reviewed interface catalogue for React and the standalone landing page."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parent.parent
codes=['hi-IN','bn-IN','mr-IN','te-IN']
d={}
for n,line in enumerate((ROOT/'scripts/i18n/interface.tsv').read_text().splitlines(),1):
 if not line.strip():continue
 row=line.split('\t')
 assert len(row)==5, f'Invalid translation row {n}: {len(row)} columns'
 assert all(row), f'Empty translation row {n}'
 d[row[0].strip()]=dict(zip(codes,row[1:]))
loc=json.loads((ROOT/'frontend/src/locales.json').read_text())
for key,value in loc['en-IN'].items():
 if isinstance(value,str) and key != 'name':d.setdefault(value,{c:loc[c][key] for c in codes})
blob=json.dumps(d,ensure_ascii=False,indent=2)
(ROOT/'frontend/src/interface.json').write_text(blob+'\n')
# This adapter owns only plain HTML. React uses tr() during rendering, never DOM mutation.
adapter=(ROOT/'scripts/i18n/static-adapter.js').read_text()
(ROOT/'frontend/public/interface-i18n.js').write_text('window.INTERFACE_COPY = '+blob+';\n'+adapter)
print(f'Compiled {len(d)} interface messages in five languages.')
