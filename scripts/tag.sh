#!/usr/bin/env bash
# Create an annotated git version tag from Chart.appVersion and push it.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--dry-run] [--no-push]

Create an annotated tag vX.Y.Z from the current Chart.appVersion and push it.

Options:
  --dry-run   Print the tag that would be created, then exit
  --no-push   Create the local tag only (do not git push)
  -h, --help  Show this help

Environment:
  CHART_PATH  Path to the chart (default: helm-charts/garmin-report)
EOF
}

DRY_RUN=0
PUSH=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --no-push)
      PUSH=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "error: unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

require_cmd git

VERSION="$(chart_app_version)"
TAG="v${VERSION}"

# Refuse to tag when the working tree has uncommitted version drift
if ! git -C "${REPO_ROOT}" diff --quiet -- package.json "${CHART_PATH}/Chart.yaml"; then
  echo "error: package.json or Chart.yaml has unstaged changes; commit them first" >&2
  exit 1
fi
if ! git -C "${REPO_ROOT}" diff --cached --quiet -- package.json "${CHART_PATH}/Chart.yaml"; then
  echo "error: package.json or Chart.yaml has staged but uncommitted changes" >&2
  exit 1
fi

if git -C "${REPO_ROOT}" rev-parse "${TAG}" >/dev/null 2>&1; then
  echo "error: tag already exists: ${TAG}" >&2
  exit 1
fi

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "Would create and push annotated tag ${TAG}"
  exit 0
fi

echo "Creating annotated tag ${TAG}"
git -C "${REPO_ROOT}" tag -a "${TAG}" -m "Release ${TAG}"

if [[ "${PUSH}" -eq 1 ]]; then
  echo "Pushing tag ${TAG}"
  git -C "${REPO_ROOT}" push origin "${TAG}"
fi

echo "Tagged ${TAG}"
