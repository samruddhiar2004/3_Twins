#!/usr/bin/env bash
#SBATCH --job-name=crop-twin-hpc
#SBATCH --array=0-3
#SBATCH --cpus-per-task=4
#SBATCH --mem=8G
#SBATCH --time=02:00:00
#SBATCH --output=hpc/logs/slurm_%A_%a.out
#SBATCH --error=hpc/logs/slurm_%A_%a.err

set -euo pipefail

mkdir -p hpc/logs hpc/output

if [[ -f ".venv/bin/activate" ]]; then
    source .venv/bin/activate
elif [[ -f ".venv/Scripts/activate" ]]; then
    source .venv/Scripts/activate
fi

export SLURM_ARRAY_TASK_COUNT="${SLURM_ARRAY_TASK_COUNT:-4}"

echo "Starting Slurm array task ${SLURM_ARRAY_TASK_ID}/${SLURM_ARRAY_TASK_COUNT} with ${SLURM_CPUS_PER_TASK:-4} CPUs"
python hpc/parallel_runner.py \
    --task all \
    --workers "${SLURM_CPUS_PER_TASK:-4}" \
    --array-index "${SLURM_ARRAY_TASK_ID:-0}" \
    --array-count "${SLURM_ARRAY_TASK_COUNT}" \
    --start 20220101 \
    --end 20251231 \
    --out-dir hpc/output
