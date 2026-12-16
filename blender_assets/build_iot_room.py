"""Build Blender 5.3 iot_fertigation_room.glb containing A/B fertigation tanks, EC/pH manifold, and IoT rack."""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from scene_utils import (
    add_box,
    add_cylinder,
    add_sphere,
    build_palette,
    export_glb,
    join_objects,
    reset_scene,
)

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "web_twin" / "public" / "models" / "iot_fertigation_room.glb"


def build_iot_room() -> None:
    reset_scene()
    pal = build_palette()

    # Room positioned at X: [+13.0, +19.0], Y: [-3.5, +2.5] (center X=16.0, Y=-0.5)
    cx, cy = 16.0, -0.5

    # 1. Floor slab, glass front wall, steel pillars, roof
    struct = [
        add_box("iot_floor", (cx, cy, -0.05), (6.2, 6.2, 0.12), pal["concrete"]),
        add_box("iot_roof", (cx, cy, 3.05), (6.4, 6.4, 0.12), pal["steel"]),
        add_box("iot_wall_back", (cx + 2.95, cy, 1.5), (0.12, 6.0, 3.0), pal["concrete"]),
        add_box("iot_wall_north", (cx, cy + 2.95, 1.5), (6.0, 0.12, 3.0), pal["concrete"]),
        add_box("iot_wall_west_glass", (cx - 2.95, cy, 1.5), (0.06, 5.8, 2.9), pal["glass"]),
        add_box("iot_wall_south_glass", (cx, cy - 2.95, 1.5), (5.8, 0.06, 2.9), pal["glass"]),
    ]
    join_objects(struct, "IoT_Room_Structure")

    # 2. Tank A (Calcium Nitrate + KNO3 + Fe) & Tank B (MAP + SOP + MgSO4 + Micros)
    # Tank A at (14.4, +1.2)
    add_cylinder("Tank_A_Body", (14.4, 1.2, 0.78), 0.56, 1.52, pal["tank_shell"], vertices=24)
    add_cylinder("Tank_A_Liquid", (14.4, 1.2, 0.58), 0.52, 1.08, pal["liquid_a"], vertices=24)
    add_cylinder("Tank_A_Agitator", (14.4, 1.2, 1.62), 0.12, 0.22, pal["dark_metal"])

    # Tank B at (14.4, -0.4)
    add_cylinder("Tank_B_Body", (14.4, -0.4, 0.78), 0.56, 1.52, pal["tank_shell"], vertices=24)
    add_cylinder("Tank_B_Liquid", (14.4, -0.4, 0.58), 0.52, 1.08, pal["liquid_b"], vertices=24)
    add_cylinder("Tank_B_Agitator", (14.4, -0.4, 1.62), 0.12, 0.22, pal["dark_metal"])

    # Fresh Water Buffer / Mixing Tank at (14.4, -2.0)
    add_cylinder("Mix_Tank_Body", (14.4, -2.0, 0.65), 0.45, 1.25, pal["tank_shell"], vertices=20)
    add_cylinder("Mix_Tank_Liquid", (14.4, -2.0, 0.48), 0.41, 0.86, pal["water_pipe"], vertices=20)

    # 3. Venturi Dosing Pumps, EC/pH Inline Manifold & Zone Solenoid Valves
    manifold = [
        add_box("skid_frame", (16.0, -0.4, 0.45), (0.85, 3.4, 0.90), pal["dark_metal"]),
        add_cylinder("main_header", (16.0, -0.4, 0.98), 0.055, 3.4, pal["water_pipe"], rotation=(math.pi / 2, 0.0, 0.0)),
        add_cylinder("pipe_from_a", (15.2, 1.2, 0.98), 0.032, 1.6, pal["pipe_a"], rotation=(0.0, math.pi / 2, 0.0)),
        add_cylinder("pipe_from_b", (15.2, -0.4, 0.98), 0.032, 1.6, pal["pipe_b"], rotation=(0.0, math.pi / 2, 0.0)),
        # Inline Disc Filter
        add_cylinder("disc_filter", (16.0, -1.5, 1.15), 0.14, 0.42, pal["dark_metal"]),
        # EC & pH Probe Blocks
        add_cylinder("ec_probe", (16.0, 0.2, 1.16), 0.04, 0.24, pal["led_cyan"]),
        add_cylinder("ph_probe", (16.0, 0.6, 1.16), 0.04, 0.24, pal["led_green"]),
        # Outbound Polyhouse Zone Supply Pipes
        add_cylinder("out_pipe_tom", (13.8, 1.0, 0.28), 0.035, 3.6, pal["pipe_a"], rotation=(0.0, math.pi / 2, 0.0)),
        add_cylinder("out_pipe_ger", (13.8, 0.0, 0.28), 0.035, 3.6, pal["water_pipe"], rotation=(0.0, math.pi / 2, 0.0)),
        add_cylinder("out_pipe_cap", (13.8, -1.0, 0.28), 0.035, 3.6, pal["pipe_b"], rotation=(0.0, math.pi / 2, 0.0)),
    ]
    join_objects(manifold, "Fertigation_Manifold")

    # Separate named valves for interactive selection
    add_box("Valve_Tomato_GH", (15.6, 1.0, 0.35), (0.18, 0.18, 0.22), pal["tomato_red"])
    add_box("Valve_Gerbera_GH", (15.6, 0.0, 0.35), (0.18, 0.18, 0.22), pal["gerbera_pink"])
    add_box("Valve_Capsicum_GH", (15.6, -1.0, 0.35), (0.18, 0.18, 0.22), pal["pepper_green"])

    # 4. IoT Edge Telemetry & Server Rack (at 17.8, +0.9)
    rack = [
        add_box("rack_cabinet", (17.8, 0.9, 1.05), (0.75, 0.85, 2.05), pal["dark_metal"]),
        add_box("rack_glass_door", (17.40, 0.9, 1.05), (0.04, 0.76, 1.88), pal["glass"]),
        add_box("gateway_unit_1", (17.72, 0.9, 1.55), (0.58, 0.68, 0.18), pal["steel"]),
        add_box("gateway_unit_2", (17.72, 0.9, 1.25), (0.58, 0.68, 0.18), pal["steel"]),
        add_box("plc_monitor_only", (17.72, 0.9, 0.90), (0.58, 0.68, 0.22), pal["steel"]),
        add_cylinder("lora_antenna", (17.8, 0.65, 2.38), 0.015, 0.65, pal["dark_metal"]),
        add_cylinder("4g_antenna", (17.8, 1.15, 2.38), 0.015, 0.65, pal["dark_metal"]),
    ]
    join_objects(rack, "IoT_Gateway_Rack")

    # Glowing Status LEDs on IoT Rack
    leds = [
        add_sphere(f"led_{i}", (17.41, 0.72 + i * 0.10, 1.55), 0.018, pal["led_green" if i % 2 == 0 else "led_cyan"])
        for i in range(4)
    ]
    join_objects(leds, "IoT_Status_LEDs")

    # Control Operator Desk & Twin HMI Monitor (at 17.6, -1.5)
    desk = [
        add_box("desk_top", (17.6, -1.5, 0.76), (0.95, 1.65, 0.06), pal["steel"]),
        add_box("desk_leg_1", (17.2, -2.2, 0.38), (0.06, 0.06, 0.74), pal["dark_metal"]),
        add_box("desk_leg_2", (17.2, -0.8, 0.38), (0.06, 0.06, 0.74), pal["dark_metal"]),
        add_box("hmi_stand", (17.7, -1.5, 0.95), (0.14, 0.18, 0.34), pal["dark_metal"]),
        add_box("hmi_bezel", (17.65, -1.5, 1.22), (0.05, 0.92, 0.54), pal["dark_metal"]),
        add_box("hmi_screen", (17.61, -1.5, 1.22), (0.02, 0.84, 0.46), pal["led_cyan"]),
    ]
    join_objects(desk, "HMI_Dashboard_Station")

    export_glb(OUT_FILE)
    print(f"Exported {OUT_FILE} ({OUT_FILE.stat().st_size} bytes)")


if __name__ == "__main__":
    build_iot_room()
