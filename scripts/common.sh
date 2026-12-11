#!/usr/bin/env bash
# Shared helpers for release scripts (sourced, not executed).

# Fail fast; inherit errexit/nounset/pipefail from callers that set them.
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Placeholder registry — override with IMAGE_REGISTRY / IMAGE_REPOSITORY.
IMAGE_REGISTRY="${IMAGE_REGISTRY:-registry.example.com}"
IMAGE_REPOSITORY="${IMAGE_REPOSITORY:-garmin-report}"
CHART_PATH="${CHART_PATH:-${REPO_ROOT}/helm-charts/garmin-report}"
DIST_DIR="${DIST_DIR:-${REPO_ROOT}/dist}"
RELEASE_NAME="${RELEASE_NAME:-garmin-report}"
NAMESPACE="${NAMESPACE:-garmin-report}"

# Read Chart.appVersion (used as the default image tag).
chart_app_version() {
  local version
  version="$(sed -n 's/^appVersion:[[:space:]]*"\{0,1\}\([^"]*\)"\{0,1\}[[:space:]]*$/\1/p' "${CHART_PATH}/Chart.yaml" | head -n1)"
  if [[ -z "${version}" ]]; then
    echo "error: could not read appVersion from ${CHART_PATH}/Chart.yaml" >&2
    return 1
  fi
  printf '%s\n' "${version}"
}

# Read Chart.version (Helm package version).
chart_version() {
  local version
  version="$(sed -n 's/^version:[[:space:]]*\(.*\)$/\1/p' "${CHART_PATH}/Chart.yaml" | head -n1)"
  if [[ -z "${version}" ]]; then
    echo "error: could not read version from ${CHART_PATH}/Chart.yaml" >&2
    return 1
  fi
  printf '%s\n' "${version}"
}

# Full image reference without a digest.
image_ref() {
  local tag="${1:-$(chart_app_version)}"
  printf '%s/%s:%s\n' "${IMAGE_REGISTRY}" "${IMAGE_REPOSITORY}" "${tag}"
}

# Require a command on PATH.
require_cmd() {
  local cmd="$1"
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "error: required command not found: ${cmd}" >&2
    return 1
  fi
}
