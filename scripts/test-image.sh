#!/bin/sh
set -eu

# Run the exact image without host network, writable rootfs or capabilities.
engine=${CONTAINER_ENGINE:-docker}
image=${1:?usage: sh scripts/test-image.sh IMAGE [PLATFORM]}
platform=${2:-linux/amd64}

case "$platform" in
  linux/amd64) expected_arch=amd64 ;;
  *) printf 'Unsupported smoke-test platform: %s\n' "$platform" >&2; exit 1 ;;
esac

name=super-sudoku-smoke-$$
cleanup() {
  "$engine" logs "$name" 2>/dev/null || true
  "$engine" rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

actual_arch=$("$engine" image inspect --format '{{.Architecture}}' "$image")
if [ "$actual_arch" != "$expected_arch" ]; then
  printf 'Expected %s image, got %s\n' "$expected_arch" "$actual_arch" >&2
  exit 1
fi

image_user=$("$engine" image inspect --format '{{.Config.User}}' "$image")
case "$image_user" in
  nginx|nginx:nginx|101|101:102) ;;
  *) printf 'Expected unprivileged nginx user, got %s\n' "$image_user" >&2; exit 1 ;;
esac

"$engine" run -d --name "$name" --platform "$platform" \
  --network none \
  --read-only \
  --cap-drop ALL \
  --security-opt=no-new-privileges \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  "$image" >/dev/null

ready=false
for _ in $(seq 1 30); do
  if "$engine" exec "$name" wget -q -O /tmp/super-sudoku-index.html http://127.0.0.1:8080/; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then
  printf 'nginx did not become ready\n' >&2
  exit 1
fi

"$engine" exec "$name" grep -q 'id="root"' /tmp/super-sudoku-index.html
"$engine" exec "$name" wget -q -O /tmp/super-sudoku-manifest.json http://127.0.0.1:8080/manifest.webmanifest
"$engine" exec "$name" grep -q 'Super Sudoku' /tmp/super-sudoku-manifest.json
"$engine" exec "$name" wget -q -O /dev/null http://127.0.0.1:8080/sw.js

printf 'PASS: %s (%s), unprivileged read-only nginx and PWA assets\n' "$image" "$platform"
