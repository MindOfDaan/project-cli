# PROJECT.md --- Projecten CLI

## 1. Projectoverzicht

**Projectnaam:** Projecten\
**Type:** Node.js CLI-tool\
**Doel:** Een centrale, snelle project launcher waarmee je vanuit iedere
map in de terminal een overzicht opent van al je opgeslagen projecten.
Selecteer een project en de terminal gaat direct naar de bijbehorende
directory.

De tool moet prettig werken op een Linux VPS, maar waar redelijk
mogelijk ook op macOS en Windows (PowerShell) voorbereid zijn. De
primaire doelgroep is een gebruiker die veel projecten op één of
meerdere servers beheert.

### Kernfunctionaliteit

-   `projecten` opent een interactief CLI-menu met alle geregistreerde
    projecten.
-   Selecteer een project met de pijltjestoetsen en bevestig met Enter.
-   Na selectie verandert de huidige terminaldirectory automatisch naar
    de projectmap.
-   `projecten add` opent een interactieve wizard om een project toe te
    voegen.
-   Projectgegevens worden centraal opgeslagen en blijven beschikbaar na
    opnieuw inloggen of herstarten.
-   De tool moet vanuit iedere willekeurige directory beschikbaar zijn.

## 2. Belangrijk technisch uitgangspunt: directory wijzigen

Een normaal gestart Node.js-childproces kan de huidige directory van de
shell waarin het gestart is niet wijzigen. Alleen `process.chdir()` in
het Node.js-proces is daarvoor niet voldoende: die wijziging verdwijnt
zodra het proces eindigt.

**Verplichte oplossing:** maak een shell-integratie die een shellfunctie
met de naam `projecten` definieert. Die functie start de Node.js CLI,
ontvangt het geselecteerde absolute pad en voert vervolgens in de
huidige shell `cd` uit.

Bijvoorbeeld conceptueel voor Bash/Zsh:

``` bash
projecten() {
  local target
  target="$(node /opt/projecten-cli/bin/projecten.js "$@")"
  local status=$?

  if [ "$status" -eq 0 ] && [ -n "$target" ]; then
    cd "$target" || return
  else
    return "$status"
  fi
}
```

Dit is alleen een illustratie. Bouw de definitieve integratie zorgvuldig
zodat: - normale menutekst op stderr wordt getoond en alleen het gekozen
pad via stdout wordt teruggegeven; - annuleren of afsluiten geen
directorywijziging veroorzaakt; - foutcodes correct worden
doorgegeven; - paden met spaties en speciale tekens veilig werken; - het
pad niet via `eval` of onveilige shell-code wordt uitgevoerd; -
`projecten add`, `projecten list` en andere subcommands niet onbedoeld
een `cd` uitvoeren.

Gebruik bij voorkeur een aparte interne CLI-modus, bijvoorbeeld
`--select-path`, die uitsluitend het gekozen pad op stdout print. De
shellfunctie mag alleen bij een geslaagde selectie naar dat pad gaan.

Ondersteun minimaal **Bash**. Ondersteun daarnaast Zsh waar mogelijk.
Detecteer de shell tijdens installatie en geef duidelijke instructies
als automatische configuratie niet mogelijk is. Maak de shell-integratie
idempotent: herhaald uitvoeren van de installer mag geen dubbele regels
toevoegen.

## 3. Gebruikerservaring en commands

### 3.1 `projecten`

Opent een interactief menu. Voorbeeld:

``` text
╭────────────────────────────────────────────╮
│              PROJECTEN                     │
│       Kies een project om te openen        │
╰────────────────────────────────────────────╯

  > MindAdmin       /srv/apps/MindAdmin
    MindMonitor     /srv/apps/MindMonitor
    MindCMS         /srv/apps/MindCMS
    MindPesten      /srv/apps/games/MindPesten
    MOTD            /srv/apps/MOTD

  ↑/↓ Navigeren   Enter Openen   Esc Afsluiten
```

Vereisten: - Pijltje omhoog/omlaag om door projecten te navigeren. -
Enter selecteert het huidige project. - Escape sluit het menu zonder
iets te wijzigen. - Toon projectnaam en directory. - Maak het menu
overzichtelijk, ook bij veel projecten. - Lange namen en paden moeten
netjes worden afgekapt of op een tweede regel worden getoond. - Als er
geen projecten zijn opgeslagen, toon een vriendelijke lege status met de
opdracht `projecten add`. - Optioneel: laat typen zoeken/filteren op
projectnaam en pad. - Toon een duidelijke melding als een opgeslagen
directory niet meer bestaat. Bied aan om het project te verwijderen of
over te slaan; wijzig niet automatisch de registratie.

