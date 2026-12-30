#!/bin/sh
set -eu

# Smoke-test the container without host network, writable rootfs, or Linux capabilities.
engine=${CONTAINER_ENGINE:-docker}
image=${1:?usage: sh scripts/test-image.sh IMAGE [PLATFORM]}

if [ $# -ge 2 ]; then
  platform=$2
else
  case "$(uname -m)" in
    x86_64|amd64) platform=linux/amd64 ;;
    arm64|aarch64) platform=linux/arm64 ;;
    *) printf 'Unsupported host architecture: %s\n' "$(uname -m)" >&2; exit 1 ;;
  esac
fi

case "$platform" in
  linux/amd64) expected_arch=amd64 ;;
  linux/arm64) expected_arch=arm64 ;;
  *) printf 'Unsupported smoke-test platform: %s\n' "$platform" >&2; exit 1 ;;
esac

name=super-sudoku-smoke-$$
status=1
cleanup() {
  trap - EXIT HUP INT TERM
  if [ "$status" -ne 0 ]; then
    "$engine" logs "$name" 2>&1 || true
  fi
  "$engine" rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

assert_match() {
  if ! printf '%s\n' "$1" | grep -qiE "$2"; then
    printf 'Expected %s to match /%s/\n' "$3" "$2" >&2
    exit 1
  fi
}

actual_arch=$("$engine" image inspect --format '{{.Architecture}}' "$image")
if [ "$actual_arch" != "$expected_arch" ]; then
  printf 'Expected %s image, got %s\n' "$expected_arch" "$actual_arch" >&2
  exit 1
fi

image_user=$("$engine" image inspect --format '{{.Config.User}}' "$image")
if [ "$image_user" != "101:102" ]; then
  printf 'Expected numeric non-root user 101:102, got %s\n' "$image_user" >&2
  exit 1
fi

"$engine" run -d --name "$name" --platform "$platform" \
  --network none \
  --read-only \
  --cap-drop ALL \
  --security-opt=no-new-privileges \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  "$image" >/dev/null

ready=false
for _ in $(seq 1 30); do
  if "$engine" exec "$name" wget -q -O /tmp/index.html http://127.0.0.1:8080/ 2>/dev/null; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then
  printf 'nginx did not become ready\n' >&2
  exit 1
fi

runtime_uid=$("$engine" exec "$name" id -u)
if [ "$runtime_uid" = "0" ]; then
  printf 'Expected non-root runtime UID, got 0\n' >&2
  exit 1
fi

# Verify index.html content, security headers, and no-cache policy
index_headers=$("$engine" exec "$name" wget -S -O /tmp/index.html http://127.0.0.1:8080/ 2>&1)
"$engine" exec "$name" grep -q 'id="root"' /tmp/index.html
assert_match "$index_headers" 'Content-Type: text/html' 'index Content-Type'
assert_match "$index_headers" 'Cache-Control: no-cache' 'index Cache-Control'
assert_match "$index_headers" 'X-Content-Type-Options: nosniff' 'X-Content-Type-Options'
assert_match "$index_headers" 'X-Frame-Options: SAMEORIGIN' 'X-Frame-Options'
assert_match "$index_headers" 'Referrer-Policy: same-origin' 'Referrer-Policy'
assert_match "$index_headers" 'Permissions-Policy:' 'Permissions-Policy'

# Verify PWA manifest MIME type, cache policy, and JSON content
manifest_headers=$("$engine" exec "$name" wget -S -O /tmp/manifest.webmanifest http://127.0.0.1:8080/manifest.webmanifest 2>&1)
assert_match "$manifest_headers" 'Content-Type: application/manifest\+json' 'manifest Content-Type'
assert_match "$manifest_headers" 'Cache-Control: no-cache' 'manifest Cache-Control'
"$engine" exec "$name" grep -q '"short_name":"super-sudoku"' /tmp/manifest.webmanifest

# Verify service worker MIME type, cache policy, and JS content
sw_headers=$("$engine" exec "$name" wget -S -O /tmp/sw.js http://127.0.0.1:8080/sw.js 2>&1)
assert_match "$sw_headers" 'Content-Type: (application|text)/javascript' 'sw.js Content-Type'
assert_match "$sw_headers" 'Cache-Control: no-cache' 'sw.js Cache-Control'
"$engine" exec "$name" grep -q 'super-sudoku-precache-' /tmp/sw.js

# Verify hashed bundle asset has immutable caching and gzip compression
asset_path=$("$engine" exec "$name" grep -oE '/assets/index-[^"]+\.js' /tmp/index.html | head -n 1)
if [ -z "$asset_path" ]; then
  printf 'Could not find hashed JS bundle path in index.html\n' >&2
  exit 1
fi
asset_headers=$("$engine" exec "$name" wget -S --header='Accept-Encoding: gzip' -O /dev/null "http://127.0.0.1:8080${asset_path}" 2>&1)
assert_match "$asset_headers" 'Cache-Control: public, max-age=31536000, immutable' 'asset Cache-Control'
assert_match "$asset_headers" 'Content-Encoding: gzip' 'asset Content-Encoding'

# Verify missing assets and asset directory return 404 (not 200/301/403) without Cache-Control
for missing_path in /does-not-exist.js /assets /assets/; do
  missing_headers=$("$engine" exec "$name" wget -S -O /dev/null "http://127.0.0.1:8080${missing_path}" 2>&1 || true)
  assert_match "$missing_headers" '404' "${missing_path} status"
  if printf '%s\n' "$missing_headers" | grep -qi 'Cache-Control:'; then
    printf 'Expected no Cache-Control header on 404 response for %s\n' "$missing_path" >&2
    exit 1
  fi
done

# Verify nginx logged no startup alerts or errors under read-only rootfs
logs=$("$engine" logs "$name" 2>&1)
if printf '%s\n' "$logs" | grep -qE '\[(alert|crit|emerg|error)\]'; then
  printf 'Unexpected nginx error/alert in container logs:\n%s\n' "$logs" >&2
  exit 1
fi

status=0
printf 'PASS: %s (%s), hardened unprivileged read-only nginx and PWA assets\n' "$image" "$platform"
