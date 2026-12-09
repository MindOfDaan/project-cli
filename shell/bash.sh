# Shell-integratie voor Projecten; gegenereerd door projecten install
projecten() {
  case "${1:-}" in
    open)
      shift
      local target status target_file
      target_file="$(mktemp "${TMPDIR:-/tmp}/projecten-target.XXXXXX")" || return 1
      if command projecten open "$@" --select-path >"$target_file"; then status=0; else status=$?; fi
      if [ "$status" -ne 0 ]; then rm -f -- "$target_file"; return "$status"; fi
      IFS= read -r -d '' target <"$target_file"
      rm -f -- "$target_file"
      if [ -n "$target" ]; then builtin cd -- "$target"; else return 0; fi
      return $?
      ;;
    add|map|list|remove|edit|search|help|--help|-h|version|--version|install|uninstall|update)
      command projecten "$@"
      return $?
      ;;
  esac

  local target status target_file
  target_file="$(mktemp "${TMPDIR:-/tmp}/projecten-target.XXXXXX")" || return 1
  if command projecten --select-path "$@" >"$target_file"; then status=0; else status=$?; fi
  if [ "$status" -ne 0 ]; then rm -f -- "$target_file"; return "$status"; fi
  IFS= read -r -d '' target <"$target_file"
  rm -f -- "$target_file"
  if [ -n "$target" ]; then builtin cd -- "$target"; else return 0; fi
}
