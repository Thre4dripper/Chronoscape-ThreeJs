"""
Run the bake inside a live Blender session without blocking it: a timer bakes one
model per tick and appends to tools/blender/baked/bake_log.jsonl.
    exec(open(".../bake_queue.py").read()); start(keys, density_by_key)
"""
import json, os, time, traceback
import bpy

def _repo_root():
    """This checkout's root, so the scripts run from any clone: found from $CHRONOSCAPE_ROOT, this file's own location,
    or the working directory, in that order (a live Blender over MCP has no __file__: set CHRONOSCAPE_ROOT there)."""
    for start in (os.environ.get("CHRONOSCAPE_ROOT"), globals().get("__file__"), os.getcwd()):
        d = os.path.abspath(start) if start else None
        while d:
            if os.path.isfile(os.path.join(d, "tools", "blender", "chronokit.py")):
                return d
            d = None if os.path.dirname(d) == d else os.path.dirname(d)
    raise RuntimeError("Chronoscape: cannot find the repository root. Run from inside the checkout, or set CHRONOSCAPE_ROOT=/path/to/repo")


ROOT = _repo_root()
LOG = os.path.join(ROOT, "tools", "blender", "baked", "bake_log.jsonl")
_ns = {"__name__": "bake_assets", "__file__": os.path.join(ROOT, "tools", "blender", "bake_assets.py")}
exec(open(os.path.join(ROOT, "tools", "blender", "bake_assets.py")).read(), _ns)
STATE = {"queue": [], "density": {}, "after": None}


def _log(rec):
    with open(LOG, "a") as fh:
        fh.write(json.dumps(rec) + "\n")


def _tick():
    if not STATE["queue"]:
        if STATE["after"]:
            try:
                STATE["after"]()
            except Exception as e:
                _log({"after_error": str(e)})
        _log({"done": time.strftime("%H:%M:%S")})
        return None
    k = STATE["queue"].pop(0)
    try:
        r = _ns["bake_vc"](k)
    except Exception as e:
        r = {"key": k, "error": str(e), "trace": traceback.format_exc()[-600:]}
    r["left"] = len(STATE["queue"])
    _log(r)
    return 0.2


def start(keys, density=None, after=None):
    STATE["queue"] = list(keys)
    STATE["density"] = density or {}
    STATE["after"] = after
    _log({"start": time.strftime("%H:%M:%S"), "count": len(keys)})
    if bpy.app.timers.is_registered(_tick):
        bpy.app.timers.unregister(_tick)
    bpy.app.timers.register(_tick, first_interval=0.5)
