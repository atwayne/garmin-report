#!/usr/bin/env bash
# Bump package.json version and Chart.yaml version/appVersion together.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") <patch|minor|major|X.Y.Z>

Bump the release version in:
  - package.json (version)
  - helm-charts/garmin-report/Chart.yaml (version and appVersion)

Arguments:
  patch|minor|major  Semver bump relative to Chart.appVersion
  X.Y.Z              Set an explicit version

Environment:
  CHART_PATH  Path to the chart (default: helm-charts/garmin-report)
EOF
}

if [[ $# -ne 1 ]]; then
  usage >&2
  exit 1
fi

ARG="$1"
if [[ "${ARG}" == "-h" || "${ARG}" == "--help" ]]; then
  usage
  exit 0
fi

CURRENT="$(chart_app_version)"
IFS=. read -r MAJOR MINOR PATCH <<<"${CURRENT}"
MAJOR="${MAJOR:-0}"
MINOR="${MINOR:-0}"
PATCH="${PATCH:-0}"

case "${ARG}" in
  patch)
    NEW_VERSION="${MAJOR}.${MINOR}.$((PATCH + 1))"
    ;;
  minor)
    NEW_VERSION="${MAJOR}.$((MINOR + 1)).0"
    ;;
  major)
    NEW_VERSION="$((MAJOR + 1)).0.0"
    ;;
  *)
    if [[ ! "${ARG}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      echo "error: expected patch|minor|major or X.Y.Z, got: ${ARG}" >&2
      exit 1
    fi
    NEW_VERSION="${ARG}"
    ;;
esac

PACKAGE_JSON="${REPO_ROOT}/package.json"
CHART_YAML="${CHART_PATH}/Chart.yaml"

if [[ ! -f "${PACKAGE_JSON}" ]]; then
  echo "error: missing ${PACKAGE_JSON}" >&2
  exit 1
fi
if [[ ! -f "${CHART_YAML}" ]]; then
  echo "error: missing ${CHART_YAML}" >&2
  exit 1
fi

# Update package.json version field only
tmp_pkg="$(mktemp)"
sed -E "s/(\"version\"[[:space:]]*:[[:space:]]*\")[^\"]+(\")/\1${NEW_VERSION}\2/" \
  "${PACKAGE_JSON}" >"${tmp_pkg}"
mv "${tmp_pkg}" "${PACKAGE_JSON}"

# Keep Chart.version and Chart.appVersion in lockstep with the app release
tmp_chart="$(mktemp)"
sed -E \
  -e "s/^(version:[[:space:]]*).*/\1${NEW_VERSION}/" \
  -e "s/^(appVersion:[[:space:]]*).*/\1\"${NEW_VERSION}\"/" \
  "${CHART_YAML}" >"${tmp_chart}"
mv "${tmp_chart}" "${CHART_YAML}"

echo "Bumped version ${CURRENT} -> ${NEW_VERSION}"
echo "  ${PACKAGE_JSON}"
echo "  ${CHART_YAML}"
