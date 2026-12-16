"""Build Blender 5.3 polyhouse_greenhouse.glb containing structure, climate hardware, and 3 crop bays."""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from scene_utils import (
    add_box,
    add_cone,
    add_cylinder,
    add_sphere,
    build_palette,
    export_glb,
    join_objects,
    reset_scene,
)

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "web_twin" / "public" / "models" / "polyhouse_greenhouse.glb"


def build_tomato_plant(idx: int, x: float, y: float, base_z: float, pal: dict) -> bpy.types.Object:
    parts = []
    # Main vertical vine + stake
    parts.append(add_cylinder(f"tom_stake_{idx}", (x + 0.05, y, base_z + 0.9), 0.012, 1.8, pal["bamboo"]))
    parts.append(add_cylinder(f"tom_stem_{idx}", (x, y, base_z + 0.72), 0.018, 1.44, pal["stem_green"]))
    # Foliage tiers
    for h_idx, z_off in enumerate((0.35, 0.65, 0.95, 1.25)):
        ang = (idx * 0.9 + h_idx * 1.4)
        for side in (-1, 1):
            lx = x + side * 0.16 * math.cos(ang)
            ly = y + side * 0.16 * math.sin(ang)
            parts.append(
                add_sphere(
                    f"tom_leaf_{idx}_{h_idx}_{side}",
                    (lx, ly, base_z + z_off),
                    0.15,
                    pal["leaf_green"],
                    scale=(1.3, 0.9, 0.35),
                    segments=8,
                    rings=6,
                )
            )
    # Ripening red + green fruit trusses & yellow flowers (DAT 75 fruit_enlargement)
    for t_idx, (z_off, mat_key) in enumerate(((0.45, "tomato_red"), (0.75, "tomato_red"), (1.02, "tomato_green"))):
        ang = idx * 1.3 + t_idx * 2.1
        fx = x + 0.12 * math.cos(ang)
        fy = y + 0.12 * math.sin(ang)
        parts.append(add_sphere(f"tom_fruit_{idx}_{t_idx}_a", (fx, fy, base_z + z_off), 0.042, pal[mat_key], segments=8, rings=6))
        parts.append(add_sphere(f"tom_fruit_{idx}_{t_idx}_b", (fx + 0.04, fy - 0.03, base_z + z_off - 0.04), 0.038, pal[mat_key], segments=8, rings=6))
    parts.append(add_sphere(f"tom_flower_{idx}", (x - 0.09, y + 0.06, base_z + 1.28), 0.025, pal["flower_yellow"], segments=6, rings=5))
    return join_objects(parts, f"Tomato_Plant_GH_{idx}")


def build_gerbera_plant(idx: int, x: float, y: float, base_z: float, pal: dict) -> bpy.types.Object:
    parts = []
    # Exposed crown 1.5 cm above raised bed (per GER-GH-01 SOP)
    parts.append(add_cylinder(f"ger_crown_{idx}", (x, y, base_z + 0.015), 0.035, 0.03, pal["stem_green"], vertices=10))
    # Rosette leaves
    for l_idx in range(6):
        ang = l_idx * (math.pi / 3.0) + (idx % 3) * 0.25
        lx = x + 0.15 * math.cos(ang)
        ly = y + 0.15 * math.sin(ang)
        parts.append(
            add_sphere(
                f"ger_leaf_{idx}_{l_idx}",
                (lx, ly, base_z + 0.06),
                0.11,
                pal["leaf_dark"],
                scale=(1.4, 0.65, 0.22),
                segments=8,
                rings=5,
            )
        )
    # Flower stalks & multi-colour blooms (DAT 75 bud_development / early blooms)
    bloom_colors = ["gerbera_pink", "gerbera_red", "gerbera_orange", "gerbera_yellow"]
    c_mat = pal[bloom_colors[idx % len(bloom_colors)]]
    for b_idx, (dx, dy, h) in enumerate(((0.03, 0.02, 0.42), (-0.04, -0.02, 0.36))):
        parts.append(add_cylinder(f"ger_stalk_{idx}_{b_idx}", (x + dx, y + dy, base_z + h / 2), 0.008, h, pal["stem_green"], vertices=8))
        # Flower head + dark disc center
        parts.append(add_cylinder(f"ger_petals_{idx}_{b_idx}", (x + dx, y + dy, base_z + h + 0.01), 0.065, 0.018, c_mat, vertices=14))
        parts.append(add_sphere(f"ger_disc_{idx}_{b_idx}", (x + dx, y + dy, base_z + h + 0.02), 0.025, pal["flower_center"], scale=(1.0, 1.0, 0.5), segments=8, rings=5))
    # Developing bud
    parts.append(add_cylinder(f"ger_bud_stalk_{idx}", (x - 0.02, y + 0.04, base_z + 0.14), 0.006, 0.28, pal["stem_green"], vertices=8))
    parts.append(add_sphere(f"ger_bud_{idx}", (x - 0.02, y + 0.04, base_z + 0.29), 0.022, c_mat, segments=8, rings=5))
    return join_objects(parts, f"Gerbera_Plant_GH_{idx}")