### 3.2 `projecten add`

Opent een interactieve wizard om een project toe te voegen.

De wizard vraagt minimaal: 1. **Projectnaam** --- verplichte, herkenbare
naam. 2. **Projectpad** --- absoluut pad of relatief pad vanaf de
huidige directory. 3. **Beschrijving** --- optioneel. 4.
**Categorie/groep** --- optioneel, bijvoorbeeld Web, Dashboard, Game,
Tools of Overig.

Voor het projectpad: - Bied aan om standaard de huidige directory
(`process.cwd()`) te gebruiken. - Ondersteun handmatig invoeren en
padvalidatie. - Normaliseer het pad naar een absoluut pad. - Controleer
dat de directory bestaat en daadwerkelijk een directory is. - Accepteer
paden met spaties. - Vraag bevestiging voordat een project wordt
opgeslagen. - Voorkom dubbele registraties op basis van hetzelfde
genormaliseerde pad. - Waarschuw bij een dubbele projectnaam en vraag of
de gebruiker een andere naam wil kiezen.

Voorbeeld:

``` text
$ projecten add

╭──────────── PROJECT TOEVOEGEN ────────────╮

Projectnaam: MindAdmin
Projectpad: /srv/apps/MindAdmin
Beschrijving (optioneel): Server admin dashboard
Categorie (optioneel): Dashboard

Project controleren:
  Naam:        MindAdmin
  Pad:         /srv/apps/MindAdmin
  Categorie:   Dashboard

Project toevoegen? (J/n)
Project succesvol toegevoegd!
```

### 3.3 Overige commands

Implementeer naast de verplichte commands ook:

  -----------------------------------------------------------------------
  Command                             Functie
  ----------------------------------- -----------------------------------
  `projecten`                         Open interactief keuzemenu

  `projecten menu`                    Open het hoofdmenu met alle functies

  `projecten add`                     Open wizard om project toe te
                                      voegen

  `projecten favorite <naam>`         Zet de favorietstatus van een
                                      project aan of uit

  `projecten recent`                  Toon recent geopende projecten

  `projecten list`                    Toon alle projecten als tekstlijst

  `projecten remove`                  Open menu om een projectregistratie
                                      te verwijderen

  `projecten edit`                    Selecteer een project en wijzig
                                      naam, pad of metadata

  `projecten search <term>`           Zoek projecten op naam, pad of
                                      beschrijving

  `projecten doctor`                  Controleer installatie,
                                      configuratie, paden en shellintegratie

  `projecten help`                    Toon help en beschikbare commands

  `projecten version`                 Toon de geïnstalleerde versie
  -----------------------------------------------------------------------

`remove` verwijdert uitsluitend de registratie uit de
Projecten-configuratie. **Verwijder nooit de daadwerkelijke
projectdirectory of bestanden.**

Voeg eventueel `projecten open <naam>` toe om een project rechtstreeks
te selecteren. Dit moet eveneens via de shell-integratie de directory
van de huidige shell wijzigen.

## 4. Dataopslag

Sla projecten op in een JSON-configuratiebestand in de
gebruikersdirectory, bijvoorbeeld:

``` text
~/.config/projecten/projects.json
```

Gebruik op Linux de XDG-configuratieconventie (`$XDG_CONFIG_HOME`
wanneer ingesteld, anders `~/.config`). Gebruik op andere
besturingssystemen een passende gebruikersconfiguratiemap.

Voorbeeldstructuur:

``` json
{
  "version": 1,
  "projects": [
    {
      "id": "a-unique-id",
      "name": "MindAdmin",
      "path": "/srv/apps/MindAdmin",
      "description": "Server admin dashboard",
      "category": "Dashboard",
      "favorite": false,
      "lastOpenedAt": "2026-12-08T00:00:00.000Z",
      "createdAt": "2026-12-08T00:00:00.000Z",
      "updatedAt": "2026-12-08T00:00:00.000Z"
    }
  ]
}
```

Vereisten: - Gebruik unieke ID's per project. - Schrijf JSON veilig weg;
voorkom dat een onderbroken schrijfactie het bestand corrumpeert
(bijvoorbeeld schrijven naar een tijdelijk bestand en daarna atomair
hernoemen). - Maak de configuratiemap automatisch aan. - Valideer de
configuratie bij het opstarten. - Geef een begrijpelijke foutmelding bij
ongeldige JSON en maak niet stilzwijgend een lege configuratie die
bestaande gegevens overschrijft. - Bewaar onbekende toekomstige velden
waar mogelijk, zodat een oudere versie niet onnodig metadata
verwijdert. - Voorzie een eenvoudige backup voordat een bestaande
configuratie wordt aangepast.

