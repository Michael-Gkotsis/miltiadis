#!/usr/bin/env bash
# linux-netns.sh: runs its arguments in a new network namespace (M0 plan 10.6, layer 3).
#
# The namespace has no interface but a loopback that is down, and no route: nothing can leave it, and
# an application that needed the network could not start in it. `pnpm tools offline --netns`
# (zero-request.ts) starts the release application through this script and waits for READY.
#
# Needs root (CAP_SYS_ADMIN): the CI job's container has it. The script replaces itself step by step,
# so the caller's process id and process group stay those of the started program.
#
# Usage: bash linux-netns.sh <program> [arguments...]
set -euo pipefail

if [ "${1:-}" != --inside ]; then
  [ $# -gt 0 ] || { echo "usage: bash linux-netns.sh <program> [arguments...]" >&2; exit 2; }
  exec unshare --net -- bash "$0" --inside "$@"
fi
shift

# /proc/net is the view of the namespace of the process; /sys/class/net would still show the host's.
others="$(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d ' ' | grep -vx lo || true)"
[ -z "$others" ] || { echo "linux-netns: the namespace has an interface besides lo: $others" >&2; exit 1; }
[ "$(tail -n +2 /proc/net/route | wc -l)" -eq 0 ] || { echo "linux-netns: the namespace has a route" >&2; exit 1; }
echo "linux-netns: a network namespace with lo only, down, and no route"
exec "$@"
