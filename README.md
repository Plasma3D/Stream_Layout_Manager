# SF6 Overlay Studio

An animated tournament overlay for Street Fighter 6 in OBS, with a desktop app to run it.

![In-game overlay](screenshots/1-in-game.png)
![Break screen](screenshots/2-break-screen.png)

**16-bit style** (Style & colors → Style: 16-bit):

![16-bit in-game](screenshots/4-retro-in-game.png)
![16-bit break screen](screenshots/5-retro-break.png)

<details><summary>Control app</summary>

![Control app](screenshots/3-control-app.png)
</details>

## Start it (every stream)

Open `dist\SF6 Overlay Studio-win32-x64\SF6 Overlay Studio.exe`.
Start it **before** OBS (or refresh the browser sources once it is open).

- Tip: right-click the exe → *Send to → Desktop (create shortcut)*.
- No Node or browser needed. Match data, saved players and logos are kept in `%APPDATA%\sf6-overlay-studio`.

## OBS setup (one time)

| Source | URL | Size |
|---|---|---|
| In-game overlay | `http://localhost:3005/overlay.html` | 1920 × 1080, above the game capture |
| Break / versus screen | `http://localhost:3005/overlay.html?scene=break` | 1920 × 1080 |

- **Break screen player frames are portrait.** Upload a **Photo** for each player in the app (it is saved with the player). Or turn on *Layout → Player camera holes* and put cams *under* the break source at `170, 222` and `1250, 222`, each `500 × 640` (crop to portrait).
- **In-game camera:** SF6 has no free space for one. Show cams on the break screen instead. If you must use one, use a portrait preset (192 × 108 over the character portrait).
- **SF6 settings:** set the in-game player names to match, since SF6 shows them on the health bars.

## Where things sit (built around the SF6 HUD)

- **Above the health bars (y 0–46):** flag, team logo, `TEAM | NAME [W]`, and the score. They stop at x 750 / 1170 so SF6's own round-win markers ("1 Win" and the round pips) stay visible.
- **Above the timer:** round and BO. This switches to **MATCH PT** when someone is one game from winning.
- **Bottom edge (26 px, between the super meters):** event logo and name, plus optional commentators (left) and social handle (right). You can turn either off in *Layout*.

## Styles

*Style & colors → Style* switches the whole overlay live:

- **Neon:** smooth motion, glow, angled plates.
- **16-bit:** pixel font, pixel window borders, stepped (frame-by-frame) animation, sunset break screen.

Color presets and pickers work with both.

## Hotkeys

| In the app window | Anywhere (OBS focused, Stream Deck) | Action |
|---|---|---|
| `1` / `2` | `Ctrl+Alt+1` / `Ctrl+Alt+2` | P1 / P2 +1 (stops at the BO win count) |
| `Shift+1` / `Shift+2` | `Ctrl+Alt+Shift+1` / `2` | −1 |
| `S` | `Ctrl+Alt+S` | Swap sides |
| `R` | `Ctrl+Alt+R` | Reset scores |
| `N` | `Ctrl+Alt+N` | Next set (scores + [W]/[L] cleared) |
| `H` | `Ctrl+Alt+H` | Show/hide scoreboard |

- Text fields update the overlay on **Enter** or **Update overlay**.
- **Saved players:** every player you use is remembered (team, pronouns, country, team logo, photo). Type a saved name and press Enter, or use **→ P1 / → P2** in *Saved players*. You can export and import the list as JSON.

## Auto score

The app can add games to the score by itself, by reading SF6's own HUD from your OBS game capture.

1. In OBS: **Tools → WebSocket Server Settings → Enable WebSocket server**. Click **Show Connect Info** and copy the password.
2. In the app's **Auto score** card, paste the password, click **Connect** and check your game capture is the selected source.
3. Turn on **Add games to the score automatically**.

How it decides:

- **K.O.:** one health bar empty while the other still has health = that round goes to the other player. This also covers the game-winning round, where SF6 does not light the round marker.
- **Time-out:** the round marker that lights up tells who won.
- **Two rounds = one game.** It stops at the BO limit, and every auto point shows an **Undo** button.
- **Not sure** (for example a final-round time-out): it asks you who won instead of guessing.

Keep the overlay sides the same as in-game (use **Swap**). The capture must be a full 16:9 picture.

## start.gg

1. On start.gg, click your profile picture → **Developer Settings** → **Create new token** (https://start.gg/admin/profile/developer).
2. In the app's **start.gg** card, paste the token and click **Connect**.
   - The token is saved only on this PC (`%APPDATA%\sf6-overlay-studio\startgg.json`).
   - It is never sent to OBS.
3. Paste a tournament or event link and click **Load**. If the tournament has exactly one SF6 event, it is picked automatically.
4. Open sets refresh every 30 seconds. For each set:
   - **Load** fills both players (tag, sponsor, country flag, pronouns), the round and BO, and resets the scores. In Grand Finals it also sets [W]/[L].
   - **On deck** puts the set on the break screen.
5. **Import all players** adds every entrant to *Saved players*. **Use tournament name + logo** brands the overlay.

Scores are not reported back to start.gg; report results there as usual.

## For developers

- `npm start`: run the app from source.
- `npm run package`: rebuild the exe into `dist/`.
- `node server.js --open`: run without the app (browser control panel).
- Add `?bg=sf6` to the overlay URL to preview it over an SF6 reference frame.
