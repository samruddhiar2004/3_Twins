# HPC Slurm & Parallel Processing Suite

Wraps `capsicum_twin/app/indices.py` for district-scale Sentinel-2 zonal index aggregation and `app/engine.py` across crop repositories for multi-year NASA POWER parameter calibration. All calibration outputs are **review-only** (`approval_required: true`).

## Local Parallel Execution
```bash
python hpc/parallel_runner.py --task all --workers 4 --start 20230101 --end 20251231
```
For offline / air-gapped testing without NASA POWER network access:
```bash
python hpc/parallel_runner.py --task all --workers 4 --offline-fallback
```

## Slurm Job Array Submission
```bash
sbatch hpc/run_twin_calibration.slurm
```
Outputs are written per array shard to `hpc/output/hpc_results_task_<id>.json`.
