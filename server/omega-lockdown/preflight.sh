#!/usr/bin/env bash
# OMEGA phase 1: observation only; never arms or changes any service.
set -u
export LC_ALL=C
check() { local label="$1"; shift; if "$@" >/dev/null 2>&1; then printf '%s=PASS\n' "$label"; else printf '%s=REVIEW\n' "$label"; fi; }
printf 'OMEGA_READINESS_OBSERVATION_V1\n'
printf 'utc=%s\n' "$(date -u +%FT%TZ)"
check docker_cli command -v docker
check docker_read_access docker info --format '{{.ServerVersion}}'
check nginx_cli command -v nginx
check nginx_active systemctl is-active --quiet nginx
check nginx_config_syntax nginx -t
check cloudflared_active systemctl is-active --quiet cloudflared
check local_gateway_health curl --noproxy '*' --connect-timeout 3 --max-time 8 --fail --silent http://127.0.0.1:8081/healthz
check ssh_service_active systemctl is-active --quiet ssh
check public_web_https curl --connect-timeout 4 --max-time 10 --fail --silent --output /dev/null https://blackcellcorp.com/
check public_storage_health curl --connect-timeout 4 --max-time 10 --fail --silent --output /dev/null https://api.blackcellcorp.com/storage/v1/status
# Only aggregate counts: no container names, environment, config, addresses or logs.
if states="$(docker ps -a --format '{{.State}}' 2>/dev/null)"; then
  printf 'docker_total=%s\n' "$(printf '%s\n' "$states" | awk 'NF{n++}END{print n+0}')"
  printf 'docker_running=%s\n' "$(printf '%s\n' "$states" | awk '$0=="running"{n++}END{print n+0}')"
else
  printf 'docker_counts=UNAVAILABLE\n'
fi
printf 'independent_owner_recovery=NOT_VERIFIED\n'
printf 'server_enforcement=NOT_VERIFIED\n'
printf 'cdn_existing_token_and_cache_denial=NOT_VERIFIED\n'
printf 'database_realtime_and_job_isolation=NOT_VERIFIED\n'
printf 'backup_restore_test=NOT_VERIFIED\n'
printf 'omega_live_activation=NOT_ARMED\n'
printf 'END_OMEGA_READINESS_OBSERVATION\n'
