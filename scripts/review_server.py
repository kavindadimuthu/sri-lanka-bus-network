#!/usr/bin/env python3
"""Local review server: serves dataset/ (the map) and saves review verdicts to review/reviews.csv.

  python scripts/review_server.py [--port 8123] [--bind 0.0.0.0]

Open http://<this computer's address>:8123/network_map.html on a phone in the same Wi-Fi. The map switches on review
mode when it finds this server. Anyone on the same network can open it and add reviews (there is no login), so run it
only on a network you trust and stop it when done.

API
  GET  /api/status                 dataset version, review counts
  GET  /api/reviews                every review record (for showing statuses)
  POST /api/review                 add one verdict (JSON object with review_lib.REVIEW_FIELDS)
  GET  /api/prov?rs=ROUTE|STAGE    decision-log row for a route stop
  GET  /api/prov?stop=LKnnnnn      decision-log row for a stop
"""
import argparse, csv, json, os, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT
import review_lib as RL
from stop_ids import release_label

DATASET = os.path.join(ROOT, "dataset")
PROV = os.path.join(DATASET, "provenance")
MAX_BODY = 20000


class Prov:
    """decision-log rows by key, reloaded when the files change"""
    def __init__(self):
        self.lock, self.mt, self.rs, self.st = threading.Lock(), None, {}, {}

    def _load(self):
        files = [os.path.join(PROV, "route_stop_decisions.csv"), os.path.join(PROV, "stop_decisions.csv")]
        mt = tuple(os.path.getmtime(f) if os.path.exists(f) else 0 for f in files)
        if mt == self.mt:
            return
        rs, st = {}, {}
        if os.path.exists(files[0]):
            with open(files[0], newline="", encoding="utf-8") as f:
                for r in csv.DictReader(f):
                    rs[f'{r["route_id"]}|{r["stage"]}'] = r
        if os.path.exists(files[1]):
            with open(files[1], newline="", encoding="utf-8") as f:
                for r in csv.DictReader(f):
                    st[r["stop_id"]] = r
        self.rs, self.st, self.mt = rs, st, mt

    def get(self, rs=None, stop=None):
        with self.lock:
            self._load()
            return self.rs.get(rs) if rs else self.st.get(stop)


PROV_CACHE = Prov()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DATASET, **kw)

    def log_message(self, fmt, *args):
        if "/api/" in (self.path or "") or (args and str(args[1]) >= "400"):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def end_headers(self):
        if self.path.endswith(".html"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/api/status":
            revs = RL.load_reviews()
            return self._json(200, {"review_server": True, "dataset_version": release_label(), "n_reviews": len(revs),
                                    "reasons": RL.REASONS})
        if u.path == "/api/reviews":
            res = RL.load_resolutions()
            return self._json(200, [{**r, "resolution": res.get(r["review_id"], {}).get("status", "")} for r in RL.load_reviews()])
        if u.path == "/api/prov":
            q = parse_qs(u.query)
            row = PROV_CACHE.get(rs=q.get("rs", [None])[0], stop=q.get("stop", [None])[0])
            return self._json(200 if row else 404, row or {"error": "not found"})
        return super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path != "/api/review":
            return self._json(404, {"error": "not found"})
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host"):
            return self._json(403, {"error": "cross-site request refused"})
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            return self._json(413, {"error": "body missing or too large"})
        try:
            data = json.loads(self.rfile.read(n).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("expected a JSON object")
            data = {k: ("" if data.get(k) is None else str(data.get(k))) for k in RL.REVIEW_FIELDS if k not in ("review_id", "created_utc")}
            data["dataset_version"] = release_label()
            row = RL.append_review(data)
        except (ValueError, json.JSONDecodeError) as e:
            return self._json(400, {"error": str(e)})
        return self._json(200, row)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8123)
    ap.add_argument("--bind", default="0.0.0.0")
    a = ap.parse_args()
    srv = ThreadingHTTPServer((a.bind, a.port), Handler)
    print(f"review server on http://{a.bind}:{a.port}/network_map.html  (reviews -> {RL.REVIEWS})", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
