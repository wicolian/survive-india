#!/bin/sh
# All listens of the report, language by language. Answers on disk are not paid for again.
#   ./run_all.sh 100     100 clips for each language (Kannada: 150), then the spliced slips
#   ./run_all.sh 150     all chosen clips
cd "$(dirname "$0")"
for l in ${LANGS:-kn ta te ml mr gu bn hi pa od}; do
  n=${1:-150}; [ "$l" = kn ] && n=150
  ./run.sh measure.py "$l" --first "$n"
  ./run.sh splice.py "$l"
done