## 5. CLI-ontwerp

### Visuele stijl

Maak een moderne, nette terminalinterface: - Donkere
terminalvriendelijke uitstraling. - Subtiele kleuren, bij voorkeur
blauw/cyaan met een gele accentkleur. - Duidelijke kaders, titels en
statusmeldingen. - Geen overdadige ASCII-art of onnodige animaties. -
Goede leesbaarheid op een mobiel SSH-scherm en in smalle terminals. -
Gebruik kleur alleen als de terminal dit ondersteunt; respecteer
`NO_COLOR`. - Houd rekening met terminals zonder interactieve TTY.

### Interactie

Gebruik een betrouwbare Node.js CLI/TUI-aanpak. Kies een kleine, goed
onderhouden dependencyset. Een interactieve promptbibliotheek zoals
`@inquirer/prompts` is toegestaan, of bouw een eenvoudige eigen
interface als dat aantoonbaar stabieler is.

-   Geen invoer die alleen met een desktoptoetsenbord bruikbaar is.
-   Escape en Ctrl+C moeten netjes afsluiten.
-   Toon begrijpelijke foutmeldingen en herstel waar mogelijk.
-   Bij niet-interactieve uitvoer (`projecten list`) moet de tool gewoon
    werken zonder TTY.

## 6. Shell-integratie en installatie

Maak een installatie- en verwijderproces.

### Installatie

Voorzie bijvoorbeeld:

``` bash
git clone <repository-url>
cd projecten
npm install
npm link
projecten install
```

De precieze installatieflow mag worden verbeterd, maar moet eenvoudig en
betrouwbaar zijn.

De installer moet: - De Node.js-versie controleren. - Controleren of
dependencies geïnstalleerd zijn. - De CLI beschikbaar maken via
`npm link` of een vergelijkbare methode. - De juiste shell-integratie
installeren of een kant-en-klaar configuratiefragment tonen. -
Ondersteuning bieden voor Bash en waar mogelijk Zsh. - De gebruiker
vertellen of een nieuwe terminal nodig is of dat de huidige shell
opnieuw geladen moet worden. - Geen bestaande shellconfiguratie
overschrijven. - Een bestaande integratie herkennen en bijwerken zonder
duplicaten.

Maak bijvoorbeeld commands:

``` bash
projecten install
projecten uninstall
```

Let op: een shellfunctie die door een configuratiebestand wordt geladen,
is nodig om `cd` in de huidige shell uit te voeren. Alleen een globale
Node.js-binary of symlink is niet voldoende.

### Shellconfiguratie

Houd shellscripts apart in de codebase, bijvoorbeeld:

``` text
shell/
  bash.sh
  zsh.sh
```

Gebruik waar mogelijk een klein shellscript dat de CLI aanroept en de
geselecteerde directory veilig verwerkt. Documenteer hoe de gebruiker de
integratie handmatig kan laden als automatische installatie niet lukt.

### Uninstall

`projecten uninstall` verwijdert uitsluitend de door deze tool
toegevoegde shell-integratieregels en eventueel de globale link als dat
veilig kan. Vraag bevestiging waar nodig. Verwijder standaard **niet**
de projectdata (`projects.json`). Bied eventueel een aparte expliciete
optie om ook de configuratie te verwijderen.

## 7. Technische architectuur

Gebruik: - Node.js (LTS). - JavaScript met ES Modules, tenzij er een
goede technische reden is om CommonJS te gebruiken. - `package.json` met
een duidelijke `bin`-entry. - Een modulaire structuur met gescheiden
CLI, opslag, prompts, validatie en shell-integratie.

Voorgestelde structuur:

``` text
projecten/
├── bin/
│   └── projecten.js
├── src/
│   ├── cli.js
│   ├── commands/
│   │   ├── menu.js
│   │   ├── add.js
│   │   ├── list.js
│   │   ├── edit.js
│   │   ├── remove.js
│   │   ├── search.js
│   │   ├── install.js
│   │   └── uninstall.js
│   ├── services/
│   │   ├── project-store.js
│   │   ├── project-manager.js
│   │   └── shell-integration.js
│   ├── utils/
│   │   ├── paths.js
│   │   ├── validation.js
│   │   ├── terminal.js
│   │   └── output.js
│   └── config/
│       └── defaults.js
├── shell/
│   ├── bash.sh
│   └── zsh.sh
├── tests/
├── package.json
├── README.md
├── PROJECT.md
└── .gitignore
```

Pas de structuur aan als dat de code eenvoudiger of robuuster maakt.
Vermijd onnodige abstracties.

## 8. Betrouwbaarheid en beveiliging

