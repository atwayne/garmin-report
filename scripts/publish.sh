#!/usr/bin/env bash
# Publish the container image and packaged Helm chart to the configured registry.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--tag TAG] [--chart-tgz PATH] [--no-image] [--no-chart]

Push the docker image and Helm chart (OCI) to the registry.

Options:
  --tag TAG         Image tag (default: Chart.appVersion)
  --chart-tgz PATH  Packaged chart .tgz (default: dist/garmin-report-<chart-version>.tgz)
  --no-image        Skip docker push
  --no-chart        Skip helm push
  -h, --help        Show this help

Environment:
  IMAGE_REGISTRY    Registry host (default: registry.example.com) — replace before use
  IMAGE_REPOSITORY  Image/chart repository name (default: garmin-report)
  CHART_PATH        Path to the chart (default: helm-charts/garmin-report)
  DIST_DIR          Directory with packaged charts (default: dist/)
EOF
}

TAG=""
CHART_TGZ=""
PUSH_IMAGE=1
PUSH_CHART=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tag)
      TAG="${2:?error: --tag requires a value}"
      shift 2
      ;;
    --chart-tgz)
      CHART_TGZ="${2:?error: --chart-tgz requires a value}"
      shift 2
      ;;
    --no-image)
      PUSH_IMAGE=0
      shift
      ;;
    --no-chart)
      PUSH_CHART=0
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
OCI_REF="oci://${IMAGE_REGISTRY}/${IMAGE_REPOSITORY}"

if [[ "${IMAGE_REGISTRY}" == "registry.example.com" ]]; then
  echo "warning: IMAGE_REGISTRY is still the placeholder registry.example.com" >&2
fi

if [[ "${PUSH_IMAGE}" -eq 1 ]]; then
  require_cmd docker
  echo "Pushing image ${IMAGE}"
  docker push "${IMAGE}"
fi

if [[ "${PUSH_CHART}" -eq 1 ]]; then
  require_cmd helm
  if [[ -z "${CHART_TGZ}" ]]; then
    CHART_TGZ="${DIST_DIR}/garmin-report-$(chart_version).tgz"
  fi
  if [[ ! -f "${CHART_TGZ}" ]]; then
    echo "error: packaged chart not found: ${CHART_TGZ}" >&2
    echo "hint: run scripts/build.sh first" >&2
    exit 1
  fi
  echo "Pushing chart ${CHART_TGZ} to ${OCI_REF}"
  helm push "${CHART_TGZ}" "${OCI_REF}"
fi

echo "Publish complete."
