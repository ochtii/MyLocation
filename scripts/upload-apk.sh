#!/usr/bin/env bash
set -euo pipefail
apk=${1:?Pfad zur signierten APK fehlt}
remote=${MYLOCATION_REMOTE:-gdrive:mylocation}
apksigner verify "$apk"
meta=$(aapt2 dump badging "$apk" | sed -n '1p')
version=$(sed -n "s/.*versionName='\\([^']*\\)'.*/\\1/p" <<< "$meta")
code=$(sed -n "s/.*versionCode='\\([^']*\\)'.*/\\1/p" <<< "$meta")
[[ "$meta" == "package: name='at.mylocation.bezirk' "* && "$version" =~ ^[0-9]+(\.[0-9]+)+$ && "$code" =~ ^[0-9]+$ ]] || exit 1
gradle="$(dirname "$0")/../build.gradle"
grep -Fxq "  versionName '$version'" "$gradle"
grep -Fxq "  versionCode $code" "$gradle"
dest="${remote%/}/MyLocation-$version.apk"
rclone copyto --immutable --checksum "$apk" "$dest"
local_hash=$(sha256sum "$apk" | cut -d' ' -f1)
remote_hash=$(rclone cat "$dest" | sha256sum | cut -d' ' -f1)
[[ "$local_hash" == "$remote_hash" ]] || { echo "Prüfsumme weicht ab" >&2; exit 1; }
echo "$dest  SHA-256 $local_hash"
