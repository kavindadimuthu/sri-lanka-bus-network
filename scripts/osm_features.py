#!/usr/bin/env python3
"""Extract OSM features useful for stop matching (bus stops/stations, places, junctions, bridges, POIs)."""
import osmium, json, collections, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = ('highway','amenity','place','railway','public_transport','bus','ref','shelter','religion','population','man_made','bridge','junction','landuse','military','shop','office','tourism','historic','leisure','natural','waterway','building')
class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.out=[]
    def add(s, kind, oid, tl, lat, lon):
        t={tg.k:tg.v for tg in tl}
        nm={k:v for k,v in t.items() if k=='name' or k.startswith('name:') or k in ('alt_name','old_name','official_name','int_name')}
        cat=None
        if t.get('highway')=='bus_stop' or (t.get('public_transport') in ('platform','stop_position') and t.get('bus')=='yes'): cat='bus_stop'
        elif t.get('amenity')=='bus_station' or (t.get('public_transport')=='station' and t.get('bus')=='yes'): cat='bus_station'
        elif not nm: return
        elif 'place' in t: cat='place:'+t['place']
        elif t.get('railway') in ('station','halt'): cat='railway_station'
        elif t.get('junction') or t.get('highway') in ('traffic_signals','motorway_junction'): cat='junction'
        elif t.get('man_made')=='bridge' or (t.get('bridge') and kind=='node'): cat='bridge'
        elif t.get('amenity') in ('school','college','university','hospital','clinic','place_of_worship','post_office','police','townhall','marketplace','bank','fuel','library','community_centre','courthouse'): cat='poi:'+t['amenity']
        elif t.get('landuse')=='military' or t.get('military'): cat='poi:military'
        elif any(k in t for k in ('shop','office','tourism','historic','leisure')) or t.get('natural') in ('peak','water'): cat='poi:other'
        else: return
        s.out.append({'k':kind[0],'id':oid,'cat':cat,'lat':round(lat,6),'lon':round(lon,6),'names':nm,'tags':{k:t[k] for k in KEEP if k in t}})
    def node(s, n):
        if len(n.tags) and n.location.valid(): s.add('node', n.id, n.tags, n.location.lat, n.location.lon)
    def area(s, a):
        if not len(a.tags): return
        try:
            pts=[(nd.lat,nd.lon) for r in a.outer_rings() for nd in r]
            if pts:
                s.add('area', a.orig_id(), a.tags, sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts))
        except Exception: pass
h=H(); h.apply_file(os.path.join(ROOT,'osm/sri-lanka-latest.osm.pbf'), locations=True, idx='flex_mem')
json.dump(h.out, open(os.path.join(ROOT,'work/osm_features.json'),'w'), ensure_ascii=False)
c=collections.Counter(x['cat'] for x in h.out); print(len(h.out)); print(c.most_common(30))
print('bus stops', c['bus_stop'], 'named', sum(1 for x in h.out if x['cat']=='bus_stop' and x['names']), 'with name:si', sum(1 for x in h.out if 'name:si' in x['names']))
