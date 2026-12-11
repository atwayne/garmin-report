#!/usr/bin/env bash
# Build the app container image and package the Helm chart into dist/.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--tag TAG] [--no-image] [--no-chart]

Build/package the garmin-report image and Helm chart.

Options:
  --tag TAG     Image tag (default: Chart.appVersion)
  --no-image    Skip docker build
  --no-chart    Skip helm package
  -h, --help    Show this help

Environment:
  IMAGE_REGISTRY    Registry host (default: registry.example.com)
  IMAGE_REPOSITORY  Image/chart repository name (default: garmin-report)
  CHART_PATH        Path to the chart (default: helm-charts/garmin-report)
  DIST_DIR          Output directory for packaged charts (default: dist/)
EOF
}

TAG=""
BUILD_IMAGE=1
PACKAGE_CHART=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tag)
      TAG="${2:?error: --tag requires a value}"
      shift 2
      ;;
    --no-image)
      BUILD_IMAGE=0
      shift
      ;;
    --no-chart)
      PACKAGE_CHART=0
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

if [[ -z "${TAG}" ]]; then
  TAG="$(chart_app_version)"
fi

IMAGE="$(image_ref "${TAG}")"

if [[ "${BUILD_IMAGE}" -eq 1 ]]; then
  require_cmd docker
  echo "Building image ${IMAGE}"
  docker build -t "${IMAGE}" "${REPO_ROOT}"
fi

if [[ "${PACKAGE_CHART}" -eq 1 ]]; then
  require_cmd helm
  mkdir -p "${DIST_DIR}"
  echo "Packaging chart from ${CHART_PATH} into ${DIST_DIR}"
  helm package "${CHART_PATH}" --destination "${DIST_DIR}"
fi

echo "Build complete."
if [[ "${BUILD_IMAGE}" -eq 1 ]]; then
  echo "  image: ${IMAGE}"
fi
if [[ "${PACKAGE_CHART}" -eq 1 ]]; then
  echo "  chart: ${DIST_DIR}/garmin-report-$(chart_version).tgz"
fi
