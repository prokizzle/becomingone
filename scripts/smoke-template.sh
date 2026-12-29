#!/usr/bin/env bash
# Generates an app from this template the way a user would, then checks it: strict-peer
# install, Expo config, typecheck, Jest, no leftover placeholders, and the brand gate.
#
#   bash scripts/smoke-template.sh
#
# The template is copied from the files git tracks (plus new, unignored ones) so local build
# output and tool state never leak into the check, then handed to create-expo with
# `--template ./`. `create-expo` is the package behind `npx create-expo-app`.
#
# `--template ./` packs the copy with `npm pack`, which is not what users get: they generate from
# GitHub, and create-expo extracts the GitHub tarball through a glob that drops every dot path
# except `.create-expo.json`, and keeps package-lock.json (npm pack drops it). The copy mirrors the
# GitHub path: dot paths are left out and the lockfile is put back after create-expo runs.
#
# The project folder has capitals on purpose: create-expo keeps them in the app.json display name
# and must lowercase them in the package.json name, which npm requires.
set -euo pipefail

CREATE_EXPO_VERSION="5.1.11"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
PROJECT="My-Calm-App"
GEN="$TMP/$PROJECT"
trap 'rm -rf "$TMP"' EXIT

fail() {
  echo "smoke:template FAILED: $*" >&2
  exit 1
}

# A strict install must not be rescued by a legacy-peer-deps setting from the environment.
unset npm_config_legacy_peer_deps NPM_CONFIG_LEGACY_PEER_DEPS || true

echo "==> Copy the template to $TMP/template"
mkdir -p "$TMP/template"
[ -z "$(cd "$ROOT" && git ls-files -co --exclude-standard .npmrc)" ] || fail "the template ships an .npmrc"
(cd "$ROOT" && git ls-files -co --exclude-standard -z \
  | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>{const keep=(f)=>f===".create-expo.json"||!f.split("/").some((p)=>p.startsWith("."));process.stdout.write(s.split("\0").filter((f)=>f&&keep(f)).join("\0"))})' \
  | tar --null -T - -cf -) | tar -xf - -C "$TMP/template"

echo "==> create-expo@$CREATE_EXPO_VERSION --template ./"
(cd "$TMP/template" && npx --yes "create-expo@$CREATE_EXPO_VERSION" "$GEN" --template ./ --no-install --no-agents-md --yes)
cp "$TMP/template/package-lock.json" "$GEN/package-lock.json"

cd "$GEN"

echo "==> package name and display name"
node -e '
const [project] = process.argv.slice(1);
const pkg = require("./package.json").name;
const display = require("./app.json").expo.name;
const npmValid = /^[a-z0-9~-][a-z0-9._~-]*$/.test(pkg) && pkg.length <= 214;
if (!npmValid || pkg !== project.toLowerCase()) throw new Error(`package.json name is "${pkg}", want "${project.toLowerCase()}" (lowercase, npm-valid)`);
if (display !== project) throw new Error(`app.json name is "${display}", want "${project}" as typed`);
' "$PROJECT" || fail "package.json or app.json name is wrong"

echo "==> internal build docs stay out"
for internal in .docs docs/superpowers; do
  [ ! -e "$internal" ] || fail "$internal shipped in the generated app"
done

echo "==> npm install (strict peers)"
npm install --no-audit --no-fund

echo "==> expo config"
npx expo config --type public > "$TMP/expo-config.json"

echo "==> tsc --noEmit"
npx tsc --noEmit

echo "==> jest in the renamed project"
npx jest

echo "==> placeholders and leftovers"
[ ! -e .create-expo.json ] || fail ".create-expo.json is still in the generated app"
# Docs, AGENTS.md and the init script name the tokens on purpose, so look only where the renaming applies.
leftovers="$(grep -rIiE 'hello app display name|helloworld' app.json app.config.ts meditation.config.js package.json src app || true)"
[ -z "$leftovers" ] || fail "placeholder tokens remain:
$leftovers"

echo "==> check:brand on the generated tree"
node scripts/check-brand.mjs .

echo "smoke:template: ok"
