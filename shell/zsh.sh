# Shell-integratie voor Projecten; gegenereerd door projecten install
projecten() {
  case "${1:-}" in
    add|map|list|remove|edit|search|open|help|--help|-h|version|--version|install|uninstall)
      command projecten "$@"
      return $?
      ;;
  esac

  local target_file target status
  target_file="$(mktemp "${TMPDIR:-/tmp}/projecten-target.XXXXXX")" || return 1
  command projecten --select-path "$@" >"$target_file"
  status=$?
  if [ "$status" -ne 0 ]; then
    rm -f -- "$target_file"
    return "$status"
  fi
  IFS= read -r target <"$target_file"
  rm -f -- "$target_file"
  if [ -n "$target" ]; then
    builtin cd -- "$target" || return $?
  fi
}
