#!/usr/bin/env bash
# Smoke-check the backend container image.
# Usage: image-smoke.sh <context-dir> <image-tag> <positive|negative>
#   positive: image boots, health is UP, GET / is 200 with HTML, runs as UID 10001.
#   negative: app.jar stripped of embedded static assets; GET / must NOT be 200.
set -euo pipefail

if [ "$#" -ne 3 ]; then
  echo "usage: $0 <context-dir> <image-tag> <positive|negative>" >&2
  exit 2
fi

ctx=$(realpath "$1")
tag=$2
mode=$3

# Paths are resolved above; run from the repo root so the Dockerfile is found.
cd "$(dirname "$0")/.."

case "$mode" in
  positive|negative) ;;
  *) echo "mode must be positive or negative, got: $mode" >&2; exit 2 ;;
esac

# Resolve the container runtime once.
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  RUNTIME=docker
elif command -v podman >/dev/null 2>&1; then
  RUNTIME=podman
else
  echo "no usable container runtime (docker or podman) found" >&2
  exit 1
fi
echo "runtime: $RUNTIME"

base_digest=$(sed -n 's/^FROM .*@\(sha256:[0-9a-f]*\).*/\1/p' Dockerfile | head -n 1)
if ! [[ "$base_digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "could not read a valid base digest from Dockerfile (got: '$base_digest')" >&2
  exit 1
fi

PORT=18080
containers=()
tmpdirs=()
cleanup() {
  local c d
  for c in ${containers[@]+"${containers[@]}"}; do
    "$RUNTIME" rm -f "$c" >/dev/null 2>&1 || true
  done
  for d in ${tmpdirs[@]+"${tmpdirs[@]}"}; do
    rm -rf "$d"
  done
}
trap cleanup EXIT

build_image() { # <context> <tag>
  if [ "$RUNTIME" = docker ]; then
    docker buildx build -f Dockerfile --platform linux/amd64 --load \
      --build-arg VERSION=smoke --build-arg REVISION="${GITHUB_SHA:-local}" \
      --build-arg BASE_DIGEST="$base_digest" -t "$2" "$1"
  else
    podman build -f Dockerfile --platform linux/amd64 \
      --build-arg VERSION=smoke --build-arg REVISION="${GITHUB_SHA:-local}" \
      --build-arg BASE_DIGEST="$base_digest" -t "$2" "$1"
  fi
}

# Sets CONTAINER (not command substitution, so the cleanup array and set -e work).
start_container() { # <tag>
  CONTAINER="image-smoke-$$-${RANDOM}"
  containers+=("$CONTAINER")
  "$RUNTIME" run -d --name "$CONTAINER" -p "$PORT:8080" "$1" >/dev/null
}

wait_healthy() { # <container>
  local i body
  for i in $(seq 1 60); do
    body=$(curl -s "http://127.0.0.1:$PORT/actuator/health" || true)
    if [[ "$body" == *'"status":"UP"'* ]]; then
      echo "health UP after ${i}s: $body"
      return 0
    fi
    sleep 1
  done
  echo "health did not report UP within 60s; last body: '$body'" >&2
  "$RUNTIME" logs "$1" 2>&1 | tail -n 40 >&2 || true
  return 1
}

if [ "$mode" = positive ]; then
  build_image "$ctx" "$tag"
  start_container "$tag"
  wait_healthy "$CONTAINER"

  root=$(curl -s --fail-with-body "http://127.0.0.1:$PORT/") || {
    echo "FAIL: GET / did not return 200" >&2; exit 1; }
  if [[ "$root" != *'<html'* ]]; then
    echo "FAIL: GET / body does not contain <html" >&2; exit 1
  fi
  echo "GET / returned 200 with <html"

  uid=$("$RUNTIME" run --rm --entrypoint id "$tag" -u)
  if [ "$uid" != "10001" ]; then
    echo "FAIL: expected UID 10001, got '$uid'" >&2; exit 1
  fi
  echo "UID is $uid"
  echo "positive: PASS"
else
  work=$(mktemp -d)
  tmpdirs+=("$work")
  cp -R "$ctx"/. "$work"/
  (cd "$work" && zip -d app.jar 'BOOT-INF/classes/static/*' >/dev/null) || {
    echo "FAIL: zip -d failed to strip static assets" >&2; exit 1; }

  build_image "$work" "$tag-negative"
  start_container "$tag-negative"
  wait_healthy "$CONTAINER"

  if curl -s -o /dev/null --fail-with-body "http://127.0.0.1:$PORT/"; then
    echo "negative control did not fail: GET / returned 200 without static assets" >&2
    exit 1
  fi
  echo "GET / failed as expected without static assets"
  echo "negative: PASS"
fi
