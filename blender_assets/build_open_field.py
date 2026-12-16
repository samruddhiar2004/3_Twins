"""Build Blender 5.3 open_field_zone.glb containing Tomato/Capsicum Open-Field beds and AWS Weather Station."""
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
OUT_FILE = ROOT / "web_twin" / "public" / "models" / "open_field_zone.glb"


def build_of_tomato(idx: int, x: float, y: float, base_z: float, pal: dict) -> bpy.types.Object:
    parts = [
        add_cylinder(f"oft_stake_{idx}", (x + 0.05, y, base_z + 0.65), 0.015, 1.3, pal["bamboo"]),
        add_cylinder(f"oft_stem_{idx}", (x, y, base_z + 0.55), 0.018, 1.1, pal["stem_green"]),
    ]
    for h_idx, z_off in enumerate((0.28, 0.56, 0.84)):
        ang = idx * 0.8 + h_idx * 1.4
        for side in (-1, 1):
            parts.append(
                add_sphere(
                    f"oft_leaf_{idx}_{h_idx}_{side}",
                    (x + side * 0.16 * math.cos(ang), y + side * 0.16 * math.sin(ang), base_z + z_off),
                    0.15,
                    pal["leaf_green"],
                    scale=(1.3, 0.9, 0.35),
                    segments=8,
                    rings=5,
                )
            )
    for t_idx, (z_off, mat_key) in enumerate(((0.40, "tomato_red"), (0.68, "tomato_green"))):
        ang = idx * 1.1 + t_idx * 2.0
        parts.append(add_sphere(f"oft_fruit_{idx}_{t_idx}", (x + 0.11 * math.cos(ang), y + 0.11 * math.sin(ang), base_z + z_off), 0.04, pal[mat_key], segments=8, rings=5))
    return join_objects(parts, f"Tomato_Plant_OF_{idx}")


def build_of_capsicum(idx: int, x: float, y: float, base_z: float, pal: dict) -> bpy.types.Object:
    parts = [
        add_cylinder(f"ofc_stake_{idx}", (x + 0.04, y, base_z + 0.45), 0.012, 0.9, pal["bamboo"]),
        add_cylinder(f"ofc_stem_{idx}", (x, y, base_z + 0.40), 0.016, 0.80, pal["stem_green"]),
    ]
    for h_idx, z_off in enumerate((0.25, 0.50, 0.72)):
        ang = idx * 0.9 + h_idx * 1.3
        for side in (-1, 1):
            parts.append(
                add_sphere(
                    f"ofc_leaf_{idx}_{h_idx}_{side}",
                    (x + side * 0.13 * math.cos(ang), y + side * 0.13 * math.sin(ang), base_z + z_off),
                    0.13,
                    pal["leaf_dark"],
                    scale=(1.2, 0.85, 0.38),
                    segments=8,
                    rings=5,
                )
            )
    parts.append(add_box(f"ofc_fruit_{idx}_a", (x + 0.08, y + 0.04, base_z + 0.38), (0.07, 0.07, 0.085), pal["pepper_green"]))
    parts.append(add_box(f"ofc_fruit_{idx}_b", (x - 0.07, y - 0.05, base_z + 0.54), (0.07, 0.07, 0.085), pal["pepper_red"]))
    return join_objects(parts, f"Capsicum_Plant_OF_{idx}")


