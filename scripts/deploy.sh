#!/usr/bin/env bash
# Install or upgrade the garmin-report Helm release in a Kubernetes cluster.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") [--values FILE] [--set key=value]... [--dry-run] [--atomic]

helm upgrade --install the garmin-report chart.

Options:
  --values FILE     Extra Helm values file (repeatable)
  --set key=value   Extra --set flag (repeatable)
  --version VER     Install a specific chart version from the OCI registry
  --from-oci        Pull chart from oci://\$IMAGE_REGISTRY/\$IMAGE_REPOSITORY
  --dry-run         Pass --dry-run=client to helm (may still need cluster access)
  --atomic          Pass --atomic to helm
  -h, --help        Show this help

Environment:
  IMAGE_REGISTRY    Registry host (default: registry.example.com)
  IMAGE_REPOSITORY  Repository name (default: garmin-report)
  CHART_PATH        Local chart path when not using --from-oci
  RELEASE_NAME      Helm release name (default: garmin-report)
  NAMESPACE         Kubernetes namespace (default: garmin-report)
EOF
}

VALUES_ARGS=()
SET_ARGS=()
HELM_EXTRA=()
FROM_OCI=0
CHART_VERSION=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --values)
      VALUES_ARGS+=(--values "${2:?error: --values requires a file}")
      shift 2
      ;;
    --set)
      SET_ARGS+=(--set "${2:?error: --set requires key=value}")
      shift 2
      ;;
    --version)
      CHART_VERSION="${2:?error: --version requires a value}"
      shift 2
      ;;
    --from-oci)
      FROM_OCI=1
      shift
      ;;
    --dry-run)
      # Client-side render only — does not require a reachable API server
      HELM_EXTRA+=(--dry-run=client)
      shift
      ;;
    --atomic)
      HELM_EXTRA+=(--atomic)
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

require_cmd helm
require_cmd kubectl

CHART_REF="${CHART_PATH}"
VERSION_ARGS=()
if [[ "${FROM_OCI}" -eq 1 ]]; then
  CHART_REF="oci://${IMAGE_REGISTRY}/${IMAGE_REPOSITORY}/garmin-report"
  if [[ -n "${CHART_VERSION}" ]]; then
    VERSION_ARGS+=(--version "${CHART_VERSION}")
  fi
elif [[ -n "${CHART_VERSION}" ]]; then
  echo "error: --version is only valid with --from-oci" >&2
  exit 1
fi

# Point the Deployment at the same registry/repo the release scripts use
SET_ARGS+=(
  --set "image.registry=${IMAGE_REGISTRY}"
  --set "image.repository=${IMAGE_REPOSITORY}"
)

echo "Deploying release ${RELEASE_NAME} into namespace ${NAMESPACE}"
echo "  chart: ${CHART_REF}"

helm upgrade --install "${RELEASE_NAME}" "${CHART_REF}" \
  --namespace "${NAMESPACE}" \
  --create-namespace \
  "${VERSION_ARGS[@]}" \
  "${VALUES_ARGS[@]}" \
  "${SET_ARGS[@]}" \
  "${HELM_EXTRA[@]}"

echo "Deploy complete. Check status with:"
echo "  kubectl -n ${NAMESPACE} get pods,svc,pvc -l app.kubernetes.io/instance=${RELEASE_NAME}"
