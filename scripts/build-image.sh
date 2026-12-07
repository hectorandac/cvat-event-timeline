#!/usr/bin/env bash
# Build CVAT's UI image with the Event Timeline plugin compiled in.
#
#   scripts/build-image.sh [image-tag]
#
# CVAT_VERSION (default: the CVAT_VERSION file) picks the CVAT release whose
# UI is built; it must match the cvat/server version you run. The plugin is
# copied into cvat-ui/plugins/ and selected with CLIENT_PLUGINS, CVAT's own
# plugin mechanism.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
CVAT_VERSION=${CVAT_VERSION:-$(cat "$ROOT/CVAT_VERSION")}
PLUGIN_VERSION=$(cat "$ROOT/VERSION")
TAG=${1:-cvat-ui-event-timeline:${CVAT_VERSION}-${PLUGIN_VERSION}}

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "CVAT ${CVAT_VERSION} + event-timeline ${PLUGIN_VERSION} -> ${TAG}"
git clone --quiet --depth 1 --branch "$CVAT_VERSION" https://github.com/cvat-ai/cvat.git "$WORK/cvat"
cp -r "$ROOT/plugin" "$WORK/cvat/cvat-ui/plugins/event-timeline"
docker build \
  -f "$WORK/cvat/Dockerfile.ui" \
  --build-arg CLIENT_PLUGINS=plugins/event-timeline \
  --label org.opencontainers.image.source=https://github.com/hectorandac/cvat-event-timeline \
  --label org.opencontainers.image.description="CVAT ${CVAT_VERSION} UI with the Event Timeline plugin" \
  --label org.opencontainers.image.licenses=MIT \
  --label org.opencontainers.image.version="${CVAT_VERSION}-${PLUGIN_VERSION}" \
  -t "$TAG" \
  "$WORK/cvat"
