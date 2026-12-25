#!/bin/sh
# All listens of the report, language by language. Answers on disk are not paid for again.
#   ./run_all.sh        what the report uses: 150 Kannada clips, 60 for each other language, then the spliced slips
#   ./run_all.sh 150    all chosen clips
cd "$(dirname "$0")"
for l in ${LANGS:-kn ta te ml mr gu bn hi pa od}; do
  n=${1:-60}; [ "$l" = kn ] && n=150
  ./run.sh measure.py "$l" --first "$n"
  ./run.sh splice.py "$l"
done
