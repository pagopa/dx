#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  check-dns-delegations.sh collect-parent --zone <zone>
  check-dns-delegations.sh collect-children --zone <zone> --labels <label[,label...]>
  check-dns-delegations.sh compare --parent-json <json> --children-json <json> [--children-json <json>...]

Collect live Azure DNS delegations from the current subscription and compare
them with the name servers returned by the delegated child zones.

collect-parent and collect-children require an authenticated Azure CLI; every
subcommand requires jq. Each --children-json accepts either one child payload or
an array of child payloads.
EOF
}

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || die "$1 is required but was not found on PATH"
}

normalize_zone() {
  local zone
  zone="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"
  while [[ "$zone" == *. ]]; do
    zone="${zone%.}"
  done

  [[ -n "$zone" ]] || die "--zone must not be empty"
  [[ "$zone" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] \
    || die "Invalid DNS zone name: $1"

  printf '%s' "$zone"
}

validate_label() {
  local label="$1"
  [[ -n "$label" ]] || die "Empty child DNS label in --labels"
  [[ "$label" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$ ]] \
    || die "Invalid child DNS label: $label"
}

collect_parent() {
  local zone=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --zone)
        [[ $# -ge 2 ]] || die "--zone requires a value"
        zone="$2"
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        die "Unknown argument for collect-parent: $1"
        ;;
    esac
  done

  [[ -n "$zone" ]] || die "collect-parent requires --zone"
  zone="$(normalize_zone "$zone")"
  require_command az
  require_command jq

  local zones count resource_group records
  zones="$(az network dns zone list -o json)"
  printf '%s' "$zones" | jq -e 'type == "array"' >/dev/null \
    || die "az network dns zone list did not return a JSON array"

  count="$(printf '%s' "$zones" | jq --arg zone "$zone" \
    '[.[] | select(((.name // "") | ascii_downcase) == $zone)] | length')"
  case "$count" in
    0) die "DNS zone '$zone' was not found in the current subscription" ;;
    1) ;;
    *) die "More than one DNS zone named '$zone' was found in the current subscription" ;;
  esac

  resource_group="$(printf '%s' "$zones" | jq -r --arg zone "$zone" \
    '[.[] | select(((.name // "") | ascii_downcase) == $zone)][0].resourceGroup // empty')"
  [[ -n "$resource_group" ]] || die "DNS zone '$zone' has no resource group in az output"

  records="$(az network dns record-set ns list --zone-name "$zone" --resource-group "$resource_group" -o json)"
  printf '%s' "$records" | jq -e 'type == "array"' >/dev/null \
    || die "az network dns record-set ns list did not return a JSON array"

  printf '%s' "$records" | jq -cS --arg zone "$zone" '
    def clean_ns:
      if type != "array" then
        error("NSRecords must be an array")
      else
        .
      end
      | map(
          (if type == "object" then
            (.nsdname // .NSRecord // empty)
          else
            .
          end)
          | if type == "string" then
              ascii_downcase | sub("\\.+$"; "")
            else
              error("NSRecords entry must contain a string nsdname")
            end
        )
      | map(select(length > 0))
      | unique;

    reduce .[] as $record_set ({};
      (($record_set.name // "") | ascii_downcase) as $name
      | if $name == "" or $name == "@" then
          .
        else
          .[$name] = (($record_set.NSRecords // $record_set.nsRecords // []) | clean_ns)
        end
    )
    | {zone: $zone, delegations: .}
  '
}

collect_children() {
  local zone="" labels=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --zone)
        [[ $# -ge 2 ]] || die "--zone requires a value"
        zone="$2"
        shift 2
        ;;
      --labels)
        [[ $# -ge 2 ]] || die "--labels requires a value"
        labels="$2"
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        die "Unknown argument for collect-children: $1"
        ;;
    esac
  done

  [[ -n "$zone" ]] || die "collect-children requires --zone"
  [[ -n "$labels" ]] || die "collect-children requires --labels"
  zone="$(normalize_zone "$zone")"
  require_command az
  require_command jq

  local zones result label child_zone count entry
  local -a label_list
  local IFS=','

  read -r -a label_list <<< "$labels"
  [[ ${#label_list[@]} -gt 0 ]] || die "--labels must contain at least one label"

  zones="$(az network dns zone list -o json)"
  printf '%s' "$zones" | jq -e 'type == "array"' >/dev/null \
    || die "az network dns zone list did not return a JSON array"

  result="$(jq -nc --arg zone "$zone" '{zone: $zone, children: {}}')"

  for label in "${label_list[@]}"; do
    validate_label "$label"
    child_zone="${label}.${zone}"
    count="$(printf '%s' "$zones" | jq --arg name "$child_zone" \
      '[.[] | select(((.name // "") | ascii_downcase) == $name)] | length')"

    case "$count" in
      0)
        entry="$(jq -nc --arg zone "$child_zone" '{zone: $zone, exists: false, nameServers: []}')"
        ;;
      1)
        entry="$(printf '%s' "$zones" | jq -c --arg name "$child_zone" '
          [.[] | select(((.name // "") | ascii_downcase) == $name)][0]
          | (.nameServers // .NameServers) as $ns
          | if ($ns | type) != "array" then
              error("nameServers must be an array for \($name)")
            else
              {
                zone: $name,
                exists: true,
                nameServers: (
                  $ns
                  | map(
                      if type == "string" then
                        ascii_downcase | sub("\\.+$"; "")
                      else
                        error("nameServers entry must be a string for \($name)")
                      end
                    )
                  | map(select(length > 0))
                  | unique
                )
              }
            end
        ')"
        ;;
      *)
        die "More than one DNS zone named '$child_zone' was found in the current subscription"
        ;;
    esac

    result="$(printf '%s' "$result" | jq -c --arg label "$label" --argjson entry "$entry" \
      '.children[$label] = $entry')"
  done

  printf '%s' "$result" | jq -cS .
}

compare_delegations() {
  local parent_json="" child_json report
  local -a child_payloads=()

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --parent-json)
        [[ $# -ge 2 ]] || die "--parent-json requires a value"
        [[ -z "$parent_json" ]] || die "--parent-json may only be specified once"
        parent_json="$2"
        shift 2
        ;;
      --children-json)
        [[ $# -ge 2 ]] || die "--children-json requires a value"
        child_payloads+=("$2")
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        die "Unknown argument for compare: $1"
        ;;
    esac
  done

  [[ -n "$parent_json" ]] || die "compare requires --parent-json"
  [[ ${#child_payloads[@]} -gt 0 ]] || die "compare requires at least one --children-json"
  require_command jq

  local children_array='[]'
  for child_json in "${child_payloads[@]}"; do
    printf '%s' "$child_json" | jq -e . >/dev/null 2>&1 \
      || die "Invalid JSON passed to --children-json"
    children_array="$(printf '%s' "$children_array" | jq -c --argjson child "$child_json" '
      if ($child | type) == "array" then . + $child else . + [$child] end
    ')"
  done
  printf '%s' "$parent_json" | jq -e . >/dev/null 2>&1 \
    || die "Invalid JSON passed to --parent-json"

  if ! report="$(jq -n --argjson parent "$parent_json" --argjson children "$children_array" '
    def clean_ns:
      if type != "array" then
        error("nameServers must be an array")
      else
        .
      end
      | map(
          if type == "string" then
            ascii_downcase | sub("\\.+$"; "")
          else
            error("nameServers entry must be a string")
          end
        )
      | map(select(length > 0))
      | unique;

    $parent as $p
    | if ($p | type) != "object" or ($p.zone | type) != "string" or ($p.delegations | type) != "object" then
        error("invalid parent delegation payload")
      else
        .
      end
    | (reduce ($p.delegations | to_entries[]) as $delegation ({};
        if ($delegation.key | length) == 0 or $delegation.key == "@" then
          .
        else
          .[$delegation.key] = ($delegation.value | clean_ns)
        end
      )) as $parent_delegations
    | (reduce $children[] as $child ({children: {}};
        if ($child | type) != "object" or ($child.zone | type) != "string" or ($child.children | type) != "object" then
          error("invalid child delegation payload")
        elif $child.zone != $p.zone then
          error("child payload zone \($child.zone) does not match parent zone \($p.zone)")
        else
          reduce ($child.children | to_entries[]) as $child_entry (.;
            if .children | has($child_entry.key) then
              error("duplicate child data for \($child_entry.key)")
            else
              .children[$child_entry.key] = $child_entry.value
            end
          )
        end
      )) as $collected
    | ($collected.children) as $children_map
    | ([ $children_map | to_entries[] as $e
         | $e.key as $label
         | $e.value as $child
         | if ($child | type) != "object" or ($child.exists | type) != "boolean" then
             error("invalid child entry for \($label)")
           else
             .
           end
         | (($child.zone // "\($label).\($p.zone)") | ascii_downcase | sub("\\.+$"; "")) as $child_zone
         | if ($child.exists | not) then
             {status: "error", kind: "missing-child", label: $label, zone: $child_zone}
           elif ($parent_delegations | has($label) | not) then
             {status: "error", kind: "missing-delegation", label: $label, zone: $child_zone,
              child_ns: ($child.nameServers | clean_ns)}
           else
             ($child.nameServers | clean_ns) as $child_ns
             | $parent_delegations[$label] as $parent_ns
             | if ($child_ns | length) == 0 then
                 error("child zone \($child_zone) returned no name servers")
               elif ($parent_ns | length) == 0 then
                 {status: "error", kind: "empty-parent", label: $label, zone: $child_zone,
                  parent_ns: $parent_ns, child_ns: $child_ns}
               elif $parent_ns == $child_ns then
                 {status: "ok", label: $label, zone: $child_zone, nameServers: $child_ns}
               else
                 {status: "error", kind: "mismatch", label: $label, zone: $child_zone,
                  parent_ns: $parent_ns, child_ns: $child_ns}
               end
           end
       ]) as $checked
    | ([ $parent_delegations | to_entries[] as $delegation
         | select($children_map | has($delegation.key) | not)
         | {status: "error", kind: "unknown-delegation", label: $delegation.key,
            zone: "\($delegation.key).\($p.zone)", parent_ns: $delegation.value}
       ]) as $unknown
    | ($checked + $unknown) as $results
    | {
        parentZone: $p.zone,
        ok: (if ($results | length) == 0 then false else all($results[]; .status == "ok") end),
        results: $results
      }
  ' 2>&1)"; then
    die "$report"
  fi

  if printf '%s' "$report" | jq -e '.ok == true' >/dev/null; then
    local count
    printf '%s' "$report" | jq -r '.results[] | "OK \(.zone): \(.nameServers | join(", "))"'
    count="$(printf '%s' "$report" | jq '.results | length')"
    printf 'OK: %s DNS delegation(s) match their child zone name servers\n' "$count"
    return 0
  fi

  printf '%s' "$report" | jq -r '
    . as $report
    | $report.results[]
    | select(.status == "error")
    | if .kind == "missing-child" then
        "ERROR \(.zone): child DNS zone was not found in its subscription"
      elif .kind == "missing-delegation" then
        "ERROR \(.zone): child DNS zone exists but is not delegated by \($report.parentZone)\n  child NS:  \(.child_ns | join(", "))"
      elif .kind == "empty-parent" then
        "ERROR \(.zone): parent delegation has no name servers\n  parent NS: []\n  child NS:  \(.child_ns | join(", "))"
      elif .kind == "mismatch" then
        "ERROR \(.zone): parent delegation does not match child zone name servers\n  parent NS: \(.parent_ns | join(", "))\n  child NS:  \(.child_ns | join(", "))"
      else
        "ERROR \(.zone): delegated by \($report.parentZone) but no child zone was checked for this delegation\n  parent NS: \(.parent_ns | join(", "))"
      end
  ' >&2
  return 1
}

main() {
  [[ $# -ge 1 ]] || {
    usage >&2
    exit 2
  }

  local command="$1"
  shift

  case "$command" in
    collect-parent)
      collect_parent "$@"
      ;;
    collect-children)
      collect_children "$@"
      ;;
    compare)
      compare_delegations "$@"
      ;;
    -h|--help|help)
      usage
      ;;
    *)
      die "Unknown command: $command"
      ;;
  esac
}

main "$@"
