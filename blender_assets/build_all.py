"""Run all Blender 5.3 asset generators to export .glb models for Three.js."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe")
SCRIPTS = [
    ROOT / "blender_assets" / "build_polyhouse.py",
    ROOT / "blender_assets" / "build_iot_room.py",
    ROOT / "blender_assets" / "build_open_field.py",
]


def main() -> None:
    if not BLENDER_EXE.exists():
        raise FileNotFoundError(f"Blender executable not found: {BLENDER_EXE}")
    for script in SCRIPTS:
        print(f"=== Running {script.name} in Blender 5.3 ===", flush=True)
        res = subprocess.run(
            [str(BLENDER_EXE), "--background", "--python", str(script)],
            check=True,
            capture_output=True,
            text=True,
        )
        for line in res.stdout.splitlines():
            if "Exported" in line or "Error" in line:
                print(" ", line, flush=True)

    models_dir = ROOT / "web_twin" / "public" / "models"
    print("=== Generated GLB Models ===", flush=True)
    for glb in sorted(models_dir.glob("*.glb")):
        print(f"  {glb.name}: {glb.stat().st_size / 1024:.1f} KB", flush=True)


if __name__ == "__main__":
    main()