def build_open_field() -> None:
    reset_scene()
    pal = build_palette()

    # Open-field zone spans X: [-12, +12], Y: [-23.0, -11.0] (center Y = -17.0)
    # 1. Ground soil & access service lane between polyhouse and open field
    ground = [
        add_box("of_soil_pad", (0.0, -17.0, -0.06), (25.0, 12.6, 0.12), pal["field_ground"]),
        add_box("service_road", (2.0, -9.2, -0.02), (32.0, 3.2, 0.06), pal["concrete"]),
    ]
    join_objects(ground, "Open_Field_Ground")

    # 2. Raised Beds with Black Plastic Mulch & Drip Laterals
    # Tomato Open-Field at Y = -13.0, -15.0; Capsicum Open-Field at Y = -18.5, -20.5
    for name_bed, name_mulch, name_drip, ys, pipe_mat in (
        ("Bed_Tomato_OF", "Mulch_Tomato_OF", "Drip_Line_Tomato_OF", (-13.0, -15.0), "pipe_a"),
        ("Bed_Capsicum_OF", "Mulch_Capsicum_OF", "Drip_Line_Capsicum_OF", (-18.5, -20.5), "pipe_b"),
    ):
        beds, mulches, drips = [], [], []
        for i, yy in enumerate(ys):
            beds.append(add_box(f"{name_bed}_{i}", (0.0, yy, 0.10), (19.0, 1.0, 0.20), pal["soil_bed"]))
            mulches.append(add_box(f"{name_mulch}_{i}", (0.0, yy, 0.205), (19.02, 1.02, 0.015), pal["black_mulch"]))
            drips.append(add_cylinder(f"{name_drip}_{i}", (0.0, yy, 0.22), 0.018, 19.0, pal[pipe_mat], rotation=(0.0, math.pi / 2, 0.0)))
        join_objects(beds, name_bed)
        join_objects(mulches, name_mulch)
        join_objects(drips, name_drip)

    # Populate Open-Field Crops (DAT 75)
    idx = 0
    for yy in (-13.0, -15.0):
        for xx in range(-8, 9, 2):
            idx += 1
            build_of_tomato(idx, float(xx), yy, 0.21, pal)

    idx = 0
    for yy in (-18.5, -20.5):
        for xx in range(-8, 9, 2):
            idx += 1
            build_of_capsicum(idx, float(xx), yy, 0.21, pal)

    # 3. Root-zone 15 cm & 30 cm VWC Soil Probes
    for name, yy in (("Soil_Probe_Tomato_OF", -14.0), ("Soil_Probe_Capsicum_OF", -19.5)):
        probe = [
            add_cylinder(f"{name}_head", (0.5, yy, 0.42), 0.04, 0.35, pal["sensor_white"]),
            add_cylinder(f"{name}_15", (0.5, yy + 0.12, 0.25), 0.018, 0.25, pal["water_pipe"]),
            add_cylinder(f"{name}_30", (0.5, yy - 0.12, 0.22), 0.018, 0.30, pal["pipe_b"]),
        ]
        join_objects(probe, name)

    # 4. Shielded Automated Weather Station (AWS) at (X = +15.0, Y = -13.0)
    wx, wy = 15.0, -13.0
    aws = [
        add_box("aws_base", (wx, wy, 0.05), (1.4, 1.4, 0.10), pal["concrete"]),
        add_cylinder("aws_mast", (wx, wy, 1.55), 0.055, 3.0, pal["steel"]),
        add_box("aws_crossarm", (wx, wy, 2.55), (1.3, 0.06, 0.06), pal["steel"]),
        # Stevenson Radiation Shield (T/RH)
        add_cylinder("aws_shield", (wx - 0.52, wy, 2.38), 0.12, 0.28, pal["sensor_white"]),
        # Solar Panel + Logger Enclosure
        add_box("aws_logger", (wx, wy + 0.12, 1.35), (0.34, 0.22, 0.44), pal["sensor_white"]),
        add_box("aws_solar", (wx, wy - 0.22, 1.75), (0.58, 0.44, 0.03), pal["solar_panel"], rotation=(0.45, 0.0, 0.0)),
        # Tipping-bucket Rain Gauge
        add_cylinder("aws_rain_gauge", (wx + 0.55, wy, 2.72), 0.11, 0.32, pal["sensor_white"]),
        # Pyranometer (Solar Radiation)
        add_cylinder("aws_pyranometer", (wx, wy + 0.35, 2.62), 0.06, 0.08, pal["dark_metal"]),
    ]
    join_objects(aws, "AWS_Weather_Station")

    # Separate rotating 3-cup anemometer at top of AWS mast (wx, wy, 3.12)
    cups = [add_cylinder("aws_anem_hub", (0.0, 0.0, 0.0), 0.04, 0.14, pal["dark_metal"])]
    for c in range(3):
        ang = c * (2.0 * math.pi / 3.0)
        arm_x = 0.16 * math.cos(ang)
        arm_y = 0.16 * math.sin(ang)
        cups.append(add_cylinder(f"aws_arm_{c}", (arm_x / 2, arm_y / 2, 0.03), 0.008, 0.18, pal["steel"], rotation=(0.0, math.pi / 2, ang)))
        cups.append(add_sphere(f"aws_cup_{c}", (arm_x, arm_y, 0.03), 0.04, pal["dark_metal"], segments=8, rings=5))
    rotor = join_objects(cups, "AWS_Anemometer_Rotor")
    rotor.location = (wx, wy, 3.12)

    export_glb(OUT_FILE)
    print(f"Exported {OUT_FILE} ({OUT_FILE.stat().st_size} bytes)")


if __name__ == "__main__":
    build_open_field()
