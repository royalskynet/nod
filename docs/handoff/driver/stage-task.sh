#!/usr/bin/env bash
set -e
T="$HOME/dev/ether-projects/plans/nod-nodocker-20261203/design-v2/tasks/$1"
W="$2"
rm -rf "$W/task"; mkdir -p "$W/task"
cp "$T/SPEC.md" "$T/scope.txt" "$T/verify.sh" "$W/task/"
chmod +x "$W/task/verify.sh"
