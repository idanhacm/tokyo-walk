"""Clip GSI vector tiles to one Tokyo ward and write wards/<slug>/map.json.

Run by absolute path from an empty scratch directory, for example
  python3 /path/to/tools/geography.py sumida --origin 139.8107 35.7101
Without --origin the ward outline's representative point becomes (0, 0).
Taitō uses 139.796641 35.71067; keep an existing ward's origin when refreshing.
"""
import argparse,math,requests,mapbox_vector_tile,json,os
from pathlib import Path
from shapely.geometry import shape,box
from shapely import transform,union_all
from shapely.affinity import affine_transform
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
import numpy as np

def download(url,file):
    if not os.path.exists(file):
        r=requests.get(url,timeout=40)
        r.raise_for_status()
        Path(file).write_bytes(r.content)
    return Path(file).read_bytes()

def tile(lon,lat):
    return (lon+180)/360*65536,(1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)*32768

def get(p):
    x,y=p
    return download(f'https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap/16/{x}/{y}.pbf',f'{x}-{y}.pbf')

def parts(g,kind):
    if g.is_empty: return
    if g.geom_type==kind: yield g
    elif hasattr(g,'geoms'):
        for child in g.geoms: yield from parts(child,kind)

def coords(r):
    return [round(n,1) for p in r.coords for n in p]
def outline(g):
    return coords(orient(g,1).exterior)[:-2]

ROOT=Path(__file__).resolve().parents[1]
catalog=json.loads((ROOT/'wards/catalog.json').read_text(encoding='utf-8'))
parser=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('ward',choices=sorted(catalog),help='slug from wards/catalog.json')
parser.add_argument('--origin',nargs=2,type=float,metavar=('LON','LAT'),help='geographic origin of local metres')
args=parser.parse_args()
code=catalog[args.ward]['code']
ward=unary_union([shape(f['geometry']) for f in json.loads(download(f'https://raw.githubusercontent.com/niiyz/JapanCityGeoJson/master/geojson/13/{code}.json',f'ward-{code}.json'))['features']])
lon0,lat0=args.origin or ward.representative_point().coords[0]
w=transform(ward,tile,interleaved=False)
ox,oy=tile(lon0,lat0)
scale=40075016.6856*math.cos(math.radians(lat0))/65536
boundary=max(parts(affine_transform(w,[scale,0,0,scale,-ox*scale,-oy*scale]),'Polygon'),key=lambda g:g.area).simplify(.5)
x0,y0,x1,y1=w.bounds
tiles=[(x,y) for x in range(math.floor(x0),math.floor(x1)+1) for y in range(math.floor(y0),math.floor(y1)+1) if w.intersects(box(x,y,x+1,y+1))]
out=dict(border=outline(boundary),roads=[],rail=[],water=[],buildings=[])
splits=defaultdict(list)
def building(g,kind):
    if g.area<5:return
    g=g.simplify(.35)
    out['buildings'].append([kind,*outline(g)])

with ThreadPoolExecutor(4) as pool:
    for (x,y),raw in zip(tiles,pool.map(get,tiles)):
        clip=box((x-ox)*scale,(y-oy)*scale,(x+1-ox)*scale,(y+1-oy)*scale).intersection(boundary)
        layers=mapbox_vector_tile.decode(raw,default_options={'y_coord_down':True})
        for name in ('building','road','railway','waterarea'):
            if name not in layers:continue
            unit=scale/layers[name]['extent']
            for f in layers[name]['features']:
                p=f['properties']
                k=p['ftCode']
                if name=='road' and (k not in (2701,2703,2711) or p.get('motorway')==1):continue
                if name=='railway' and k not in (2801,2803):continue
                if name=='building' and (k not in (3101,3102) or p.get('lvOrder')):continue
                g=affine_transform(shape(f['geometry']),[unit,0,0,unit,(x-ox)*scale,(y-oy)*scale])
                if not g.is_valid:g=g.buffer(0)
                if not clip.contains(g):g=g.intersection(clip)
                if name in ('road','railway'):
                    for l in parts(g,'LineString'):
                        if l.length<.5:continue
                        if name=='road':out['roads'].append([p.get('rnkWidth',1),*coords(l.simplify(.24))])
                        else:out['rail'].append(coords(l.simplify(.3)))
                else:
                    for poly in parts(g,'Polygon'):
                        if name=='waterarea':splits['water'].append(poly)
                        elif poly.distance(clip.boundary)<.03:splits[k].append(poly)
                        else:building(poly,k-3101)
for key,polys in splits.items():
    for g in parts(union_all(polys),'Polygon'):
        if key=='water':
            if g.area>4:
                g=g.simplify(.42)
                out['water'].append([outline(g),*[coords(h)[:-2] for h in g.interiors]])
        else:building(g,key-3101)
print(args.ward,code,f'origin {lon0:.6f} {lat0:.6f}',len(tiles),'tiles',round(boundary.area),{k:len(v) for k,v in out.items()})
folder=ROOT/'wards'/args.ward
folder.mkdir(exist_ok=True)
(folder/'map.json').write_text(json.dumps(out,separators=(',',':')))
