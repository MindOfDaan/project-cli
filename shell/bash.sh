# Shell-integratie voor Projecten; gegenereerd door projecten install
projecten() {
  case "${1:-}" in
    add|map|list|remove|edit|search|open|help|--help|-h|version|--version|install|uninstall)
      command projecten "$@"
      return $?
      ;;
  esac

  local line name path choice selected_index
  local -a names paths
  while IFS=$'\t' read -r name path; do
    [ -n "$name" ] && [ -n "$path" ] || continue
    names+=("$name  $path")
    paths+=("$path")
  done < <(command projecten --list-menu-lines)

  if [ "${#names[@]}" -eq 0 ]; then
    printf 'Geen projecten opgeslagen. Gebruik: projecten add\n' >&2
    return 0
  fi

  printf '\nPROJECTEN\nKies een project om te openen\n\n'
  PS3=$'Kies nummer en druk Enter (of Ctrl+C om af te sluiten): '
  select choice in "${names[@]}"; do
    if [ -n "$choice" ]; then
      selected_index=$((REPLY - 1))
      if [ "$selected_index" -ge 0 ] && [ "$selected_index" -lt "${#paths[@]}" ]; then
        builtin cd -- "${paths[$selected_index]}" || return $?
        return 0
      fi
    fi
    [ -n "$REPLY" ] && printf 'Ongeldige keuze.\n' >&2
  done
}
