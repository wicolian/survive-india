#!/bin/sh
# All listens of the report, language by language. Answers on disk are not paid for again.
#   ./run_all.sh        what the report uses: 150 lines of each Kannada set and of the clean Tamil set, 40 to 50 lines for each other set, the spliced slips
#   ./run_all.sh 150    all chosen clips
# The clean sets need their sound first: ./run.sh mile.py kn ta. The real slips of children: ./run.sh readnet.py
cd "$(dirname "$0")"
for l in ${LANGS:-kn-clean ta-clean kn ta te ml mr gu bn hi pa od}; do
  case "$l" in kn*|*-clean) n=150;; ta) n=50;; *) n=${1:-40};; esac
  case "$l" in kn) m=15;; *) m=12;; esac
  ./run.sh measure.py "$l" --first "$n"
  case "$l" in *-clean) ;; *) ./run.sh splice.py "$l" --meetings "$m";; esac
done
