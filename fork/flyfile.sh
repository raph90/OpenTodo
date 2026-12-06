#!/bin/sh
# Writes fork/Dockerfile.fly: upstream's Dockerfile with its final USER switched to root, because
# Fly mounts volumes owned by root and the image's nonroot user could not write /data.
# Generated rather than committed so upstream's Dockerfile merges without conflicts.
set -eu
grep -q '^USER nonroot:nonroot$' Dockerfile || { echo "flyfile: Dockerfile has no 'USER nonroot:nonroot' line; check upstream's change" >&2; exit 1; }
sed 's/^USER nonroot:nonroot$/USER root/' Dockerfile > fork/Dockerfile.fly
