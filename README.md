# KoKo — spellen voor tussendoor

![HTML5 Canvas](https://img.shields.io/badge/HTML5-Canvas-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?logo=javascript&logoColor=black)
![Progressive Web App](https://img.shields.io/badge/Progressive_Web_App-PWA-5A0FC8)

> Kies een spel, spring direct in de actie en speel op desktop of telefoon.

**[Speel KoKo](https://rubenverriest.github.io/KoKo/web/)**

KoKo is een kleine spellenhal met zes gratis browsergames. De website is ook als webapp te installeren via Chrome. De spellen zijn gebouwd met HTML, CSS en JavaScript; er zijn geen JavaScript-packages of buildstappen nodig.

## Inhoud

- [Over de game](#over-de-game)
- [Functies](#functies)
- [Besturing](#besturing)
- [Lokaal starten](#lokaal-starten)
- [Installeren op Android](#installeren-op-android)
- [Publiceren](#publiceren)
- [Projectstructuur](#projectstructuur)
- [Privacy](#privacy)

## De spellen

- **Kosmische Koerier** — verzamel kristallen, ontwijk drones en bereik de portal. Speel steeds uitdagendere levels met dash en power-ups.
- **Meteorenstorm** — ontwijk 45 seconden lang vallende meteoren, verzamel sterren en gebruik je boost op het juiste moment.
- **Sterrenblaster** — beweeg en schiet drones uit de lucht voordat ze ontsnappen. Hoe langer je overleeft, hoe sneller de aanval.
- **Maanlander** — gebruik beperkte stuwkracht om veilig en zacht op het maanplatform te landen.
- **Sterrengeheugen** — kies 6, 8 of 10 paren sterrenkaarten en vind ze in zo weinig mogelijk zetten.
- **Kosmische Slang** — verzamel eindeloos sterrenstof, groei en vermijd de rand en je eigen staart.

### Functies

- Overzichtelijke spelkeuze met aparte spelkaarten en directe startknoppen.
- Alle spellen werken met toetsenbord; op telefoons zijn joystick en actieknoppen beschikbaar.
- Kosmische Koerier heeft drie lokale opslagplaatsen en een lokale top 10.
- Alle andere spellen bewaren een lokale top 10 en persoonlijk record per spel.
- Installeerbare PWA met offline terugval via een service worker.

Opslagen, topscores en records worden alleen op het huidige apparaat bewaard. Scores worden niet online gedeeld.

## Besturing

| Actie | Desktop | Telefoon |
| --- | --- | --- |
| Kosmische Koerier bewegen | `WASD` of pijltjestoetsen | Sleep de joystick |
| Kosmische Koerier dashen | `Spatie` | **DASH** |
| Meteorenstorm bewegen / boosten | `WASD` of pijltjestoetsen / `Spatie` | Joystick / **BOOST** |
| Sterrenblaster bewegen / schieten | `A` / `D` of `←` / `→`; `Spatie` om te schieten | Joystick / **VUUR** |
| Maanlander sturen / stuwen | `←` / `→`; `↑` of `Spatie` voor stuwkracht | Joystick / **STUW** |
| Sterrengeheugen | Kies 6, 8 of 10 paren en klik twee kaarten aan | Kies 6, 8 of 10 paren en tik twee kaarten aan |
| Kosmische Slang sturen | `WASD` of pijltjestoetsen | Joystick |
| Arcade-top 10 bekijken | `L` of de **TOP 10**-knop | Tik op **TOP 10** |
| Pauzeren / doorgaan | `P` | **PAUZE** |
| Terug naar alle spellen | `Esc` | **ALLE SPELLEN** |
| Koerier opslaan | `S` vanuit pauze | **OPSLAAN** |
| Level afronden / opnieuw spelen | `Enter` | Knop in het spel |

Druk in Kosmische Koerier op `1`, `2` of `3` om een opslagplaats te laden.

## Lokaal starten

Vereist een recente browser. Voor de PWA- en service-workerfuncties moet de game via HTTPS of `localhost` worden geopend.

1. Open een terminal in de repositorymap.
2. Start een eenvoudige lokale webserver:

   ```powershell
   py -m http.server 8000
   ```

3. Open [http://localhost:8000](http://localhost:8000). Kies een spel in de KoKo-spellenhal.

De repository bevat ook een zelfstandige Tkinter-versie:

```powershell
py kosmische_koerier.py
```

## Installeren op Android

1. Open **[KoKo in Chrome](https://rubenverriest.github.io/KoKo/web/)**.
2. Open het Chrome-menu en kies **App installeren** of **Toevoegen aan startscherm**.
3. Start **KoKo** daarna via het app-icoon.

Na een update open je de website eerst online en vernieuw je de pagina. Als de nieuwe appnaam niet wordt toegepast, verwijder je de oude installatie en installeer je de app opnieuw.

> Sitegegevens wissen is een laatste redmiddel: daarmee verwijder je ook de lokale opslagplaatsen en topscores.

## Publiceren

### GitHub Pages

Stel GitHub Pages in via **Settings → Pages**:

1. Kies **Deploy from a branch**.
2. Selecteer de branch `main` en de map `/(root)`.
3. Sla de instelling op en wacht tot GitHub Pages klaar is met publiceren.

Het `index.html`-bestand in de repositoryroot stuurt bezoekers door naar `web/`. De gepubliceerde game staat op:

**https://rubenverriest.github.io/KoKo/web/**

## Projectstructuur

```text
KoKo/
├── index.html                 # Doorstuurpagina naar de webgame
├── kosmische_koerier.py       # Zelfstandige Tkinter-versie
├── README.md
└── web/
    ├── index.html             # Gamepagina
    ├── game.js                # Gameplay, bediening, lokale records en top 10-ranglijsten
    ├── styles.css             # Hub en responsieve desktop-/mobiele layouts
    ├── manifest.json          # Naam, startpagina en PWA-weergave
    ├── service-worker.js      # Offline app-shell en netwerkterugval
    ├── privacy.html
    └── icons/
```

## Privacy

Spelopslagen en topscores worden lokaal in de browser bewaard. Er is geen online ranglijst, account of synchronisatie tussen apparaten. De advertentieruimte op de pagina is momenteel alleen een placeholder; er worden geen advertentiescripts geladen.

Lees de [privacyverklaring](./web/privacy.html) voor meer informatie.
