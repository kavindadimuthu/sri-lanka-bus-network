#!/usr/bin/env python3
"""Interactive network map (Leaflet + OpenStreetMap tiles) -> dataset/network_map.html

Mobile-first: full-screen map with a draggable bottom sheet (side panel on wide screens).
Views: route list / stop list / QA review, route detail with a stop-by-stop stepper,
stop detail, and "routes here" when tapping the map. State lives in the URL hash so the
phone's back button works and views can be bookmarked (#route/001, #stop/LK01870).
"""
import json, os, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, WORK
from shapely.geometry import LineString

D = json.load(open(os.path.join(WORK, "dataset_build.json")))
stops = [s for s in D["stops"] if s["lat"] is not None]
routes = {r["route_id"]: r for r in D["routes"]}
rs = D["route_stops"]
CLS = {"high": 2, "medium": 1, "low": 0}

def r1(v, n=1):
    return None if v is None else round(v, n)

# stop rows: see I={} in the JS for the column order
S = []
for s in stops:
    S.append([s["stop_id"], round(s["lat"], 5), round(s["lon"], 5), s["name_si"], s["name_en"],
              CLS.get(s["loc_confidence_class"], 0), s["loc_method"], s["n_routes"],
              (s.get("district") or "").replace(" District", ""), s["stop_type"],
              r1(s["loc_confidence"], 2), s.get("name_ta") or "", s.get("ds_division") or "",
              s.get("gn_division") or "", r1(s.get("loc_offset_road_m"), 0), s.get("loc_checks") or "",
              s.get("loc_source_name") or "", r1(s.get("elevation_m"), 0), s["route_ids"],
              1 if s.get("is_terminal") else 0, (s.get("province") or "").replace(" Province", "")])
cls_of = {s[0]: s[5] for s in S}

seq = defaultdict(list)
for x in rs:
    seq[x["route_id"]].append([x["stage"], x["stop_id"], x["fare_lkr"], r1(x["cum_km"]), r1(x["leg_km"], 2), x["flags"]])

R = {}
for c, r in routes.items():
    pts = D["shapes"].get(c)
    g = []
    if pts:
        ls = LineString([(p[1], p[0]) for p in pts]).simplify(0.00012)
        g = [[round(y, 5), round(x, 5)] for x, y in ls.coords]
    rows = seq.get(c, [])
    cnt = Counter(cls_of.get(row[1], 0) for row in rows)
    n = max(len(rows), 1)
    nflag = sum(1 for row in rows if "leg_distance_outlier" in row[5])
    kps = r["km_per_stage"]
    issues = []
    if kps and not (1.5 <= kps <= 2.6):
        issues.append(f"{kps:.2f} km per stage (expected ~2.0)")
    if cnt[0] / n > 0.5:
        issues.append(f"{round(100 * cnt[0] / n)}% of stops estimated")
    if nflag:
        issues.append(f"{nflag} stop distance outlier{'s' if nflag > 1 else ''}")
    if r["source_stage_gaps"]:
        issues.append("source PDF skips a stage")
    score = cnt[0] / n * 2 + (abs((kps or 2.0) - 2.0)) * 2 + nflag * 0.3 + r["source_stage_gaps"] * 0.2
    R[c] = {"g": g, "o": r["origin_en"], "d": r["destination_en"], "os": r["origin_si"], "ds": r["destination_si"],
            "v": r.get("via_en") or "", "vs": r.get("via_si") or "", "t": r["route_type"],
            "km": r1(r["length_km"]), "f": r["full_fare_lkr"], "n": r["n_stops_listed"], "ms": r["max_stage"],
            "kps": kps, "q": [round(cnt[2] / n, 3), round(cnt[1] / n, 3), round(cnt[0] / n, 3)],
            "pr": r["provinces"].replace(" Province", "").replace(";", ", "),
            "dt": r["districts"].replace(" District", "").replace(";", ", "),
            "p": r["source_pages"], "iss": issues, "sc": round(score, 3)}

# dataset-level QA summary
by_dist = defaultdict(lambda: [0, 0, 0])
for s in S:
    by_dist[s[8] or "?"][s[5]] += 1
QA = {
    "rows": len(rs),
    "rowcls": [sum(1 for x in rs if cls_of.get(x["stop_id"]) == k) for k in (2, 1, 0)],
    "stopcls": [sum(1 for s in S if s[5] == k) for k in (2, 1, 0)],
    "methods": Counter(s[6] for s in S).most_common(),
    "dist": sorted(([d] + v for d, v in by_dist.items()), key=lambda x: -(x[3] / max(sum(x[1:]), 1))),
    "flags": [[x["route_id"], x["stage"], x["stop_id"], x["leg_km"]] for x in rs if "leg_distance_outlier" in x["flags"]],
    "kps_out": sorted([c for c in R if R[c]["kps"] and not (1.5 <= R[c]["kps"] <= 2.6)]),
}