def build_capsicum_plant(idx: int, x: float, y: float, base_z: float, pal: dict) -> bpy.types.Object:
    parts = []
    # Two-stem trained canopy per Capsicum SOP
    parts.append(add_cylinder(f"cap_stem_{idx}", (x, y, base_z + 0.52), 0.018, 1.04, pal["stem_green"], vertices=10))
    for h_idx, z_off in enumerate((0.32, 0.58, 0.84)):
        ang = idx * 0.7 + h_idx * 1.5
        for side in (-1, 1):
            parts.append(
                add_sphere(
                    f"cap_leaf_{idx}_{h_idx}_{side}",
                    (x + side * 0.14 * math.cos(ang), y + side * 0.14 * math.sin(ang), base_z + z_off),
                    0.14,
                    pal["leaf_green"],
                    scale=(1.2, 0.85, 0.4),
                    segments=8,
                    rings=5,
                )
            )
    # Blocky bell peppers (green, red, yellow)
    pepper_mats = ["pepper_green", "pepper_red", "pepper_yellow"]
    p_mat = pal[pepper_mats[idx % len(pepper_mats)]]
    for f_idx, (dx, dy, dz) in enumerate(((0.10, 0.05, 0.45), (-0.09, -0.06, 0.65), (0.05, -0.09, 0.78))):
        parts.append(
            add_box(
                f"cap_fruit_{idx}_{f_idx}",
                (x + dx, y + dy, base_z + dz),
                (0.075, 0.075, 0.09),
                p_mat if f_idx < 2 else pal["pepper_green"],
            )
        )
    return join_objects(parts, f"Capsicum_Plant_GH_{idx}")


def build_sensor_pole(name: str, x: float, y: float, pal: dict) -> bpy.types.Object:
    parts = [
        add_cylinder(f"{name}_mast", (x, y, 1.05), 0.022, 2.1, pal["steel"]),
        # Aspirated T/RH radiation shield
        add_cylinder(f"{name}_shield", (x + 0.12, y, 1.45), 0.075, 0.18, pal["sensor_white"]),
        # PAR quantum disc on top
        add_cylinder(f"{name}_par", (x, y, 2.12), 0.05, 0.03, pal["dark_metal"]),
        # Leaf wetness sensor leaf plate
        add_box(f"{name}_wet", (x - 0.12, y, 1.15), (0.10, 0.06, 0.015), pal["sensor_white"], rotation=(0.3, 0.0, 0.0)),
        # Soil 15 cm & 30 cm VWC probe heads
        add_cylinder(f"{name}_vwc15", (x + 0.14, y + 0.08, 0.34), 0.02, 0.16, pal["water_pipe"]),
        add_cylinder(f"{name}_vwc30", (x + 0.24, y + 0.08, 0.30), 0.02, 0.24, pal["pipe_b"]),
    ]
    return join_objects(parts, name)


def build_fan_unit(idx: int, x: float, y: float, z: float, rot_y: float, pal: dict, prefix: str) -> None:
    # Stationary housing
    housing = [
        add_box(f"{prefix}_box_{idx}", (x, y, z), (0.28, 1.25, 1.25), pal["dark_metal"]),
        add_cylinder(f"{prefix}_shroud_{idx}", (x, y, z), 0.56, 0.32, pal["steel"], rotation=(0.0, math.pi / 2, 0.0)),
    ]
    join_objects(housing, f"{prefix}_Housing_{idx}")
    # Separate rotor object for Three.js continuous rotation animation
    blades = [add_cylinder(f"{prefix}_hub_{idx}", (0.0, 0.0, 0.0), 0.10, 0.12, pal["dark_metal"], rotation=(0.0, math.pi / 2, 0.0))]
    for b in range(6):
        ang = b * (math.pi / 3.0)
        by = 0.28 * math.cos(ang)
        bz = 0.28 * math.sin(ang)
        blades.append(
            add_box(
                f"{prefix}_blade_{idx}_{b}",
                (0.0, by, bz),
                (0.02, 0.44, 0.11),
                pal["steel"],
                rotation=(ang, 0.25, 0.0),
            )
        )
    rotor = join_objects(blades, f"{prefix}_Rotor_{idx}")
    rotor.location = (x + 0.05, y, z)
    rotor.rotation_euler = (0.0, rot_y, 0.0)


