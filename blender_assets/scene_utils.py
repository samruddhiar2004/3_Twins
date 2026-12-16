"""Shared Blender 5.3 scene, PBR material, and geometry utilities for Digital Twin GLB export."""
from __future__ import annotations

import math
from pathlib import Path
import bmesh
import bpy


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_material(
    name: str,
    color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.6,
    alpha: float = 1.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Alpha"].default_value = alpha
        if emission is not None and emission_strength > 0.0:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def build_palette() -> dict[str, bpy.types.Material]:
    return {
        "concrete": get_or_create_material("Concrete", (0.62, 0.63, 0.61, 1.0), roughness=0.9),
        "steel": get_or_create_material("GalvSteel", (0.72, 0.75, 0.78, 1.0), metallic=0.85, roughness=0.35),
        "dark_metal": get_or_create_material("DarkMetal", (0.15, 0.17, 0.19, 1.0), metallic=0.75, roughness=0.45),
        "uv_polyfilm": get_or_create_material("UVPolyfilm", (0.86, 0.94, 0.96, 1.0), roughness=0.18, alpha=0.22),
        "glass": get_or_create_material("GlassWall", (0.75, 0.89, 0.95, 1.0), roughness=0.08, alpha=0.28),
        "shade_net": get_or_create_material("ShadeScreen", (0.18, 0.24, 0.20, 1.0), roughness=0.75, alpha=0.48),
        "insect_mesh": get_or_create_material("InsectMesh", (0.82, 0.85, 0.84, 1.0), roughness=0.8, alpha=0.38),
        "cooling_pad": get_or_create_material("CoolingPad", (0.45, 0.30, 0.16, 1.0), roughness=0.92),
        "soil_bed": get_or_create_material("SoilBed", (0.21, 0.14, 0.09, 1.0), roughness=0.95),
        "field_ground": get_or_create_material("FieldGround", (0.34, 0.26, 0.18, 1.0), roughness=0.96),
        "black_mulch": get_or_create_material("BlackMulch", (0.07, 0.07, 0.08, 1.0), roughness=0.35),
        "drip_pipe": get_or_create_material("DripPipe", (0.08, 0.09, 0.10, 1.0), roughness=0.5),
        "water_pipe": get_or_create_material("WaterPipeBlue", (0.12, 0.45, 0.82, 1.0), roughness=0.4),
        "pipe_a": get_or_create_material("PipeTankA", (0.14, 0.56, 0.88, 1.0), roughness=0.35),
        "pipe_b": get_or_create_material("PipeTankB", (0.86, 0.52, 0.12, 1.0), roughness=0.35),
        "tank_shell": get_or_create_material("TankShell", (0.88, 0.90, 0.92, 1.0), roughness=0.35, alpha=0.45),
        "liquid_a": get_or_create_material("LiquidA", (0.15, 0.55, 0.92, 1.0), roughness=0.15, alpha=0.78),
        "liquid_b": get_or_create_material("LiquidB", (0.90, 0.54, 0.14, 1.0), roughness=0.15, alpha=0.78),
        "leaf_green": get_or_create_material("LeafGreen", (0.12, 0.42, 0.14, 1.0), roughness=0.58),
        "leaf_dark": get_or_create_material("LeafDark", (0.07, 0.30, 0.10, 1.0), roughness=0.52),
        "stem_green": get_or_create_material("StemGreen", (0.18, 0.45, 0.15, 1.0), roughness=0.68),
        "bamboo": get_or_create_material("BambooStake", (0.58, 0.45, 0.24, 1.0), roughness=0.8),
        "tomato_red": get_or_create_material("TomatoRed", (0.84, 0.10, 0.08, 1.0), roughness=0.25),
        "tomato_green": get_or_create_material("TomatoGreen", (0.34, 0.58, 0.16, 1.0), roughness=0.32),
        "flower_yellow": get_or_create_material("FlowerYellow", (0.95, 0.80, 0.08, 1.0), roughness=0.5),
        "gerbera_pink": get_or_create_material("GerberaPink", (0.94, 0.25, 0.54, 1.0), roughness=0.55),
        "gerbera_red": get_or_create_material("GerberaRed", (0.88, 0.12, 0.16, 1.0), roughness=0.55),
        "gerbera_orange": get_or_create_material("GerberaOrange", (0.96, 0.42, 0.08, 1.0), roughness=0.55),
        "gerbera_yellow": get_or_create_material("GerberaYellow", (0.97, 0.80, 0.12, 1.0), roughness=0.55),
        "flower_center": get_or_create_material("FlowerCenter", (0.28, 0.18, 0.06, 1.0), roughness=0.85),
        "pepper_green": get_or_create_material("PepperGreen", (0.06, 0.38, 0.10, 1.0), roughness=0.18),
        "pepper_red": get_or_create_material("PepperRed", (0.82, 0.08, 0.07, 1.0), roughness=0.18),
        "pepper_yellow": get_or_create_material("PepperYellow", (0.94, 0.75, 0.08, 1.0), roughness=0.18),
        "trap_yellow": get_or_create_material("TrapYellow", (0.98, 0.84, 0.05, 1.0), roughness=0.3),
        "trap_blue": get_or_create_material("TrapBlue", (0.08, 0.35, 0.90, 1.0), roughness=0.3),
        "sensor_white": get_or_create_material("SensorWhite", (0.93, 0.94, 0.95, 1.0), roughness=0.35),
        "led_green": get_or_create_material("LedGreen", (0.1, 0.95, 0.3, 1.0), emission=(0.1, 0.95, 0.3), emission_strength=3.0),
        "led_cyan": get_or_create_material("LedCyan", (0.1, 0.85, 0.98, 1.0), emission=(0.1, 0.85, 0.98), emission_strength=2.5),
        "solar_panel": get_or_create_material("SolarPanel", (0.05, 0.11, 0.28, 1.0), metallic=0.4, roughness=0.18),
    }


def add_box(
    name: str,
    location: tuple[float, float, float],
    size: tuple[float, float, float],
    material: bpy.types.Material,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(material)
    return obj


def add_cylinder(
    name: str,
    location: tuple[float, float, float],
    radius: float,
    depth: float,
    material: bpy.types.Material,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 16,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    return obj


def add_sphere(
    name: str,
    location: tuple[float, float, float],
    radius: float,
    material: bpy.types.Material,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
    segments: int = 12,
    rings: int = 8,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(material)
    return obj


def add_cone(
    name: str,
    location: tuple[float, float, float],
    radius1: float,
    radius2: float,
    depth: float,
    material: bpy.types.Material,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    vertices: int = 12,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    return obj


def join_objects(objects: list[bpy.types.Object], name: str) -> bpy.types.Object:
    if not objects:
        raise ValueError(f"Cannot join empty object list for {name}")
    if len(objects) == 1:
        objects[0].name = name
        return objects[0]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    return joined


def apply_all_transforms() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def export_glb(out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
