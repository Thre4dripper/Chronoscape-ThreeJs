"""Model builders of every city after Rome (tools/blender/models/cities/<id>.py, BUILDERS keyed "<id>/<model>") and the
regional street-life prop sets (tools/blender/models/props_sets/*.py, keyed "props/<set>/<prop>")."""
import glob, importlib, importlib.util, os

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


def city_builders():
    import worldkit
    importlib.reload(worldkit)
    out = {}
    files = glob.glob(os.path.join(ROOT, "tools", "blender", "models", "cities", "*.py")) + glob.glob(os.path.join(ROOT, "tools", "blender", "models", "props_sets", "*.py"))
    for f in sorted(files):
        if os.path.basename(f).startswith("_"):
            continue
        # a module still being written must not stop every other city from building
        try:
            spec = importlib.util.spec_from_file_location("city_" + os.path.basename(f)[:-3], f)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            out.update(mod.BUILDERS)
        except Exception as e:
            print(f"citymods: skipping {os.path.basename(f)}: {e!r}")
    return out
