# Projecten

Een snelle centrale projectlauncher voor Linux, macOS en Windows-voorbereide terminals. De tool opent een interactief menu en verandert via Bash/Zsh-integratie de directory van de huidige shell.

## Vereisten

- Node.js 20 of hoger
- Bash (volledig ondersteund) of Zsh (ondersteund)
- npm

## Installatie

```bash
git clone <repository-url> projecten
cd projecten
npm install
npm link
projecten install
source ~/.bashrc   # of source ~/.zshrc
```

`projecten install` detecteert Bash/Zsh, voert bestaande integratieregels idempotent bij en vertelt welke configuratie is aangepast. De huidige terminal kan ook opnieuw worden gestart.

## Handmatige Bash-integratie

De eenvoudigste manier is:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

Voeg dit voor nieuwe terminals toe aan `~/.bashrc`:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

De gegenereerde variant gebruikt een Bash-keuzemenu en voert subcommands zoals `add`, `map`, `list`, `remove` en `edit` direct uit.

De gegenereerde variant staat in `shell/bash.sh` en kan ook worden geladen met:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

## Handmatige Zsh-integratie

Voeg aan `~/.zshrc` toe:

```bash
projecten() {
  local target status
  target="$(command projecten --select-path "$@")"
  status=$?
  if [ "$status" -ne 0 ]; then
    return "$status"
  fi
  if [ -n "$target" ]; then
    builtin cd -- "$target" || return $?
  fi
}
```

## Gebruik

```text
projecten                 Interactief menu
projecten add             Project toevoegen via wizard
projecten map             Huidige directory automatisch als project toevoegen
projecten list            Alle projecten tonen
projecten remove          Projectregistratie verwijderen
projecten edit            Naam, pad of metadata wijzigen
projecten search <term>   Zoeken op naam, pad, beschrijving of categorie
projecten open <naam>     Project rechtstreeks openen
projecten install         Shellintegratie installeren
projecten uninstall       Alleen shellintegratie verwijderen
projecten help            Hulp tonen
projecten version         Versie tonen
```

Bij `projecten open` en het hoofdmenu wordt het geselecteerde absolute pad via `--select-path` teruggegeven aan de shellfunctie. Alleen deze modus voert via `cd` een directorywijziging uit. Menutekst en foutmeldingen staan op stderr.

## Configuratie

Standaard:

- Linux: `$XDG_CONFIG_HOME/projecten/projects.json`, anders `~/.config/projecten/projects.json`
- macOS: `~/Library/Application Support/projecten/projects.json`
- Windows: gebruikers-AppData-map

Voor elke wijziging wordt naast het configuratiebestand een genummerde `.bak-<tijdstempel>`-backup gemaakt. JSON wordt eerst naar een tijdelijk bestand geschreven en daarna atomair hernoemd.

## Tests

```bash
npm install
npm test
```

De tests controleren opslag, dubbele paden, beschadigde JSON, paden met spaties, niet-interactieve lijsten, zuivere selectie-output en idempotente shellconfiguratie.

## Verwijderen

```bash
projecten uninstall
npm unlink -g projecten
```

Dit verwijdert de shellregels en probeert de globale npm-koppeling te verwijderen. De projectdata in `projects.json` blijft standaard behouden. Verwijder die map alleen handmatig als alle registraties definitief mogen verdwijnen. `projecten remove` verwijdert nooit een projectdirectory.

## Troubleshooting

- **`projecten` werkt, maar `cd` niet:** laad `~/.bashrc` of `~/.zshrc` opnieuw en controleer of de shellfunctie is geladen met `type projecten`. Alleen een Node-binary is niet voldoende.
- **Pad met spaties:** de shellfunctie gebruikt `builtin cd -- "$target"`; het pad hoeft niet te worden geëscaped.
- **Configuratiefout:** herstel het aangegeven JSON bestand uit de nieuwste `.bak-*`; een beschadigd bestand wordt niet stilzwijgend overschreven.
- **Oude shell:** open een nieuwe terminal en laad opnieuw het shellconfiguratiebestand.