def build_polyhouse() -> None:
    reset_scene()
    pal = build_palette()

    # 1. Floor slab & perimeter curb (24 m x 15 m)
    floor_parts = [
        add_box("poly_slab", (0.0, 0.0, -0.05), (24.4, 15.4, 0.10), pal["concrete"]),
        add_box("walkway_center_1", (0.0, 1.9, 0.01), (22.6, 0.85, 0.02), pal["concrete"]),
        add_box("walkway_center_2", (0.0, -1.9, 0.01), (22.6, 0.85, 0.02), pal["concrete"]),
    ]
    join_objects(floor_parts, "Polyhouse_Floor")

    # 2. Galvanized steel structure frames (x from -12 to +12, y from -7.5 to +7.5)
    frame_parts = []
    for x in range(-12, 13, 4):
        for y in (-7.4, 0.0, 7.4):
            frame_parts.append(add_cylinder(f"col_{x}_{y}", (x, y, 1.7), 0.06, 3.4, pal["steel"]))
        # Pitched / sawtooth roof truss beams
        frame_parts.append(add_box(f"truss_n_{x}", (x, 3.7, 3.95), (0.08, 7.6, 0.09), pal["steel"], rotation=(0.18, 0.0, 0.0)))
        frame_parts.append(add_box(f"truss_s_{x}", (x, -3.7, 3.95), (0.08, 7.6, 0.09), pal["steel"], rotation=(-0.18, 0.0, 0.0)))
        frame_parts.append(add_box(f"tie_beam_{x}", (x, 0.0, 3.35), (0.07, 14.8, 0.07), pal["steel"]))
    for y in (-7.4, -3.7, 0.0, 3.7, 7.4):
        frame_parts.append(add_box(f"purlin_{y}", (0.0, y, 3.4 if abs(y) > 1 else 4.65), (24.2, 0.07, 0.07), pal["steel"]))
    join_objects(frame_parts, "Polyhouse_Steel_Frame")

    # 3. Translucent UV polyfilm roof & gable cladding
    cover_parts = [
        add_box("roof_north", (0.0, 3.7, 4.02), (24.2, 7.7, 0.025), pal["uv_polyfilm"], rotation=(0.18, 0.0, 0.0)),
        add_box("roof_south", (0.0, -3.7, 4.02), (24.2, 7.7, 0.025), pal["uv_polyfilm"], rotation=(-0.18, 0.0, 0.0)),
        add_box("gable_west", (-12.0, 0.0, 2.1), (0.03, 14.8, 3.8), pal["uv_polyfilm"]),
        add_box("gable_east", (12.0, 0.0, 2.1), (0.03, 14.8, 3.8), pal["uv_polyfilm"]),
    ]
    join_objects(cover_parts, "Polyhouse_UV_Cover")

    # Insect-mesh side curtains (separately named for thermal/vent animation)
    add_box("Side_Curtain_North", (0.0, 7.42, 1.65), (24.0, 0.03, 3.2), pal["insect_mesh"])
    add_box("Side_Curtain_South", (0.0, -7.42, 1.65), (24.0, 0.03, 3.2), pal["insect_mesh"])

    # Insect-proof double-door airlock entry at South-East corner
    airlock = [
        add_box("airlock_frame", (10.5, -8.5, 1.3), (2.4, 2.2, 2.6), pal["insect_mesh"]),
        add_box("airlock_post1", (9.35, -9.55, 1.3), (0.08, 0.08, 2.6), pal["steel"]),
        add_box("airlock_post2", (11.65, -9.55, 1.3), (0.08, 0.08, 2.6), pal["steel"]),
    ]
    join_objects(airlock, "Insect_Mesh_Airlock")

    # 4. Retractable Interior Shade Screen (movable along X in Three.js)
    add_box("Shade_Screen_Mesh", (0.0, 0.0, 3.25), (23.2, 14.4, 0.02), pal["shade_net"])

    # 5. Evaporative Cooling Pad Wall on West Gable (x = -11.8) + 2 Exhaust Fans on East Gable (x = +11.9)
    cooling = [
        add_box("pad_core", (-11.82, 0.0, 1.55), (0.18, 11.5, 2.1), pal["cooling_pad"]),
        add_box("pad_sump", (-11.82, 0.0, 0.30), (0.30, 11.7, 0.35), pal["steel"]),
        add_cylinder("pad_header", (-11.82, 0.0, 2.68), 0.04, 11.6, pal["water_pipe"], rotation=(math.pi / 2, 0.0, 0.0)),
    ]
    join_objects(cooling, "Cooling_Pad_Wall")

    build_fan_unit(1, 11.88, -3.5, 1.75, 0.0, pal, "Exhaust_Fan")
    build_fan_unit(2, 11.88, 3.5, 1.75, 0.0, pal, "Exhaust_Fan")

    # 4 Overhead HAF Circulation Fans
    for i, (fx, fy) in enumerate(((-6.0, 3.8), (6.0, 3.8), (-6.0, -3.8), (6.0, -3.8)), 1):
        add_cylinder(f"Circ_Fan_Housing_{i}", (fx, fy, 2.95), 0.28, 0.22, pal["dark_metal"], rotation=(0.0, math.pi / 2, 0.0))
        add_box(f"Circ_Fan_Rotor_{i}", (fx + 0.02, fy, 2.95), (0.02, 0.48, 0.08), pal["steel"])

    # 6. Three Crop Bays inside Polyhouse
    # Raised Beds (Tomato at Y = +4.8 / +3.1, Gerbera at Y = +0.75 / -0.75, Capsicum at Y = -3.1 / -4.8)
    bed_specs = [
        ("Bed_Tomato_GH", [4.9, 3.2], 0.22, "soil_bed", "Drip_Line_Tomato_GH", "pipe_a"),
        ("Bed_Gerbera_GH", [0.85, -0.85], 0.30, "soil_bed", "Drip_Line_Gerbera_GH", "water_pipe"),
        ("Bed_Capsicum_GH", [-3.2, -4.9], 0.24, "soil_bed", "Drip_Line_Capsicum_GH", "pipe_b"),
    ]
    for bed_name, ys, h, bed_mat, drip_name, pipe_mat in bed_specs:
        b_parts = []
        d_parts = []
        for idx, yy in enumerate(ys):
            b_parts.append(add_box(f"{bed_name}_{idx}", (0.0, yy, h / 2.0), (19.0, 1.05, h), pal[bed_mat]))
            d_parts.append(
                add_cylinder(f"{drip_name}_{idx}", (0.0, yy, h + 0.015), 0.018, 19.0, pal[pipe_mat], rotation=(0.0, math.pi / 2, 0.0))
            )
        join_objects(b_parts, bed_name)
        join_objects(d_parts, drip_name)

    # Populate Crops at DAT 75
    t_idx = 0
    for yy in (4.9, 3.2):
        for xx in range(-8, 9, 2):
            t_idx += 1
            build_tomato_plant(t_idx, float(xx), yy, 0.22, pal)

    g_idx = 0
    for yy in (0.85, -0.85):
        for xx in [x * 1.4 for x in range(-6, 7)]:
            g_idx += 1
            build_gerbera_plant(g_idx, xx, yy, 0.30, pal)

    c_idx = 0
    for yy in (-3.2, -4.9):
        for xx in range(-8, 9, 2):
            c_idx += 1
            build_capsicum_plant(c_idx, float(xx), yy, 0.24, pal)

    # Sticky Traps (Yellow & Blue IPM monitoring cards above Gerbera & Tomato canopies)
    traps_y = [add_box(f"trap_y_{i}", (x, 2.0, 1.35), (0.01, 0.18, 0.26), pal["trap_yellow"]) for i, x in enumerate((-6.0, 0.0, 6.0))]
    join_objects(traps_y, "Sticky_Trap_Yellow")
    traps_b = [add_box(f"trap_b_{i}", (x, 0.0, 0.95), (0.01, 0.18, 0.26), pal["trap_blue"]) for i, x in enumerate((-5.0, 2.0, 7.0))]
    join_objects(traps_b, "Sticky_Trap_Blue")

    # 7. Canopy Microclimate & Root-Zone Sensor Poles
    build_sensor_pole("Sensor_Node_Tomato_GH", 0.5, 4.05, pal)
    build_sensor_pole("Sensor_Node_Gerbera_GH", 0.5, 0.0, pal)
    build_sensor_pole("Sensor_Node_Capsicum_GH", 0.5, -4.05, pal)

    export_glb(OUT_FILE)
    print(f"Exported {OUT_FILE} ({OUT_FILE.stat().st_size} bytes)")


if __name__ == "__main__":
    build_polyhouse()
