#!/bin/sh
# Runs a script of this folder with both keys in its environment only.
cd "$(dirname "$0")" || exit 1
export ELEVENLABS_API_KEY="${ELEVENLABS_API_KEY:-$(sed -n 's/^\(export \)\{0,1\}ELEVENLABS_API_KEY=//p' ~/.config/elevenlabs.env | tr -d "\"'\r")}"
exec "../human/run.sh" "$PWD/$1" $(shift; echo "$@")
