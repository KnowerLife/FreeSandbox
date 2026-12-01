"""Supply chest for an original top-down survival game (GameSkill example, MIT).

Millimetres, Z up, the front looks -Y. Three joints: the lid hinged on the back top edge
(opens 0-110 degrees), the latch hasp hinged on the lid front (0-90), and a drawer in the
plinth sliding out 0-260 mm toward the front. Built at rest; chest_open() poses it.
"""
import sand3d as s3d


def chest(w=700, d=420, h=380, lid_h=110, wall=18, plinth=120):
    base = s3d.box("plinth", w + 40, d + 40, plinth)
    s3d.material(base, "oak", color="#9c6b43")
    front = base.face("-Y")
    s3d.pocket(base, s3d.rect(w - 200, plinth - 40), d - 40, on=front.move(0, plinth / 2))

    body = s3d.shell(s3d.at(s3d.box("body", w, d, h), z=plinth), wall, open="top")
    s3d.material(body, "oak", color="#c98f55")
    for x in (-w / 2 + 60, w / 2 - 60):
        strap = s3d.at(s3d.box("strap", 40, d + 8, h), x=x, z=plinth)
        s3d.material(strap, "painted_metal", color="#5d646e")
        s3d.join(body, strap)

    lid = s3d.at(s3d.box("lid", w + 10, d + 10, lid_h), z=plinth + h)
    s3d.fillet(lid, 30, edges="top")
    s3d.material(lid, "oak", color="#b77b45")
    hasp = s3d.at(s3d.box("hasp", 60, 90, 12), on=s3d.bbox(lid, "-Y").move(0, -40))
    s3d.material(hasp, "brushed_steel")
    lid_group = s3d.group("lid_group", lid, hasp)

    drawer = s3d.at(s3d.box("drawer", w - 210, 340, plinth - 50), y=-50, z=25)
    s3d.material(drawer, "oak", color="#a8723f")
    knob = s3d.at(s3d.cylinder("knob", 36, 24), on=s3d.bbox(drawer, "-Y"))
    s3d.join(drawer, knob)

    s3d.joint("lid_hinge", lid_group, s3d.bbox(body, "+Y+Z"), axis="-X", range=(0, 110))
    s3d.joint("hasp_hinge", hasp, s3d.bbox(lid, "-Y-Z"), axis="-X", range=(0, 90))
    s3d.joint("drawer_slide", drawer, front, kind="prismatic", axis="-Y", range=(0, 260))
    return s3d.assembly("supply_chest", base, body, lid_group, drawer, front=front)


def chest_open():
    c = chest()
    s3d.pose(c, 100, joint="lid_hinge")
    s3d.pose(c, 180, joint="drawer_slide")
    return c
