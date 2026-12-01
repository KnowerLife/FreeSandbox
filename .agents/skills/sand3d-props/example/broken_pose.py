"""A deliberately wrong program for the self-test: the lid is posed past its 110 degree range."""
import importlib.util, os
_spec = importlib.util.spec_from_file_location("chest", os.path.join(os.path.dirname(os.path.abspath(__file__)), "supply_chest.py"))
_m = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_m)
import sand3d as s3d


def overswung():
    c = _m.chest()
    s3d.pose(c, 150, joint="lid_hinge")
    return c
