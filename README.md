# Stream Layout Manager

Animated tournament overlays for OBS, run from one desktop app. Built for fighting game locals and majors: Street Fighter 6, Guilty Gear -Strive-, Fatal Fury: City of the Wolves, Avatar, Virtua Fighter 5 R.E.V.O., Capcom vs. SNK 2 and more.

![All screens](screenshots/mockup.jpg)

## Download

Get the latest version from **[Releases](https://github.com/Plasma3D/Stream_Layout_Manager/releases/latest)**:

- `Stream-Layout-Manager-Setup-v….exe`: the installer. It adds a Start menu entry, a desktop shortcut and an uninstaller. If Windows shows "Windows protected your PC", click **More info → Run anyway** (the installer isn't code-signed).
- `Stream-Layout-Manager-v…-win-x64.zip`: no install. Unzip it anywhere and run `Stream Layout Manager.exe`.

## Features

**Screens for every part of the stream** (each is one OBS browser source)
- **In-game HUD**: names, teams, flags, score, round and BO, **MATCH PT**, event, commentators and socials. Fits each game's own HUD.
- **Break / versus**: both players with photos, score, up next and "after that", a scrolling ticker.
- **Commentary** and **Play cam**: a big camera frame with the commentators or both players under it.
- **Bracket**: live start.gg or Challonge bracket, winners and losers side, the set on stream marked.
- **Pools**: every pool of a phase on one screen, plus a fixed screen per phase and per pool for big events.
- **Instant replay**: one key saves the last seconds from OBS, plays them (normal or slow motion) in a REPLAY frame, then goes back.
- **Logo transition**: colour bands and your logo sweep across while OBS changes scene.
- **Starting soon**: the break screen with a countdown to your start time; OBS switches to your game scene at zero.
- **Be right back**: the same with BACK IN 4:59; OBS goes back to the game by itself.

**Run the show from one place**
- 5 styles, switched live: **Neon**, **16-bit**, **Pro**, **Skate**, **70s TV**. Any colours.
- **start.gg and Challonge**: paste a tournament link, load a set and both players and the round fill in. Import all entrants.
- **Auto score** (SF6, Beta): reads the game's HUD from OBS and adds games to the score by itself.
- **Custom layouts**: a layout editor to move and resize the built-in parts and add your own pictures, text, shapes and scores, for any game.
- **OBS control**: scene buttons, global hotkeys (`Ctrl+Alt+…`, changeable in Settings), auto switch (Beta) to the break screen when a set ends.
- **Stream view**: see OBS's live output (smooth, through OBS Virtual Camera) and your Twitch / YouTube / Kick chat next to the panel.
- **Phone remote**: the full panel on your phone, protected by a PIN.
- **Move to another PC**: export every setting, layout, player and upload to one .zip and import it on the new PC (logins stay out).
- **Event presets**: save the whole event setup (name, logo, colours, layout, commentators, ticker) as "Weekly", "Monthly"… and switch with one click.
- **Saved players**: every player's team, country, pronouns, character, logo and photo are remembered.
- **Go live**: one button checks OBS, where you stream, the overlay, the replay buffer and your mic, then starts the stream. While live, the top bar shows live time, bitrate and dropped frames.
- **Chat on stream**: Alt+click a chat message and it pops up on the overlay.
- **Now playing**: the Spotify song (and cover) on the break and starting soon screens.
- **Auto-update**: the app tells you when a new version is out and updates itself in one click.

## Gallery

<details open><summary><b>The app</b></summary>

| Control panel | Stream view (panel + OBS output + chat) |
|---|---|
| <img src="screenshots/app-panel.jpg" width="260"> | ![Stream view](screenshots/app-stream-view.jpg) |
</details>

<details><summary><b>Skate style</b>: every screen</summary>

| | |
|---|---|
| ![In-game](screenshots/skate-in-game.jpg) In-game | ![Break](screenshots/skate-break.jpg) Break / versus |
| ![Commentary](screenshots/skate-commentary.jpg) Commentary | ![Play cam](screenshots/skate-playcam.jpg) Play cam |
| ![Bracket](screenshots/skate-bracket.jpg) Bracket | ![Pools](screenshots/skate-pools.jpg) Pools |
| ![Instant replay](screenshots/skate-replay.jpg) Instant replay | ![Transition](screenshots/transition.jpg) Logo transition (mid-sweep) |
</details>

<details><summary><b>70s TV style</b></summary>

| | |
|---|---|
| ![In-game](screenshots/tv70-in-game.jpg) In-game | ![Break](screenshots/tv70-break.jpg) Break / versus |
| ![Commentary](screenshots/tv70-commentary.jpg) Commentary | ![Play cam](screenshots/tv70-playcam.jpg) Play cam |
</details>

<details><summary><b>Neon style</b></summary>

| | |
|---|---|
| ![In-game](screenshots/neon-in-game.jpg) In-game | ![Break](screenshots/neon-break.jpg) Break / versus |
| ![Commentary](screenshots/neon-commentary.jpg) Commentary | ![Play cam](screenshots/neon-playcam.jpg) Play cam |
| ![Bracket](screenshots/neon-bracket.jpg) Bracket | ![Pools](screenshots/neon-pools.jpg) Pools |
</details>

<details><summary><b>16-bit and Pro styles</b></summary>

| | |
|---|---|
| ![16-bit in-game](screenshots/retro-in-game.jpg) 16-bit in-game | ![16-bit break](screenshots/retro-break.jpg) 16-bit break |
| ![16-bit commentary](screenshots/retro-commentary.jpg) 16-bit commentary | |
| ![Pro in-game](screenshots/pro-in-game.jpg) Pro in-game | ![Pro break](screenshots/pro-break.jpg) Pro break |
| ![Pro bracket](screenshots/pro-bracket.jpg) Pro bracket | |
</details>

<details><summary><b>Other games</b>: the HUD moves to fit each one</summary>

| | |
|---|---|
| ![Guilty Gear -Strive-](screenshots/game-ggst.jpg) Guilty Gear -Strive- | ![Fatal Fury: City of the Wolves](screenshots/game-cotw.jpg) Fatal Fury: City of the Wolves |
| ![Avatar](screenshots/game-avatar.jpg) Avatar | ![Virtua Fighter 5 R.E.V.O.](screenshots/game-vf5.jpg) Virtua Fighter 5 R.E.V.O. |
| ![Capcom vs. SNK 2](screenshots/game-cvs2.jpg) Capcom vs. SNK 2 (4:3, info in the side columns) | |
</details>

All names in the screenshots are made up.

## Start it (every stream)

Open **Stream Layout Manager** (Start menu or desktop shortcut, or the `.exe` from the zip).
Start it **before** OBS (or refresh the browser sources once it is open).

- Tip: right-click the exe → *Send to → Desktop (create shortcut)*.
- No Node or browser needed. Match data, saved players and logos are kept in `%APPDATA%\Stream Layout Manager` (or `%APPDATA%\SF6 Overlay Studio` if you used the app under its old name: it keeps using that).

### Updates

The app checks GitHub for a new version when it starts and every 6 hours. When one is out, a bar shows at the top:

- **Installed with the installer:** click **Update now**. It downloads the new installer, closes the app, updates it and opens it again (about a minute). Installed for all users (in Program Files)? Windows asks for permission once.
- **Running from the zip:** click **Download** to open the release page, then unzip the new version.

Saved players, logos and settings are kept. **Later** hides the bar until the next start. Turn automatic checks off, or check by hand, in **⚙ Settings → Updates**.

### Settings (⚙ tab)

- **Layout presets:** set the app up how you like it (window size and place, **Preview** / **Chat** columns, open tab, panel size), type a name and click **Save current**. **Apply** switches to it later. Pick one under **When the app opens** to always start that way; otherwise the app opens the way you closed it.
- **Window:** always on top, open when Windows starts, panel size (80–125 %).
- **Match & OBS:** ask before **Reset** / **Next set** (on: press twice within 3 s; Next set only asks while the set isn't finished), a short sound when Auto score adds a point, connect to OBS when the app opens. All on by default.
- **Shortcuts:** click a key, then press the new one, to change any hotkey below (Esc cancels, Backspace removes it).
- **Stream channels:** pick where you stream from the app. Each OBS profile streams to one place (its service and stream key stay in OBS).
  1. Connect to OBS, then press **Read from OBS**: your OBS profiles are listed, with where each one streams.
  2. Next to each profile, type its chat once: a Twitch name, a YouTube channel link (`youtube.com/@name`) or a Kick link.
  3. At the top of the **Chat** column, pick where you stream: OBS switches to that profile and the chat follows. Switching the profile in OBS moves the chat too.
  - OBS can't change profile while streaming or recording; the app tells you to stop first.
  - A YouTube channel link loads the chat of the stream that's live (or the next scheduled one).
- **Twitch markers:** every **Save highlight** (`K`) also drops a marker in your Twitch stream, to find the moments in the VOD.
  1. One-time: open the setup steps in Settings, register a free app on dev.twitch.tv with the Redirect URL shown there, and paste its **Client ID**.
  2. **Connect** and sign in to Twitch in the window that opens. The sign-in stays on this PC (not in the settings export).
- **Updates:** automatic checks on/off, **Check now**.
- **Move to another PC:** **Export all settings** saves one `.zip`. On the other PC, install the app, then **Import settings…** and pick that file. The app reloads with everything as it was.
  - **In the zip:** the overlay (names, colours, logo, style, titles, ticker), custom layouts, event presets, saved players, every upload (logos, photos, fonts, videos), set history, the OBS tab (scenes, replay and highlight settings, auto switch), Program and chat view, shortcuts, window layout presets, panel size and update settings.
  - **Not in the zip:** logins (start.gg token, Challonge API key, phone remote PIN, OBS password, chat sign-ins) and this PC's window position. Sign in again on the other PC; an import keeps the logins that PC already has.
  - Import replaces the settings on that PC. Export there first if you want to keep them.

## OBS setup (one time)

**Quickest:** connect the app to OBS (*OBS tab → Connection*, see Auto score below for the WebSocket password), then click **Set up OBS for me** in the OBS tab. It adds a scene for every screen (In-game, Break, Commentary, Play cam, Instant Replay, Bracket, plus Pools and your own layout screens when you have them, under the names you gave them), each with its overlay, puts your game capture under the in-game overlay (or adds a Game Capture), the logo transition on top of every scene, sets OBS's transition to Cut, and points auto switch and instant replay at the new scenes. Your own scenes stay as they are, and running it again only adds what is missing. Then put your camera under the Commentary and Play cam overlays at `352, 214`, size `1216 × 684`.

**Resolution:** 720p, 1080p, 1440p and 4K (any 16:9 OBS canvas). Every overlay scales itself to the size of its browser source, so make each source the size of your OBS canvas. The app reads the canvas from OBS when it connects (or pick it in *Browser sources for OBS → OBS resolution*): **Set up OBS for me** then makes the sources that size, and the hints show camera positions in your canvas's pixels. In the layout editor, **Size** picks the same setting: X, Y, width and height show in those pixels and the preview renders at that size. Layouts are saved on a 1920 × 1080 grid, so the same layout works at every size.

By hand:

| Source | URL | Size |
|---|---|---|
| In-game overlay | `http://localhost:3005/overlay.html` | 1920 × 1080, above the game capture |
| Break / versus screen | `http://localhost:3005/overlay.html?scene=break` | 1920 × 1080 |

- **Break screen player frames are portrait.** Upload a **Photo** for each player in the app (it is saved with the player). Or turn on *Layout → Player camera holes* and put cams *under* the break source at `170, 222` and `1250, 222`, each `500 × 640` (crop to portrait).
- **Player camera:** use the **Play cam** screen (below) as its own OBS scene. The in-game HUD has no camera frames.
- **SF6 settings:** set the in-game player names to match, since SF6 shows them on the health bars.

## Event presets

Run more than one event series? Save each setup once and switch in one click (*Event tab → Event presets*).

1. Set the event up: tournament name, logo, game, style or custom layout, colours, commentators, socials, ticker and screen titles.
2. Type a name (e.g. `Weekly`) and click **Save**.
3. Next time, pick it and click **Use**. Players, scores, round and the loaded bracket stay as they are, so it's safe mid-stream.

- To update a preset, change the setup and **Save** with the same name.
- The top of the card says which preset is on stream, or **Not saved in a preset** once you change something.
- A preset with a custom layout uses that layout as it's saved now, so later edits in the layout editor are kept.
- Presets are saved on this PC (`presets.json` in the app's data folder).

## Game

Pick the game in *Event → Game*. The in-game overlay moves to fit that game's HUD; the break screen is the same for every game.

| Game | In-game layout |
|---|---|
| Street Fighter 6 | Default (built around SF6's HUD). Auto score and Auto switch work. |
| Guilty Gear -Strive- | Same as SF6: plates above the health bars, round box above the timer. |
| Fatal Fury: City of the Wolves | Taller plates that cover the game's "PLAYER 1 / 2" tags. |
| Avatar | Shorter round box so it ends above the timer. |
| Virtua Fighter 5 R.E.V.O. | Round box moves to the bottom centre (the timer reaches the top edge). |
| Capcom vs. SNK 2 | 4:3 game in the middle: names, big scores, round, event and casters go in the side columns. Stretch the game to 1440 × 1080 in OBS. |
| Other game | Default layout. |

- **Any game except SF6:** Auto score and Auto switch are turned off (they read SF6's own HUD). Score with the buttons, hotkeys or the phone, and switch scenes with the scene buttons or `Ctrl+Alt+F1–F8`. The logo transition still works.
- *Style → Preview → Game frame* shows the overlay over a screenshot of the selected game.
- start.gg picks the tournament's event for the selected game automatically.

## Where things sit (built around the SF6 HUD)

- **Above the health bars (y 0–46):** flag, team logo, `TEAM | NAME [W]`, and the score. They stop at x 750 / 1170 so SF6's own round-win markers ("1 Win" and the round pips) stay visible.
- **Above the timer:** round and BO. This switches to **MATCH PT** when someone is one game from winning.
- **Bottom edge (26 px, between the super meters):** event logo and name, plus optional commentators (left) and social handle (right). You can turn either off in *Layout*.

## Styles

*Style & colors → Style* switches the whole overlay live:

- **Neon:** smooth motion, glow, angled plates.
- **16-bit:** pixel font, pixel window borders, stepped (frame-by-frame) animation, sunset break screen.
- **Pro:** major-tournament broadcast look. Flat dark panels, condensed type on one alignment grid, white score boxes, player colour as a thin bar, flat hit effects.
- **Skate:** 2000s street / skate look. Night concrete wall, worn block lettering, painted photo frames taped up with gaffer tape, torn paper labels, brush strokes.
- **70s TV:** 1970s sports broadcast. Cream rounded plates, chunky slab type, the mustard / orange / rust stripes, a brown sunburst behind the break screen, stacked drop shadows on the titles.

Color presets and pickers work with every style.

### Custom layouts (layout editor)

*Style → Custom → **Layout editor…*** opens a big editor window. Build your own in-game layout:

1. **Start from a style:** pick *From Neon / 16-bit / Pro / Skate / 70s TV* and **New**, or *Blank*, or a ready-made layout (*Clean top bar, Corner card, Esports bar*). The style's parts (name plates and scores, round, bottom bar, corners) keep their animations: drag them, resize them from a corner, or hide them.
2. **Add blocks:** **Text** (any match field, like P1 name, round or tournament name, or your own text), **Image** (your picture, or the event logo, a team logo, photo or flag), **Shape** (bars and boxes in the player colours, gradients, slant, border, glow) and **Score** (a number, or dots for the games to win), **Ticker** (scrolling text, like the Event tab's ticker), **Clock** (time now, or a countdown to a start time) and **Video** (a looping WebM / MP4 background, no sound).
3. **Any game:** under *Game screenshot*, upload a 1920 × 1080 screenshot of your game mid-fight and place everything clear of its own bars.
4. **Every screen:** the tabs above the canvas switch between *In-game, Break, Commentary, Play cam, Replay, Bracket* and *Pools*. Each has its own parts to move, resize or hide (the break screen's background too, to use your own picture) and its own blocks.
5. **Save** (Ctrl+S) keeps your changes: the bar says **Unsaved changes** until you do, and the editor asks before you leave a layout with unsaved changes. **Use on stream** puts the layout in OBS. While it's on stream, OBS shows each change when you save it. Pick between your layouts in *Style → Custom layout*.
6. **Your own screens:** **+ Add screen** at the end of the tabs adds a *Starting soon* (with a countdown), *Be right back*, *Thanks for watching* or *Blank* screen. Name it, then copy its OBS URL (also listed in *Overlay URLs* while the layout is on stream) into a new browser source. A deleted screen of your own is kept with the layout: **+ Add screen → Bring back** restores it with its blocks and URL, even after saving.
7. **Rename or remove a built-in screen:** on its tab, under *Screen*, type a **Screen name** or press **Remove screen**. The OBS URL stays the same; a removed screen shows nothing while the layout is on stream. **+ Add screen → Bring back** restores it with everything you made on it.

Every block can also:

- **Appear only when:** the scoreboard is on, at match point, when the set is won (or by P1 / P2), when a player is [W] / [L], when commentators, social or a team are set.
- **Animate in:** fade, slide, zoom, pop or wipe, with its own delay and length (▶ **Play animations** previews them). It plays when the screen goes live, and when its condition comes true. **Pulse when it changes** flashes it when its value changes.
- **Mirror for P2:** build it once for P1. A flipped copy sits on the P2 side with P2's name, picture and colour.
- **Use your fonts:** *Fonts → Upload a font…* (TTF, OTF, WOFF). They show in every Font list of the layout.

**Share layouts:** **Export** saves the layout as one `.slmlayout` file with its pictures, fonts and videos inside. **Import** opens one on any PC.

Snapping lines, arrow keys to nudge (Shift ×10), Ctrl+D copy, Delete, Ctrl+Z / Ctrl+Y undo and redo, layers to lock, hide and reorder. Layouts are kept in `layouts.json` in the data folder.

## Hotkeys

| In the app window | Anywhere (OBS focused, Stream Deck) | Action |
|---|---|---|
| `1` / `2` | `Ctrl+Alt+1` / `Ctrl+Alt+2` | P1 / P2 +1 (stops at the BO win count) |
| `Shift+1` / `Shift+2` | `Ctrl+Alt+Shift+1` / `2` | −1 |
| `S` | `Ctrl+Alt+S` | Swap sides |
| `R` | `Ctrl+Alt+R` | Reset scores |
| `N` | `Ctrl+Alt+N` | Next set (scores + [W]/[L] cleared) |
| `H` | `Ctrl+Alt+H` | Show/hide scoreboard |
| | `Ctrl+Alt+T` | Play the logo transition |
| `P` | `Ctrl+Alt+P` | Instant replay (press again to go back early) |

All of these can be changed in **⚙ Settings → Shortcuts**.

- Text fields update the overlay on **Enter** or **Update overlay**.
- **Reset** and **Next set** (button, key or hotkey) ask first: press them twice. Turn this off in **⚙ Settings → Match & OBS**.
- **Set history:** every set is saved when you press **Next set** (time, round, players, score, winner). See it in *Event → Set history*, and **Export CSV** for results after the event. The phone adds to the same list.
- **Saved players:** every player you use is remembered (team, pronouns, country, team logo, photo). Type a saved name and press Enter, or use **→ P1 / → P2** in *Saved players*. You can export and import the list as JSON.

## Auto score (Beta)

> **Beta:** still being tested. Keep an eye on the score while it runs; every auto point has an **Undo** button.

The app can add games to the score by itself, by reading SF6's own HUD from your OBS game capture. Street Fighter 6 only (*Event → Game*).

1. In OBS: **Tools → WebSocket Server Settings → Enable WebSocket server**. Click **Show Connect Info** and copy the password.
2. In the app's **Auto score** card, paste the password, click **Connect** and check your game capture is the selected source.
3. Turn on **Add games to the score automatically**.

How it decides:

- **K.O.:** one health bar empty while the other still has health = that round goes to the other player. This also covers the game-winning round, where SF6 does not light the round marker.
- **Time-out:** the round marker that lights up tells who won.
- **Two rounds = one game.** It stops at the BO limit, and every auto point shows an **Undo** button.
- **Not sure** (for example a final-round time-out): it asks you who won instead of guessing.

Keep the overlay sides the same as in-game (use **Swap**). The capture must be a full 16:9 picture.

## Commentary, bracket and pools screens

Two more browser sources (*OBS tab → Browser sources for OBS*), 1920 × 1080, in the same 4 styles as the break screen:

- **Commentary** (`overlay.html?scene=casters`): a big 16:9 camera hole in the middle with both commentators' names under it. In OBS put your camera **under** this source and size it to the hole. Titles: *Event tab → Commentary & bracket screens*.
- **Play cam** (`overlay.html?scene=playcam`): a player camera, big in the middle (same hole as Commentary: `352, 214`, `1216 × 684`), with both players (side, team, name) and the score under it. The URL is in *OBS tab → Browser sources*.
- **Bracket** (`overlay.html?scene=bracket`): your start.gg event's bracket, updated every 20 seconds: winners on top, losers below, the later rounds (up to 8 sets a round). The set being played is marked **Live**, the one on stream **On stream**. Pick which pool / phase it shows in *Event tab → Bracket to show* (Automatic = top 8 / finals once it has players, pools before that). Needs start.gg connected and an event loaded (*Match tab → Bracket*).
- **Pools** (`overlay.html?scene=pools`): every pool of a phase on one screen, updated every 30 seconds: progress, the sets being played and up next, and who got out of each finished pool.
- **A screen per phase and pool**: *Event tab → A screen for each phase and pool* lists a fixed URL for each one (`?scene=pools&phase=<id>`, `?scene=bracket&group=<id>`). Add one OBS browser source per URL; each always shows that phase or pool, whatever the panel picks. The pools options only show up when your start.gg event has a phase split into pools.

## Go live and stream health

- **Go live** (top bar, once OBS is connected) opens a checklist, checked in OBS right then: where you stream (service and OBS profile), the overlay as a browser source, the replay buffer, each mic (muted?) and the first scene. **Turn on** / **Unmute** fix things in place.
- **▶ Start stream** starts OBS's stream (**Start anyway** if something is still red).
- While live the button shows **LIVE time · bitrate · dropped frames**. It turns orange and warns when frames drop (network), OBS reconnects or the encoder is overloaded. Click it twice to stop the stream.

## Starting soon

1. Add the **Starting soon** browser source (Event tab → Browser sources, or **Set up OBS for me** makes the scene).
2. OBS tab → **Starting soon**: type the start time, or press **+5 / +10 / +15 min**.
3. Pick the scene to switch to at zero (e.g. your game scene). The screen shows **STARTS IN 4:59**, then **STARTING NOW**, and OBS switches by itself (the app must be open and connected).

The screen is the break screen (the first match's players, ticker) with its own title (**Title** field).

### Be right back

1. **Set up OBS for me** adds a **Be right back** scene (or add the *Be right back* browser source yourself).
2. OBS tab → **Be right back** → **▶ Show Be right back now**, then **+5 min** (or type the time).
3. Pick the scene to go back to at zero (your game scene). The screen shows **BACK IN 4:59**, then **BACK NOW**, and OBS switches back by itself.

## Characters

Each player has a **Character** box (Match tab): pick from the game's roster (SF6, Guilty Gear Strive, Fatal Fury CotW) or type any name. It shows after the name in-game and on the break screen's team line, is saved with the player (their main fills in next time) and is in the set history and its spreadsheet.

## Chat on stream and now playing

- **Chat on stream:** open the **Chat** column, hold **Alt** and click a message (Twitch, YouTube, Kick). It pops up on every screen for 12 seconds (Event tab → **Chat on stream**: 8–40 s, **Hide now**).
- **Now playing:** Event tab → **Now playing** on. The song playing in the Spotify app on this PC (and its cover) shows on the break and starting soon screens; paused or an ad, it hides. No Spotify login: the app reads the Spotify window's title. The cover is found by song name on Apple's iTunes search.
- **Place them yourself:** in the **Layout editor** both cards are parts (**Chat message** on every screen, **Now playing** on Break) with a sample: drag, resize or hide them with the eye in Layers. Blank layouts have them too.

## OBS scenes and auto switch

The **OBS** tab shows your OBS scenes as buttons (the live one is red). In the app, **Ctrl+Alt+F1–F8** switch to them even while OBS has focus.
Every time a scene goes live, its overlay plays its intro animation again (the plates slide in, the break screen builds up). With the logo transition on, the intro waits until the logo leaves.
**Auto switch** (Beta, needs Auto score): when someone wins the set it goes to your break scene after 5 seconds, and back to the game scene when the next fight starts.

### Stream view (app)

**Preview** and **Chat** in the top bar add columns next to the panel (the window widens by itself):

- **Preview**: what OBS is sending out (the live scene). Needs OBS connected in the OBS tab.
  - **Smooth** (default): smooth video through **OBS Virtual Camera**, at your OBS frame rate and with almost no extra load on OBS. The app turns the virtual camera on by itself, and off again when you close the preview.
  - **10 fps**: click the *Smooth* button to switch. Uses screenshots instead, about 10 a second, and keeps the virtual camera free for Discord, Zoom and so on. The app also uses this mode by itself if OBS Virtual Camera isn't available.
- **Chat**: type your Twitch channel name, or paste a YouTube channel or live link, or a Kick link, then **Load**. With **Stream channels** set up (Settings), a picker at the top switches where you stream and its chat together. To type in the chat, click **Log in**, sign in in the window that opens, then close it: the chat reloads logged in (the login is kept).

### Instant replay

Saves the last seconds of your stream from OBS and plays them on a **REPLAY** screen (`overlay.html?scene=replay`, the Play cam layout with a REPLAY tag), then switches back by itself.

1. In OBS: **Settings → Output → Replay Buffer → Enable**, 20 seconds is a good length.
2. In the app's **OBS** tab → **Instant replay**, click **Set up the replay scene for me**. It adds an *Instant Replay* scene with the clip (a media source in the screen's hole), the replay screen on top, and your logo transition source if you have one.
3. Press **Replay**, `P` in the app or `Ctrl+Alt+P` anywhere. The first press starts the replay buffer if it is off; after that every press plays the last seconds. Press again to go back early.

**Speed:** normal, 75 % or slow motion (50 %, shows a **SLOW MO** tag). The title is in *Event tab → Replay title*.

**Highlights (play later):** a big moment mid-game, but you don't want to leave the action?
- Press **★ Save highlight** (`K` in the app, `Ctrl+Alt+K` anywhere). The last seconds are saved and the stream stays on the game.
- **▶ Highlights** opens the **review** before they go on stream:
  - **Preview** each clip (it loops between its in and out points).
  - **Trim:** drag the two handles on the bar; **Whole clip** undoes it. The file isn't cut: playback jumps to the in point and moves on at the out point.
  - **Speed per clip:** Speed above, Normal, 75 % or Slow mo.
  - **Caption** (optional): shown on the REPLAY screen while that clip plays, e.g. "KALAS SUPER!".
  - **Reorder** by dragging ≡, **✕** takes a clip out of the list (its file stays in the set's folder).
  - Edits are a draft: **Apply** keeps them, **Discard** drops them. ✕ or Esc with unapplied changes asks you to pick one.
  - **▶ Play on stream** plays them in that order, then goes back. Press **■ Stop highlights** to stop early. It applies your edits first.
  - If the set ends while the review is open, your edits on screen are applied and play. The hotkey plays the last applied version and drops unapplied edits.
- The hotkey (`Shift+P`, `Ctrl+Alt+Shift+P`) skips the review and plays them straight away, with your edits.
- Preview needs OBS on this PC. MP4 or Hybrid MP4 (*OBS → Settings → Output → Recording Format*) previews best; a clip that can't be previewed still plays in OBS.
- Turn on **Play the highlights when the set ends**: when a player reaches the winning score they play by themselves 3 seconds later, with the edits you made in the review (an undone point cancels it). With auto switch on, OBS goes to the break scene after them.
- The list empties once played, and at **Next set**.

**Every clip is kept, sorted by set.** Each replay and highlight is moved into a folder per set, next to where OBS saves it, and never deleted:

```
<OBS recording folder>\Replays by set\2026-12-13 FIGHT NIGHT\WINNERS FINAL - Kalas vs Volt\
    01 Highlight - Replay 2026-12-13 14-00-01.mkv
    02 Replay - Replay 2026-12-13 14-00-02.mkv
```

The folder name comes from the tournament name, round and players on stream when the clip is saved. If OBS runs on another PC, the clips stay where OBS saves them.

### Logo transition

Colour bands sweep across, your tour logo (or its initials) and event name pop in, and the scene changes while the screen is covered.

1. Add a browser source with the **Transition** URL (*Event → OBS URLs*, `http://localhost:3005/transition.html`), 1920 × 1080, at the **top** of one scene.
2. Add the same source to every other scene with *Add → Browser → Add Existing*.
3. In the **OBS** tab turn on **Logo transition on switch**. Scene buttons, `Ctrl+Alt+F1–F8` and auto switch now play it.

**Play** (or `Ctrl+Alt+T`) plays it without changing the scene. It follows the overlay style and colours. Keep your OBS transition at Cut or a short Fade (under 0.4 s).

## Phone remote

1. On the PC: **OBS** tab → **Phone remote** → turn it on (Windows may ask to allow the app on private networks: click **Allow**).
2. On the phone (same Wi-Fi): open the address shown there and type the 6-digit PIN.

The phone gets the full panel and stays logged in for 30 days. **New PIN** logs every phone out. Only the PC can turn phone access on or see the PIN.
Run Auto score on one device only (PC or phone), or games get counted twice.

## start.gg

1. On start.gg, click your profile picture → **Developer Settings** → **Create new token** (https://start.gg/admin/profile/developer).
2. In the app's **start.gg** card, paste the token and click **Connect**.
   - The token is saved only on this PC (`startgg.json` in that folder).
   - It is never sent to OBS.
3. Paste a tournament or event link and click **Load**. If the tournament has exactly one event for the selected game (*Event → Game*), it is picked automatically.
4. Open sets refresh every 30 seconds. For each set:
   - **Load** fills both players (tag, sponsor, country flag, pronouns), the round and BO, and resets the scores. In Grand Finals it also sets [W]/[L].
   - **After that** puts the set on the break screen (the match after the current one).
5. **Import all players** adds every entrant to *Saved players*. **Use tournament name + logo** brands the overlay.

Scores are not reported back to start.gg; report results there as usual.

## Challonge

Paste a challonge.com link straight into the same box: nothing to convert or export.

1. On Challonge, open **Settings → Developer API** (https://challonge.com/settings/developer) and copy your API key.
2. In the app's **Bracket · start.gg / Challonge** card (*Match tab*), paste it under **Challonge API key** and click **Connect**. It is saved only on this PC (`challonge.json`). Already connected to start.gg? Use **More bracket tools → Connect Challonge**.
3. Paste the tournament link (`challonge.com/my_weekly`, `myorg.challonge.com/my_weekly` or a language link like `challonge.com/es/my_weekly`) and click **Load**.
4. Everything works as with start.gg: the open sets (Load, After that), **Import all players**, **Use tournament name**, the **Bracket** screen and the **Pools** screen.
5. Every Challonge format works:
   - **Double elimination**: Winners / Losers rounds, Grand Final and Grand Final Reset.
   - **Single elimination**: the match for 3rd place gets its own column.
   - **Round robin and Swiss**: the Bracket screen shows a standings table (wins, losses, game difference) with this round's sets next to it.
   - **Two stages** (groups, then a bracket): each group in any of the formats above. On the Pools screen, who goes through is the top 2 of a round-robin group, the two finalists of a single-elimination group, and everyone with fewer than 2 losses in a double-elimination group. To set the number yourself, pick it in *Event tab → Players going through per group* (shown for a Challonge event with groups): the Pools screen then marks that many from each group, by table position or by how far they got in the group bracket.
   - **Free for all** is not supported (it has no 1-vs-1 sets).

Challonge has no best-of, flag or pronoun fields: the app keeps what you saved for each player. A name written `TEAM | Tag` gives the team. Scores are not reported back to Challonge.

## For developers

- `npm start`: run the app from source.
- `npm run package`: rebuild the exe into `dist/`.
- Installer: after `npm run package`, run `"%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" installer\setup.iss` (needs [Inno Setup 6](https://jrsoftware.org/isinfo.php)). Output: `dist/installer/`. Update `AppVersion` in `installer/setup.iss` together with `package.json`.
- `node server.js --open`: run without the app (browser control panel).
- Add `?bg=ref` to the overlay URL to preview it over the selected game's reference frame (`&game=ggst` etc. to force a game). Per-game layouts: `overlay-games.css`; reference frames: `assets/ref/`.
- Skate textures: source images live in `assets/skate/src/`. After changing one, run `python tools/process-skate-textures.py` to rebuild the PNGs in `assets/skate/`.