HTML = r"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#111827">
<title>Sri Lanka inter-provincial bus network · NTC routes & stops</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Sinhala:wght@400;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--soft:#f3f4f6;--hi:#0f766e;--md:#d97706;--lo:#6366f1;--bad:#dc2626;--top:52px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overflow:hidden;font-family:Inter,"Noto Sans Sinhala",system-ui,sans-serif;color:var(--ink);font-size:15px}
#map{position:fixed;inset:0;background:#e5e7eb}
button{font:inherit;color:inherit}
.si{font-family:"Noto Sans Sinhala",Inter,sans-serif}
.mut{color:var(--muted);font-size:13px}
.num{font-variant-numeric:tabular-nums}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;vertical-align:-1px}

/* bottom sheet (mobile) */
#sheet{position:fixed;left:0;right:0;bottom:0;height:calc(100dvh - var(--top));background:#fff;border-radius:16px 16px 0 0;
 box-shadow:0 -4px 24px rgba(0,0,0,.18);display:flex;flex-direction:column;z-index:1000;transition:transform .25s ease;will-change:transform}
#sheet.drag{transition:none}
#grab{touch-action:none;flex:none;cursor:grab}
.handle{width:40px;height:5px;border-radius:3px;background:#d1d5db;margin:8px auto 4px}
#head{padding:0 14px 8px}
#body{flex:1;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-bottom:calc(16px + env(safe-area-inset-bottom))}

/* wide screens: side panel */
@media(min-width:900px){
 #sheet{top:0;bottom:0;left:0;right:auto;width:410px;height:100%;border-radius:0;transform:none!important;box-shadow:2px 0 12px rgba(0,0,0,.12)}
 .handle{display:none}#grab{cursor:default;padding-top:10px}
 #map{left:410px}
}

/* common pieces */
.search{display:flex;align-items:center;gap:8px;background:var(--soft);border-radius:12px;padding:0 12px;height:44px}
.search input{flex:1;border:0;background:none;font:inherit;font-size:16px;outline:none;min-width:0}
.search .x{border:0;background:none;font-size:20px;color:var(--muted);padding:4px;display:none}
.tabs{display:flex;gap:6px;margin-top:8px}
.tabs button{flex:1;height:38px;border:1px solid var(--line);background:#fff;border-radius:10px;font-size:14px;font-weight:500}
.tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.chips{display:flex;gap:6px;flex-wrap:wrap;padding:10px 14px 4px}
.chip{height:34px;padding:0 12px;border-radius:17px;border:1px solid var(--line);background:#fff;font-size:13.5px;display:inline-flex;align-items:center;gap:6px}
.chip.off{opacity:.4;text-decoration:line-through}
select.chip{appearance:none;-webkit-appearance:none;padding-right:26px;background:#fff url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6'><path d='M0 0l5 6 5-6z' fill='%236b7280'/></svg>") no-repeat right 10px center}
ul.list{list-style:none;margin:0;padding:0}
ul.list li{padding:11px 14px;border-bottom:1px solid var(--soft);display:flex;gap:10px;align-items:center;min-height:56px;cursor:pointer}
ul.list li:active{background:#f0fdfa}
ul.list li .main{flex:1;min-width:0}
ul.list li .main>div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
ul.list li .side{text-align:right;flex:none;font-variant-numeric:tabular-nums}
.code{font-weight:600}
.qbar{display:flex;height:5px;border-radius:3px;overflow:hidden;background:var(--soft);margin-top:5px;width:100%}
.qbar i{display:block;height:100%}
.more{display:block;width:calc(100% - 28px);margin:12px 14px;height:42px;border:1px solid var(--line);border-radius:10px;background:#fff}
.badge{display:inline-block;font-size:11.5px;padding:2px 7px;border-radius:8px;background:var(--soft);color:var(--muted);margin:2px 4px 0 0;white-space:nowrap}
.badge.warn{background:#fef2f2;color:var(--bad)}
.badge.ok{background:#ecfdf5;color:var(--hi)}
.sec{padding:14px 14px 6px;font-size:12.5px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.card{margin:0 14px 10px;border:1px solid var(--line);border-radius:12px;padding:12px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.grid b{display:block;font-size:17px}
.grid span{font-size:12px;color:var(--muted)}
table.kv{width:100%;border-collapse:collapse;font-size:14px}
table.kv td{padding:7px 0;border-bottom:1px solid var(--soft);vertical-align:top}
table.kv td:first-child{color:var(--muted);width:38%;padding-right:8px}
table.dt{width:100%;border-collapse:collapse;font-size:13.5px}
table.dt td,table.dt th{padding:6px 4px;border-bottom:1px solid var(--soft);text-align:right}
table.dt td:first-child,table.dt th:first-child{text-align:left}
table.dt th{color:var(--muted);font-weight:500;font-size:12px}
.row{display:flex;align-items:center;gap:8px}
.iconbtn{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:#fff;font-size:20px;display:flex;align-items:center;justify-content:center}
.iconbtn:disabled{opacity:.3}
.ttl{flex:1;min-width:0}
.ttl .a{font-weight:600;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ttl .b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.step{display:flex;align-items:center;gap:8px;margin-top:8px;background:var(--soft);border-radius:12px;padding:6px}
.step .iconbtn{border:0;background:#fff}
.step .mid{flex:1;min-width:0;text-align:center;cursor:pointer}
.step .mid div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stg{display:inline-block;min-width:28px;text-align:center;font-size:12px;font-weight:600;color:#fff;border-radius:7px;padding:2px 5px}
li.sel{background:#f0fdfa;box-shadow:inset 3px 0 0 var(--hi)}
.links{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.links a{flex:1;min-width:30%;text-align:center;height:40px;line-height:40px;border:1px solid var(--line);border-radius:10px;color:var(--ink);text-decoration:none;font-size:14px}
.note{font-size:12px;color:var(--muted);padding:10px 14px 0;line-height:1.45}
.legend{display:flex;gap:12px;font-size:12.5px;color:var(--muted);margin-top:8px;flex-wrap:wrap}
/* map buttons */
.mapbtns{position:fixed;right:10px;top:calc(10px + env(safe-area-inset-top));z-index:900;display:flex;flex-direction:column;gap:8px}
.mapbtns button{width:44px;height:44px;border-radius:12px;border:0;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.2);font-size:18px}
.mapbtns button.on{background:var(--ink);color:#fff}
.leaflet-control-zoom{display:none}
@media(min-width:900px){.leaflet-control-zoom{display:block}}
.toast{position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top));transform:translateX(-50%);background:var(--ink);color:#fff;padding:8px 14px;border-radius:10px;font-size:13.5px;z-index:2000;opacity:0;transition:opacity .2s;pointer-events:none}
.toast.on{opacity:.92}
</style></head><body>
<div id="map"></div>
<div class="mapbtns">
 <button id="bFit" title="Whole island">⤢</button>
 <button id="bStops" title="Show all stops">●</button>
</div>
<div id="sheet"><div id="grab"><div class="handle"></div><div id="head"></div></div><div id="body"></div></div>
<div class="toast" id="toast"></div>
<script>
const S=__S__, R=__R__, SEQ=__SEQ__, QA=__QA__;
const I={id:0,lat:1,lon:2,si:3,en:4,cls:5,m:6,nr:7,dist:8,type:9,conf:10,ta:11,ds:12,gn:13,off:14,chk:15,src:16,elev:17,routes:18,term:19,prov:20};
const COL=['#6366f1','#d97706','#0f766e'], CLSN=['low','medium','high'];
const METHOD={google_place:'Google Maps place',google_geocode:'Google geocode',osm_bus_stop:'OSM bus stop',osm_bus_station:'OSM bus station',
 osm_feature:'OSM named feature',osm_poi:'OSM point of interest',osm_place:'OSM village / town centre',
 route_interpolated:'Estimated on road (between neighbours)',route_extrapolated:'Estimated on road (beyond last found stop)'};
const CHK={on_route_road:'on route road',off_road_snapped:'snapped to road',route_order_ok:'order ok',stage_distance_ok:'stage distance ok',
 stage_distance_outlier:'stage distance outlier',multi_route_agree:'routes agree',located_via_named_poi:'via nearby named place'};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const byId={};S.forEach(s=>byId[s[0]]=s);
const RC=Object.keys(R).sort();
const wide=()=>matchMedia('(min-width:900px)').matches;
const $=id=>document.getElementById(id);
const head=$('head'), body=$('body'), sheet=$('sheet');
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),1800)}

/* ---------- map ---------- */
const rend=L.canvas({tolerance:12,padding:.5});
const map=L.map('map',{preferCanvas:true,renderer:rend,zoomSnap:.5}).setView([7.75,80.7],7.5);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
const lineR=L.canvas({padding:.5});
const base=L.layerGroup().addTo(map), lines={}, RB={};
for(const c of RC){if(!R[c].g.length)continue;lines[c]=L.polyline(R[c].g,{renderer:lineR,color:'#334155',weight:1.6,opacity:.4,interactive:false}).addTo(base);RB[c]=lines[c].getBounds();}
const allStops=L.layerGroup(), mk={};
S.forEach(s=>{const m=L.circleMarker([s[1],s[2]],{radius:4,weight:1,color:'#fff',fillOpacity:.9,fillColor:COL[s[5]]});
 m.on('click',e=>{L.DomEvent.stop(e);go('#stop/'+s[0])});mk[s[0]]=m;});
let clsOn=[true,true,true], stopsForced=false;
function refreshAllStops(){allStops.clearLayers();S.forEach(s=>{if(clsOn[s[5]])allStops.addLayer(mk[s[0]])});}
refreshAllStops();
function updateStopsVis(){const show=view.t!=='route'&&(stopsForced||map.getZoom()>=10.5);
 if(show&&!map.hasLayer(allStops))allStops.addTo(map);if(!show&&map.hasLayer(allStops))map.removeLayer(allStops);
 $('bStops').classList.toggle('on',stopsForced);}
map.on('zoomend',updateStopsVis);
$('bStops').onclick=()=>{stopsForced=!stopsForced;updateStopsVis();toast(stopsForced?'Showing all stops':'Stops shown when zoomed in')};
$('bFit').onclick=()=>{if(view.t==='route'&&hl)map.fitBounds(hl.getBounds(),pad());else map.fitBounds([[5.9,79.65],[9.85,81.9]],pad())};
const routeLayer=L.layerGroup().addTo(map);let hl=null, selRing=null;

/* tap the map -> routes passing near the tap */
map.on('click',e=>{if(view.t==='route')return;const p=map.latLngToLayerPoint(e.latlng),tol=map.getZoom()<10?9:14,hits=[];
 const bb=L.latLngBounds(map.layerPointToLatLng(p.subtract([tol,tol])),map.layerPointToLatLng(p.add([tol,tol])));
 for(const c of RC){if(!RB[c]||!RB[c].intersects(bb))continue;const g=R[c].g;let best=1e9,prev=map.latLngToLayerPoint(g[0]);
  for(let i=1;i<g.length;i++){const q=map.latLngToLayerPoint(g[i]);const d=L.LineUtil.pointToSegmentDistance(p,prev,q);if(d<best)best=d;prev=q;if(best<tol)break;}
  if(best<tol)hits.push([best,c]);}
 hits.sort((a,b)=>a[0]-b[0]);hits.forEach((h,i)=>hits[i]=h[1]);
 if(!hits.length){toast('No route here — tap closer to a line');return;}
 if(hits.length===1){go('#route/'+hits[0]);return;}
 hereList=hits;go('#here');});
let hereList=[];

/* ---------- bottom sheet ---------- */
const PEEK=148;let snap='half';
function sheetH(){return sheet.getBoundingClientRect().height}
function visH(st=snap){if(wide())return 0;const H=sheetH();return st==='peek'?PEEK:st==='half'?Math.round(innerHeight*.48):H}
function setSnap(st){snap=st;if(wide()){sheet.style.transform='';return}sheet.style.transform=`translateY(${sheetH()-visH(st)}px)`;}
function pad(){return wide()?{paddingTopLeft:[430,30],paddingBottomRight:[30,30]}:{paddingTopLeft:[24,24],paddingBottomRight:[60,visH()+16]}}
function centerOn(ll,z){z=z??map.getZoom();let pt=map.project(ll,z);
 if(wide())pt=pt.subtract([205,0]);else pt=pt.add([0,visH()/2]);map.setView(map.unproject(pt,z),z);}
(function(){const g=$('grab');let y0=null,t0=0,base=0,moved=false;
 g.addEventListener('pointerdown',e=>{if(wide()||e.target.closest('input,select,button,a,.mid'))return;y0=e.clientY;t0=Date.now();moved=false;
  base=sheetH()-visH();});
 g.addEventListener('pointermove',e=>{if(y0==null)return;const dy=e.clientY-y0;
  if(!moved){if(Math.abs(dy)<6)return;moved=true;sheet.classList.add('drag');try{g.setPointerCapture(e.pointerId)}catch(_){}}
  sheet.style.transform=`translateY(${Math.max(0,Math.min(sheetH()-PEEK+30,base+dy))}px)`});
 const end=e=>{if(y0==null)return;sheet.classList.remove('drag');const dy=e.clientY-y0,v=dy/Math.max(1,Date.now()-t0);y0=null;
  if(!moved){setSnap(snap==='peek'?'half':snap==='half'?'full':'half');return}
  const order=['full','half','peek'];let i=order.indexOf(snap);
  if(v>.45||dy>120)i=Math.min(2,i+(dy>innerHeight*.45?2:1));else if(v<-.45||dy<-120)i=Math.max(0,i-(dy<-innerHeight*.45?2:1));
  setSnap(order[i]);};
 g.addEventListener('pointerup',end);g.addEventListener('pointercancel',end);})();
addEventListener('resize',()=>setSnap(snap));

/* ---------- navigation (hash) ---------- */
let view={t:'home'}, tab='R', sortBy='code', q='';
let depth=0,mine=false;
function go(h){if(location.hash===h){route();return}depth++;mine=true;location.hash=h;}
function back(){if(depth>0){depth--;mine=true;history.back()}else{history.replaceState(null,'',location.pathname);route()}}
addEventListener('hashchange',()=>{if(!mine)depth=Math.max(0,depth-1);mine=false;route()});
function route(){const h=decodeURIComponent(location.hash.slice(1));const [t,a,b]=h.split('/');
 if(t==='route'&&R[a])openRoute(a,b!=null?+b:null);else if(t==='stop'&&byId[a])openStop(a);
 else if(t==='here'&&hereList.length)openHere();else if(t==='tab'&&a){tab=a;openHome()}else openHome();}

/* ---------- helpers ---------- */
function qbar(qq){return `<div class="qbar"><i style="width:${qq[0]*100}%;background:${COL[2]}"></i><i style="width:${qq[1]*100}%;background:${COL[1]}"></i><i style="width:${qq[2]*100}%;background:${COL[0]}"></i></div>`}
function routeLi(c,extra=''){const r=R[c];return `<li data-r="${c}"><div class="main"><div><span class="code">${c}</span> ${esc(r.o)} – ${esc(r.d)}</div><div class="si mut">${esc(r.os)} – ${esc(r.ds)}</div>${extra}${qbar(r.q)}</div><div class="side">${r.km!=null?Math.round(r.km)+' km':''}<div class="mut">${r.n} stops</div></div></li>`}
function stopLi(s,side){return `<li data-s="${s[0]}"><span class="dot" style="background:${COL[s[5]]}"></span><div class="main"><div class="si">${esc(s[3])}</div><div class="mut">${esc(s[4])}${s[8]?' · '+esc(s[8]):''}</div></div><div class="side">${side??s[7]+'<div class="mut">routes</div>'}</div></li>`}
function bindList(el){el.querySelectorAll('[data-r]').forEach(li=>li.onclick=()=>go('#route/'+li.dataset.r));
 el.querySelectorAll('[data-s]').forEach(li=>li.onclick=()=>go('#stop/'+li.dataset.s));
 el.querySelectorAll('[data-rs]').forEach(li=>li.onclick=()=>{const [c,i]=li.dataset.rs.split('|');go('#route/'+c+'/'+i)});}
function clearRoute(){routeLayer.clearLayers();hl=null;selRing=null;for(const c in lines)lines[c].setStyle({opacity:.4,weight:1.6,color:'#334155'});}
const fold=t=>t.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'');

/* ---------- home: routes / stops / QA ---------- */
let homeLimit=150;
function openHome(){view={t:'home'};clearRoute();updateStopsVis();
 head.innerHTML=`<div class="search"><span>🔍</span><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${tab==='S'?'Stop name (English / සිංහල) or ID':'Route no., town (English / සිංහල)'}" value="${esc(q)}"><button class="x" id="qx">✕</button></div>
 <div class="tabs"><button data-t="R" class="${tab==='R'?'on':''}">Routes</button><button data-t="S" class="${tab==='S'?'on':''}">Stops</button><button data-t="Q" class="${tab==='Q'?'on':''}">Quality</button></div>`;
 const qi=$('q'),qx=$('qx');qx.style.display=q?'block':'none';
 qi.onfocus=()=>{if(snap!=='full')setSnap('full')};
 qi.oninput=()=>{q=qi.value;qx.style.display=q?'block':'none';homeLimit=150;renderHome();if(tab==='Q'&&q){tab='R';openHome();$('q').focus()}};
 qi.onkeydown=e=>{if(e.key==='Enter'){qi.blur();}};
 qx.onclick=()=>{q='';qi.value='';qx.style.display='none';renderHome()};
 head.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;homeLimit=150;history.replaceState(null,'',tab==='R'?location.pathname:'#tab/'+tab);openHome();if(snap==='peek')setSnap('half')});
 renderHome();}
function renderHome(){const t=fold(q.trim());let h='';
 if(tab==='R'){
  let list=RC.filter(c=>{if(!t)return true;const r=R[c];return fold(c+' '+r.o+' '+r.d+' '+r.v+' '+r.os+' '+r.ds+' '+r.vs).includes(t)});
  if(sortBy==='worst')list.sort((a,b)=>R[b].sc-R[a].sc);else if(sortBy==='best')list.sort((a,b)=>R[a].sc-R[b].sc);
  else if(sortBy==='long')list.sort((a,b)=>(R[b].km||0)-(R[a].km||0));else if(sortBy==='short')list.sort((a,b)=>(R[a].km||0)-(R[b].km||0));
  h+=`<div class="chips"><select class="chip" id="sort"><option value="code">Sort: route number</option><option value="worst">Sort: needs review first</option><option value="best">Sort: best quality first</option><option value="long">Sort: longest</option><option value="short">Sort: shortest</option></select><span class="chip" style="border:0">${list.length} routes</span></div>`;
  h+='<ul class="list">'+list.slice(0,homeLimit).map(c=>routeLi(c,sortBy==='worst'&&R[c].iss.length?`<div>${R[c].iss.map(x=>`<span class="badge warn">${esc(x)}</span>`).join('')}</div>`:'')).join('')+'</ul>';
  if(list.length>homeLimit)h+=`<button class="more" id="more">Show more (${list.length-homeLimit} left)</button>`;
 }else if(tab==='S'){
  let list=S.filter(s=>clsOn[s[5]]&&(!t||fold(s[3]+' '+s[4]+' '+s[0]+' '+s[8]+' '+s[12]).includes(t)));
  h+=`<div class="chips">${[2,1,0].map(k=>`<button class="chip ${clsOn[k]?'':'off'}" data-c="${k}"><span class="dot" style="background:${COL[k]}"></span>${CLSN[k]}</button>`).join('')}<span class="chip" style="border:0">${list.length.toLocaleString()} stops</span></div>`;
  h+='<ul class="list">'+list.slice(0,homeLimit).map(s=>stopLi(s)).join('')+'</ul>';
  if(list.length>homeLimit)h+=`<button class="more" id="more">Show more (${(list.length-homeLimit).toLocaleString()} left)</button>`;
 }else h+=qaHtml();
 body.innerHTML=h;body.scrollTop=0;bindList(body);
 const so=$('sort');if(so){so.value=sortBy;so.onchange=()=>{sortBy=so.value;homeLimit=150;renderHome()}}
 const mo=$('more');if(mo)mo.onclick=()=>{const y=body.scrollTop;homeLimit+=300;renderHome();body.scrollTop=y};
 body.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const k=+b.dataset.c;clsOn[k]=!clsOn[k];refreshAllStops();renderHome()});}

function pct(a,b){return Math.round(100*a/Math.max(b,1))+'%'}
function qaHtml(){const sc=QA.stopcls,ns=S.length,rc=QA.rowcls;
 const issues=RC.filter(c=>R[c].iss.length).sort((a,b)=>R[b].sc-R[a].sc);
 let h=`<div class="sec">Overview</div><div class="card"><div class="grid">
  <div><b>${RC.length}</b><span>routes</span></div><div><b>${ns.toLocaleString()}</b><span>stops</span></div><div><b>${QA.rows.toLocaleString()}</b><span>route-stop rows</span></div></div>
  <div class="legend"><span><span class="dot" style="background:${COL[2]}"></span> high: found on map, checks pass</span><span><span class="dot" style="background:${COL[1]}"></span> medium: village/town centre or looser match</span><span><span class="dot" style="background:${COL[0]}"></span> low: estimated on the road</span></div></div>
 <div class="card"><table class="dt"><tr><th></th><th>high</th><th>medium</th><th>low</th></tr>
  <tr><td>Stops</td>${sc.map(v=>`<td class="num">${v.toLocaleString()}<div class="mut">${pct(v,ns)}</div></td>`).join('')}</tr>
  <tr><td>Route-stop rows</td>${rc.map(v=>`<td class="num">${v.toLocaleString()}<div class="mut">${pct(v,QA.rows)}</div></td>`).join('')}</tr></table>
  <div class="note" style="padding:8px 0 0">Rows count each stop once per route that uses it, so busy stops weigh more.</div></div>
 <div class="sec">How stops were located</div><div class="card"><table class="dt">${QA.methods.map(([m,n])=>`<tr><td>${esc(METHOD[m]||m)}</td><td class="num">${n.toLocaleString()}</td><td class="num mut">${pct(n,ns)}</td></tr>`).join('')}</table></div>
 <div class="sec">Routes to review (${issues.length})</div><ul class="list">${issues.slice(0,80).map(c=>routeLi(c,`<div>${R[c].iss.map(x=>`<span class="badge warn">${esc(x)}</span>`).join('')}</div>`)).join('')}</ul>
 ${issues.length>80?`<div class="note">Showing 80 — use Routes → “Sort: needs review first” for all.</div>`:''}
 <div class="sec">Stop distance outliers (${QA.flags.length})</div><div class="note" style="padding-top:0">Distance from the previous stop doesn't fit the fare stages. Tap to jump to the stop in its route.</div>
 <ul class="list">${QA.flags.map(([c,st,id,leg])=>{const s=byId[id];return s?`<li data-rs="${c}|${st}"><span class="dot" style="background:${COL[s[5]]}"></span><div class="main"><div class="si">${esc(s[3])}</div><div class="mut">${esc(s[4])} · route ${c} · stage ${st}</div></div><div class="side">${leg!=null?leg.toFixed(1)+' km':''}<div class="mut">from prev.</div></div></li>`:''}).join('')}</ul>
 <div class="sec">Stops by district (worst first)</div><div class="card"><table class="dt"><tr><th>District</th><th>stops</th><th>high</th><th>low</th></tr>
  ${QA.dist.map(([d,lo,md,hi])=>{const n=lo+md+hi;return `<tr><td>${esc(d)}</td><td class="num">${n}</td><td class="num">${pct(hi,n)}</td><td class="num" style="color:${lo/n>.5?'var(--bad)':'inherit'}">${pct(lo,n)}</td></tr>`}).join('')}</table></div>
 <div class="note">Tip: on the map, tap any line to open the route(s) there; tap a dot to open the stop. Open a route and use ◀ ▶ to walk through it stop by stop.</div>`;
 return h;}

/* ---------- routes here ---------- */
function openHere(){view={t:'here'};clearRoute();updateStopsVis();
 head.innerHTML=`<div class="row"><button class="iconbtn" id="bk">←</button><div class="ttl"><div class="a">${hereList.length} routes here</div><div class="b mut">Tap one to open it</div></div></div>`;
 $('bk').onclick=back;body.innerHTML='<ul class="list">'+hereList.map(c=>routeLi(c)).join('')+'</ul>';body.scrollTop=0;bindList(body);
 for(const c in lines)lines[c].setStyle(hereList.includes(c)?{opacity:.9,weight:3,color:'#0f766e'}:{opacity:.15});
 if(snap==='peek')setSnap('half');}

/* ---------- route detail ---------- */
let curR=null, curI=null, rMk=[];
function openRoute(c,i){const r=R[c],rows=SEQ[c]||[];const fresh=!(view.t==='route'&&curR===c);view={t:'route'};
 if(fresh){curR=c;clearRoute();updateStopsVis();
  for(const k in lines)lines[k].setStyle({opacity:k===c?0:.12,weight:1.2});
  if(r.g.length){hl=L.polyline(r.g,{renderer:lineR,color:'#0f766e',weight:6,opacity:.8,interactive:false}).addTo(routeLayer);}
  rMk=rows.map((row,j)=>{const s=byId[row[1]];if(!s)return null;
   const m=L.circleMarker([s[1],s[2]],{radius:7,weight:2,color:'#fff',fillOpacity:1,fillColor:COL[s[5]]}).addTo(routeLayer);
   m.on('click',e=>{L.DomEvent.stop(e);go('#route/'+c+'/'+j)});return m;});
  renderRouteBody(c);
  if(i==null){if(snap==='full')setSnap('half');if(hl)map.fitBounds(hl.getBounds(),pad());}}
 curI=(i!=null&&rows[i])?i:null;renderRouteHead(c);selectRow(c,curI,i!=null);}
function renderRouteHead(c){const r=R[c],rows=SEQ[c]||[];let h=`<div class="row"><button class="iconbtn" id="bk">←</button><div class="ttl"><div class="a">${c} · ${esc(r.o)} – ${esc(r.d)}</div><div class="b si mut">${esc(r.os)} – ${esc(r.ds)}</div></div></div>`;
 if(curI!=null){const [st,id,fare,km,leg,fl]=rows[curI];const s=byId[id];
  h+=`<div class="step"><button class="iconbtn" id="pv" ${curI<=0?'disabled':''}>◀</button><div class="mid" id="sd"><div><span class="stg" style="background:${COL[s[5]]}">${st}</span> <span class="si" style="font-weight:600">${esc(s[3])}</span></div><div class="mut">${esc(s[4])} · Rs.${fare.toLocaleString()} · ${km!=null?km.toFixed(1)+' km':''}${fl.includes('leg_distance_outlier')?' · ⚠':''} ›</div></div><button class="iconbtn" id="nx" ${curI>=rows.length-1?'disabled':''}>▶</button></div>`;}
 else h+=`<div class="step"><button class="iconbtn" id="nx">▶</button><div class="mid" id="st0"><div style="font-weight:500">Walk through stops</div><div class="mut">${rows.length} stops · ${r.km!=null?Math.round(r.km)+' km':''} · Rs.${r.f.toLocaleString()}</div></div></div>`;
 head.innerHTML=h;$('bk').onclick=back;
 const nx=$('nx'),pv=$('pv'),sd=$('sd'),s0=$('st0');
 if(nx)nx.onclick=()=>history.replaceState(null,'','#route/'+c+'/'+(curI==null?0:curI+1))||openRoute(c,curI==null?0:curI+1);
 if(pv)pv.onclick=()=>history.replaceState(null,'','#route/'+c+'/'+(curI-1))||openRoute(c,curI-1);
 if(s0)s0.onclick=()=>{history.replaceState(null,'','#route/'+c+'/0');openRoute(c,0)};
 if(sd)sd.onclick=()=>go('#stop/'+rows[curI][1]);}
function renderRouteBody(c){const r=R[c],rows=SEQ[c]||[];
 let h=`<div class="card" style="margin-top:4px"><div class="grid">
   <div><b>${r.km!=null?r.km.toFixed(0):'–'}</b><span>km by road</span></div><div><b>${r.n}</b><span>stops (${r.ms} stages)</span></div><div><b>Rs.${r.f.toLocaleString()}</b><span>full fare</span></div>
   <div><b style="color:${r.kps&&(r.kps<1.5||r.kps>2.6)?'var(--bad)':'inherit'}">${r.kps??'–'}</b><span>km / stage</span></div>
   <div><b>${Math.round(r.q[0]*100)}%</b><span>high-conf. stops</span></div><div><b>${Math.round(r.q[2]*100)}%</b><span>estimated</span></div></div>${qbar(r.q)}
   ${r.iss.length?`<div style="margin-top:8px">${r.iss.map(x=>`<span class="badge warn">${esc(x)}</span>`).join('')}</div>`:`<div style="margin-top:8px"><span class="badge ok">no route-level issues</span></div>`}
   <table class="kv" style="margin-top:6px"><tr><td>Via</td><td>${esc(r.v)||'–'} <span class="si mut">${esc(r.vs)}</span></td></tr><tr><td>Type</td><td>${esc(r.t)}</td></tr>
   <tr><td>Provinces</td><td>${esc(r.pr)}</td></tr><tr><td>Districts</td><td>${esc(r.dt)}</td></tr><tr><td>Source PDF page</td><td>${esc(r.p)}</td></tr></table></div>
  <ul class="list" id="rl">`;
 rows.forEach(([st,id,fare,km,leg,fl],j)=>{const s=byId[id];if(!s)return;
  h+=`<li data-j="${j}"><span class="stg" style="background:${COL[s[5]]}">${st}</span><div class="main"><div class="si">${esc(s[3])}</div><div class="mut">${esc(s[4])}${fl.includes('leg_distance_outlier')?' <span class="badge warn">distance outlier</span>':''}${fl.includes('source_stage_gap')?' <span class="badge">stage skipped in PDF</span>':''}</div></div><div class="side">Rs.${fare.toLocaleString()}<div class="mut">${km!=null?km.toFixed(1)+' km':''}${leg!=null&&j?' (+'+leg.toFixed(1)+')':''}</div></div></li>`;});
 h+='</ul><div class="note">Colours show how each stop was located. km = distance along the road from the start (+ from the previous stop).</div>';
 body.innerHTML=h;body.scrollTop=0;
 body.querySelectorAll('[data-j]').forEach(li=>li.onclick=()=>{history.replaceState(null,'','#route/'+c+'/'+li.dataset.j);openRoute(c,+li.dataset.j)});}
function selectRow(c,i,move){const rows=SEQ[c]||[];
 if(selRing){routeLayer.removeLayer(selRing);selRing=null}
 body.querySelectorAll('li.sel').forEach(x=>x.classList.remove('sel'));
 if(i==null)return;const s=byId[rows[i][1]];
 selRing=L.circleMarker([s[1],s[2]],{radius:13,weight:3,color:'#111827',fill:false,interactive:false}).addTo(routeLayer);
 const li=body.querySelector(`li[data-j="${i}"]`);if(li){li.classList.add('sel');if(snap!=='peek'){const b=body.getBoundingClientRect(),l=li.getBoundingClientRect();if(l.top<b.top+60||l.bottom>b.top+Math.min(b.height,visH()-140))body.scrollTop+=l.top-b.top-90;}}
 if(move){if(!wide()&&snap==='full')setSnap('peek');centerOn([s[1],s[2]],Math.max(map.getZoom(),14));}}

/* ---------- stop detail ---------- */
let stopMk=null;
function openStop(id){const s=byId[id];view={t:'stop'};clearRoute();updateStopsVis();
 stopMk=L.circleMarker([s[1],s[2]],{radius:13,weight:3,color:'#111827',fill:false,interactive:false}).addTo(routeLayer);
 const rids=s[18]?s[18].split(';'):[];
 head.innerHTML=`<div class="row"><button class="iconbtn" id="bk">←</button><div class="ttl"><div class="a si">${esc(s[3])}</div><div class="b mut">${esc(s[4])}${s[11]?' · '+esc(s[11]):''}</div></div></div>
  <div class="legend" style="margin-top:6px"><span><span class="dot" style="background:${COL[s[5]]}"></span> ${CLSN[s[5]]} confidence (${s[10]??'–'})</span><span>${esc(METHOD[s[6]]||s[6])}</span></div>`;
 $('bk').onclick=back;
 const chk=(s[15]||'').split(';').filter(Boolean).map(k=>`<span class="badge ${/outlier|snapped/.test(k)?'warn':'ok'}">${esc(CHK[k]||k)}</span>`).join('');
 body.innerHTML=`<div class="card" style="margin-top:4px"><table class="kv">
  <tr><td>Stop ID</td><td>${s[0]}${s[19]?' · terminal':''}</td></tr><tr><td>Type</td><td>${esc(s[9])}</td></tr>
  <tr><td>Located by</td><td>${esc(METHOD[s[6]]||s[6])}${s[16]?`<div class="mut">matched “${esc(s[16])}”</div>`:''}</td></tr>
  <tr><td>Checks</td><td>${chk||'<span class="mut">none (estimated)</span>'}</td></tr>
  ${s[14]!=null?`<tr><td>Moved to road</td><td>${s[14]} m</td></tr>`:''}
  <tr><td>Area</td><td>${esc(s[13])}${s[13]?', ':''}${esc(s[12])}<div class="mut">${esc(s[8])} · ${esc(s[20])}</div></td></tr>
  <tr><td>Elevation</td><td>${s[17]!=null?s[17]+' m':'–'}</td></tr><tr><td>Coordinates</td><td class="num">${s[1]}, ${s[2]}</td></tr></table>
  <div class="links"><a target="_blank" href="https://www.google.com/maps/search/?api=1&query=${s[1]},${s[2]}">Google Maps</a>
  <a target="_blank" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s[1]},${s[2]}">Street View</a>
  <a target="_blank" href="https://www.openstreetmap.org/?mlat=${s[1]}&mlon=${s[2]}#map=18/${s[1]}/${s[2]}">OSM</a></div></div>
  <div class="sec">Routes using this stop (${rids.length})</div><ul class="list">${rids.filter(c=>R[c]).map(c=>{const j=(SEQ[c]||[]).findIndex(x=>x[1]===id);const row=SEQ[c][j];
   return `<li data-rs="${c}|${j}"><div class="main"><div><span class="code">${c}</span> ${esc(R[c].o)} – ${esc(R[c].d)}</div><div class="mut">stage ${row?row[0]:'?'} · Rs.${row?row[2].toLocaleString():''}</div></div><div class="side">›</div></li>`}).join('')}</ul>`;
 body.scrollTop=0;bindList(body);
 if(!wide()&&snap==='full')setSnap('half');centerOn([s[1],s[2]],Math.max(map.getZoom(),15));}

/* ---------- start ---------- */
setSnap('half');route();
if(!location.hash)map.fitBounds([[5.9,79.65],[9.85,81.9]],pad());
</script></body></html>"""

out = (HTML.replace("__S__", json.dumps(S, ensure_ascii=False, separators=(",", ":")))
       .replace("__R__", json.dumps(R, ensure_ascii=False, separators=(",", ":")))
       .replace("__SEQ__", json.dumps(seq, ensure_ascii=False, separators=(",", ":")))
       .replace("__QA__", json.dumps(QA, ensure_ascii=False, separators=(",", ":"))))
open(os.path.join(ROOT, "dataset", "network_map.html"), "w").write(out)
print("map", round(len(out) / 1e6, 1), "MB")
