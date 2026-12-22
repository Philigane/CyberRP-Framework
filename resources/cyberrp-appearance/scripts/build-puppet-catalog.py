"""Build puppet recipe tables from WolvenKit JSON exports of the game's CCO and APP resources.

Usage: python build-puppet-catalog.py <directory with both *_cco.inkcharcustomization.json> <directory with *.app.json>
Only resource references, material variants, chunk masks and morph target names enter the client.
"""
from pathlib import Path, PureWindowsPath
import argparse
import functools
import json

args = argparse.ArgumentParser(description=__doc__)
args.add_argument('cco', type=Path)
args.add_argument('appearances', type=Path)
inputs = args.parse_args()
root = Path(__file__).resolve().parents[1]
output = root / 'client/src/game'
def defs(sex):
    file = next(inputs.cco.rglob(sex + '_cco.inkcharcustomization.json'))
    data = json.loads(file.read_text(encoding='utf-8-sig'))['Data']['RootChunk']
    return [item['Data'] for key in ('head', 'body', 'arms')
            for item in data[key + 'CustomizationOptions'] if 'Data' in item]

def v(value):
    return value.get('$value', '') if isinstance(value,dict) else value

def collect(sex):
 opts={v(o['name']):o for o in defs(sex)}
 conf=json.loads((root/'cyberrp-appearance.config.json').read_text(encoding='utf8'))
 names={q['name'] for q in conf['options']}|{'h_default_arms_colors_tpp','body_color_censored','skin_type_01','eyes_color','teeth','hair_color1'}
 todo=list(names)
 while todo:
  o=opts.get(todo.pop(),{})
  for entry in o.get('options',[]):
   for ref in entry['names']:
    n=v(ref)
    if n not in names and 'fpp' not in n: names.add(n);todo.append(n)
 return {n:o for n,o in opts.items() if n in names}
def path(o):return v(o.get('resource',{}).get('DepotPath',''))
files={f.name[:-5].lower():f for f in inputs.appearances.rglob('*.json')}
@functools.lru_cache(maxsize=3)
def appearances(p):
 f=files.get(PureWindowsPath(str(p)).name.lower())
 if not f:return {}
 root=json.loads(f.read_text(encoding='utf-8-sig'))['Data']['RootChunk']
 return {v(a['Data']['name']):a['Data'] for a in root.get('appearances',[]) if 'Data' in a}
parts=[]; ids={}; tables={}
for sex in ('male','female'):
 opts=collect(sex);table={}
 for n,o in opts.items():
  if o.get('definitions'):
   apps=appearances(path(o)); values=[]
   for a in o['definitions']:
    app=apps.get(v(a['name'])); pieces=[]
    if app:
     for c in ((app.get('compiledData') or {}).get('Data') or {}).get('Chunks',[]):
      kind={'entMorphTargetSkinnedMeshComponent':'morph','entGarmentSkinnedMeshComponent':'garment','entSkinnedMeshComponent':'skinned','entCharacterCustomizationSkinnedMeshComponent':'skinned'}.get(c['$type'])
      if not kind or not c.get('isEnabled',1):continue
      resource=v(c.get('morphResource' if kind=='morph' else 'mesh',{}).get('DepotPath',''))
      if not resource or 'fpp' in str(resource).lower():continue
      key=(kind,str(resource),str(v(c['meshAppearance'])),str(c['chunkMask']),str(v(((c.get('skinning') or {}).get('Data') or {}).get('bindName','root'))))
      if key not in ids:ids[key]=len(parts);parts.append(key)
      pieces.append(ids[key])
    values.append(pieces if app or v(a['name']) == 'None' else None)
   if any(values):table[n]={'parts':values}
  elif o.get('options'):
   table[n]={'links':[[v(t) for t in a['names'] if 'fpp' not in str(v(t)).lower()] for a in o['options']]}
 tables[sex]=table
result={'parts':parts,'tables':tables}
dest=(output/'puppet-visuals.json')
dest.write_text(json.dumps(result,separators=(',',':'))+'\n')
print(len(parts),dest.stat().st_size)
out={}
for sex in ('male','female'):
 body=[]; regions={}
 for o in defs(sex):
  n=v(o['name'])
  if n in ('nose','eyes','jaw','ear','mouth'):
   regions[n]=[v(t['morphName']) for t in o['morphNames']]
  if n not in ['hair_color1','skin_type_01','body_color_censored','eyes_color','teeth','h_default_arms_colors_tpp','h_default_arms_colors']:continue
  app=appearances(o['resource']['DepotPath']['$value'])[v(o['definitions'][0]['name'])]
  chunks=app['compiledData'].get('Data',{}).get('Chunks',[])
  print(sex,n,len(chunks))
  for c in chunks:
   kind={'entMorphTargetSkinnedMeshComponent':'morph','entSkinnedMeshComponent':'skinned','entGarmentSkinnedMeshComponent':'garment'}.get(c['$type'])
   if not kind or not c.get('isEnabled',1):continue
   resource=v(c.get('morphResource' if kind=='morph' else 'mesh',{}).get('DepotPath',''))
   if not resource or 'fpp' in str(resource).lower():continue
   body.append(dict(kind=kind,name=v(c['name']),resource=resource,variant=v(c['meshAppearance']),mask=str(c['chunkMask']),bind=v(c.get('skinning',{}).get('Data',{}).get('bindName','root'))))
 out[sex]={'components':body,'regions':regions}
 print(sex,len(body),list(regions))
(output/'puppet-bodies.json').write_text(json.dumps(out,indent=2)+'\n')
