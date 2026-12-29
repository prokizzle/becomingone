#!/usr/bin/env bash
# Generates an app from this template the way a user would, then checks it: strict-peer
# install, Expo config, typecheck, Jest, no leftover placeholders, and the brand gate.
#
#   bash scripts/smoke-template.sh
#
# The template is copied from the files git tracks (plus new, unignored ones) so local build
# output and tool state never leak into the check, then handed to create-expo with
# `--template ./`. `create-expo` is the package behind `npx create-expo-app`.
set -euo pipefail

CREATE_EXPO_VERSION="5.1.11"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() {
  echo "smoke:template FAILED: $*" >&2
  exit 1
}

# A strict install must not be rescued by a legacy-peer-deps setting from the environment.
unset npm_config_legacy_peer_deps NPM_CONFIG_LEGACY_PEER_DEPS || true

echo "==> Copy the template to $TMP/template"
mkdir -p "$TMP/template"
(cd "$ROOT" && git ls-files -co --exclude-standard -z | tar --null -T - -cf -) | tar -xf - -C "$TMP/template"
[ ! -e "$TMP/template/.npmrc" ] || fail "the template ships an .npmrc"

echo "==> create-expo@$CREATE_EXPO_VERSION --template ./"
(cd "$TMP/template" && npx --yes "create-expo@$CREATE_EXPO_VERSION" "$TMP/gen" --template ./ --no-install --no-agents-md --yes)

cd "$TMP/gen"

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