-   Gebruik geen `eval` voor paden of gebruikersinvoer.
-   Behandel projectnamen en paden als onbetrouwbare invoer.
-   Quote shellvariabelen correct.
-   Gebruik absolute, genormaliseerde paden in opslag.
-   Controleer bij het openen opnieuw of de directory bestaat.
-   Overschrijf geen configuratie zonder backup of expliciete
    bevestiging.
-   Verwijder nooit projectbestanden bij `remove` of `uninstall`.
-   Geef non-zero exitcodes terug bij fouten.
-   Zorg dat Ctrl+C geen gedeeltelijke of corrupte configuratie
    achterlaat.
-   Toon geen gevoelige omgevingsvariabelen of onnodige
    systeeminformatie.

## 9. Tests

Schrijf tests voor minimaal:

### Projectopslag

-   Configuratiebestand wordt aangemaakt als het ontbreekt.
-   Project kan worden toegevoegd en teruggelezen.
-   Dubbele paden worden geweigerd.
-   Bewerken en verwijderen werkt.
-   Beschadigde JSON wordt veilig afgehandeld.
-   Schrijfoperaties laten geen gedeeltelijk bestand achter.

### Padvalidatie

-   Absoluut pad werkt.
-   Relatief pad wordt correct omgezet.
-   Pad met spaties werkt.
-   Niet-bestaand pad wordt geweigerd.
-   Bestand in plaats van directory wordt geweigerd.

### CLI en shell

-   `projecten list` werkt zonder interactieve terminal.
-   Menu-annulering geeft geen geselecteerd pad terug.
-   Een geselecteerd pad wordt als zuivere output teruggegeven.
-   Shellintegratie kan paden met spaties verwerken.
-   `add`, `remove` en `uninstall` wijzigen nooit de huidige directory.
-   Favorieten en recent gebruik worden opgeslagen en in het menu
    overeenkomstig geordend.
-   Het interactieve menu filtert op getypte tekst en toont beschikbare
    categorie- en beschrijvingsmetadata.
-   `projecten doctor` werkt zonder interactieve terminal en geeft een
    foutcode terug wanneer gecontroleerde onderdelen niet in orde zijn.
-   Herhaald installeren maakt geen dubbele shellconfiguratieregels.

## 10. Documentatie

Maak een duidelijke `README.md` met: - Vereiste Node.js-versie. -
Installatie op Linux/VPS. - Installatie van shell-integratie. - Hoe een
nieuwe terminalsessie te laden. - Alle commands en voorbeelden. -
Locatie van het configuratiebestand. - Handmatige
installatie-instructies voor Bash en Zsh. - Troubleshooting, met name
wanneer `projecten` wel start maar `cd` niet werkt. - Hoe de tool veilig
verwijderd kan worden.

## 11. Acceptatiecriteria

Het project is pas klaar wanneer al deze scenario's werken:

1.  De gebruiker installeert de tool één keer.
2.  De gebruiker opent een nieuwe terminalsessie.
3.  Vanuit `/root`, `/tmp` of een willekeurige andere directory voert de
    gebruiker `projecten` uit.
4.  Er verschijnt een interactief menu met de geregistreerde projecten.
5.  De gebruiker navigeert naar een project en drukt op Enter.
6.  De **huidige shell** staat daarna daadwerkelijk in de geselecteerde
    projectdirectory.
7.  Vanuit een willekeurige directory voert de gebruiker `projecten add`
    uit.
8.  De wizard voegt een bestaand projectpad toe aan de centrale
    configuratie.
9.  Na opnieuw inloggen zijn alle projecten nog aanwezig.
10. Een pad met spaties werkt zonder fouten.
11. Escape/Ctrl+C sluit af zonder directorywijziging of dataverlies.
12. Het verwijderen van een registratie verwijdert nooit de
    daadwerkelijke projectmap.

## 12. Werkwijze voor de AI-developer

-   Lees eerst `AGENTS.md` als die aanwezig is en daarna dit
    `PROJECT.md`.
-   Analyseer de bestaande repository voordat je grote wijzigingen
    maakt.
-   Bouw de applicatie volledig werkend; lever geen alleen-visuele
    mock-up of onafgemaakte commandstructuur op.
-   Test de shellintegratie daadwerkelijk in een Bash-sessie. Alleen
    testen dat Node.js het juiste pad print is niet voldoende.
-   Houd de code overzichtelijk, modulair en onderhoudbaar.
-   Installeer alleen dependencies die echt nodig zijn.
-   Werk documentatie bij wanneer commands of installatie veranderen.
-   Los fouten op in plaats van ze te verbergen met workarounds.
-   Rond af met een korte samenvatting van implementatie,
    installatiecommando's en uitgevoerde tests.
