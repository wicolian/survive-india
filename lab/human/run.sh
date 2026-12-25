#!/bin/sh
# Runs a script of this folder with the Sarvam key in its environment only.
cd "$(dirname "$0")" || exit 1
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
SARVAM_API_KEY="${SARVAM_API_KEY:-$(sed -n 's/^SARVAM_API_KEY=//p' ~/.config/sarvam.env | tr -d "\"'\r")}" exec nice -n 10 python3 -u "$@"
