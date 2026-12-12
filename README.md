# Projecten

Een snelle centrale projectlauncher voor Linux en macOS-terminals. De tool opent een interactief menu en verandert via Bash/Zsh-integratie de directory van de huidige shell. Windows-configuratieopslag is voorbereid, maar een PowerShell-integratie is niet beschikbaar.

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

`projecten install` detecteert Bash/Zsh, vervangt bestaande integratieregels idempotent en maakt een backup van het shellconfiguratiebestand. Onbekende shells worden niet stilzwijgend als Bash behandeld. De huidige terminal kan ook opnieuw worden gestart.

## Handmatige Bash-integratie

De eenvoudigste manier is:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

Voeg dit voor nieuwe terminals toe aan `~/.bashrc`:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

De gegenereerde variant laat voor het hoofdmenu en `open` de CLI een project selecteren, voert daarna `cd` uit in de huidige Bash-shell en voert subcommands direct uit. Het interactieve menu ondersteunt typen om te filteren, `*` om een favoriet aan/uit te zetten en toont categorie, beschrijving en recent gebruik. Favorieten en recent geopende projecten staan bovenaan. Kleuren worden automatisch uitgeschakeld met `NO_COLOR` of `TERM=dumb`.

De gegenereerde variant staat in `shell/bash.sh` en kan ook worden geladen met:

```bash
. /pad/naar/project-cli/shell/bash.sh
```

## Handmatige Zsh-integratie

Laad het meegeleverde script vanuit `~/.zshrc`:

```bash
. /pad/naar/project-cli/shell/zsh.sh
```

## Gebruik

```text
projecten                 Interactief menu
projecten menu            Hoofdmenu met alle functies
projecten add             Project toevoegen via wizard
projecten map             Huidige directory automatisch als project toevoegen
projecten favorite <naam> Favoriet aan/uit zetten
projecten recent          Recent geopende projecten tonen
projecten list            Alle projecten tonen
projecten remove          Projectregistratie verwijderen
projecten edit            Naam, pad of metadata wijzigen
projecten search <term>   Zoeken op naam, pad, beschrijving of categorie
projecten open <naam>     Project rechtstreeks openen
  projecten install         Shellintegratie installeren
projecten uninstall       Alleen shellintegratie verwijderen
projecten doctor          Installatie, configuratie en projectpaden controleren
projecten update          Controleren en bijwerken vanaf GitHub
projecten help            Hulp tonen
projecten version         Versie tonen
```

Bij het snelle menu en `projecten open` wordt het geselecteerde pad met een NUL-afscheiding via `--select-path` aan de shellfunctie teruggegeven. Het hoofdmenu gebruikt een apart file descriptor voor het pad, zodat interactieve prompts de selectie niet kunnen vervuilen. Alleen na een succesvolle selectie voert de huidige shell `cd` uit; annuleren of een fout verandert de directory niet. De laatste opening wordt lokaal opgeslagen, zodat het menu recente projecten kan sorteren.

In het interactieve menu kun je direct typen om op projectnaam, pad, categorie of beschrijving te filteren. Gebruik `Backspace` om de zoekterm aan te passen, `↑`/`↓` om te navigeren, `Enter` om te openen, `*` om de geselecteerde favoriet te markeren en `Esc` om af te sluiten. De snelste manier om een favoriet te beheren zonder menu is `projecten favorite <naam>`.

`projecten menu` opent een centraal menu met alle projectbeheerfuncties, diagnose en installatie-/updateacties. Kies **Project openen** om vanuit dit menu een map te selecteren; de shell springt daarna naar die map. `projecten` zonder subcommand blijft het snelle projectkeuzemenu.

`projecten doctor` controleert de Node.js-versie, de configuratie, geregistreerde projectmappen en de shellintegratie. Een ontbrekende projectmap wordt gemeld, maar niet automatisch uit de registratie verwijderd.

## Updates

De geïnstalleerde versie staat in `package.json`. Bij interactief CLI-gebruik controleert Projecten maximaal eens per 24 uur de `master`-branch op GitHub; een netwerkfout blokkeert de CLI niet. Wanneer een nieuwere versie beschikbaar is, verschijnt een melding. Voer `projecten update` uit om de versie direct te controleren en na bevestiging met `git pull --ff-only` en `npm install` bij te werken.

Updates werken alleen vanuit een Git-checkout met remote `origin` en branch `master`. De updater weigert lokale wijzigingen zodat ze niet worden overschreven. Beheer je versie door `package.json` bij een release te verhogen en die wijziging naar GitHub `master` te pushen. Een update installeert uitvoerbare code; gebruik dit alleen met de vertrouwde officiële repository.

## Configuratie

Standaard:

- Linux: `$XDG_CONFIG_HOME/projecten/projects.json`, anders `~/.config/projecten/projects.json`
- macOS: `~/Library/Application Support/projecten/projects.json`
- Windows: gebruikers-AppData-map

Voor elke wijziging wordt naast het configuratiebestand een `.bak-<tijdstempel>-<proces-id>`-backup gemaakt. JSON wordt eerst naar een tijdelijk bestand geschreven en daarna atomair hernoemd. Mutaties gebruiken een lockbestand zodat gelijktijdige CLI-wijzigingen niet stilzwijgend elkaars gegevens overschrijven.

## Tests

```bash
npm install
npm test
```

De tests controleren opslag, dubbele namen en paden, beschadigde JSON, paden met spaties en symlinks, niet-interactieve opdrachten, selectie-output, shellconfiguratie en directorywissels vanuit een echte Bash-sessie.

## Verwijderen

```bash
projecten uninstall
npm unlink -g projecten
```

Dit verwijdert de shellregels en probeert de globale npm-koppeling te verwijderen. De projectdata in `projects.json` blijft standaard behouden. Verwijder die map alleen handmatig als alle registraties definitief mogen verdwijnen. `projecten remove` verwijdert nooit een projectdirectory.

## Troubleshooting

- **`projecten` werkt, maar `cd` niet:** laad `~/.bashrc` of `~/.zshrc` opnieuw en controleer of de shellfunctie is geladen met `type projecten`. Alleen een Node-binary is niet voldoende.
- **Pad met spaties of tabs:** de shellfunctie gebruikt NUL-afgescheiden selectie-output en `builtin cd -- "$target"`; het pad hoeft niet te worden geescaped.
- **Configuratiefout:** herstel het aangegeven JSON bestand uit de nieuwste `.bak-*`; een beschadigd bestand wordt niet stilzwijgend overschreven.
- **Oude shell:** open een nieuwe terminal en laad opnieuw het shellconfiguratiebestand.
