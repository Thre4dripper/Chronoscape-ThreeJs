"""
Build every landmark miniature and export it to assets/models/<city>/<name>.glb.

Headless:   blender -b -P tools/blender/build_all.py -- [filter]
In-session: exec(open("tools/blender/build_all.py").read()) with BUILD_FILTER set,
            or call build(key) / build_all() after importing.
"""
import importlib
import os
import sys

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
TOOLS = os.path.join(ROOT, "tools", "blender")
for p in (TOOLS, os.path.join(TOOLS, "models")):
    if p not in sys.path:
        sys.path.insert(0, p)

import chronokit
importlib.reload(chronokit)
import rome, delhi, rome_more, rome_fora, props
for _m in (rome, rome_more, rome_fora, delhi, props):
    importlib.reload(_m)

BUILDERS = {**rome.BUILDERS, **rome_more.BUILDERS, **rome_fora.BUILDERS, **delhi.BUILDERS, **props.BUILDERS}


def build(key, export=True):
    chronokit.reset_scene()
    m = BUILDERS[key]()
    m.finish()
    info = {"key": key, "stages": [o.name for o in m.objects]}
    if export:
        path = os.path.join(ROOT, "assets", "models", key + ".glb")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        info.update(m.export(path))
        info["bytes"] = os.path.getsize(path)
    return info


def build_all(filter_text=None, export=True):
    out = []
    for key in BUILDERS:
        if filter_text and filter_text not in key:
            continue
        out.append(build(key, export))
    return out


if __name__ == "__main__" and "-b" in sys.argv:
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for info in build_all(argv[0] if argv else None):
        print(info)
