# Meme Versus

**[Play in your browser](https://bhbmaster.github.io/meme-versus/)** · [Meet the pets](PETS.md) · [Add your pet](CONTRIBUTING.md)

Nine pets, four arenas, and one rule for the winner. Cuddle your rival until they fall asleep.

![Micky and Kabosu on the fighter selection screen](preview/roster.jpg)

**For Micky.** The biggest cat had the smallest, sweetest meow. Even a big dog couldn't shake him out of his loaf. Pick the center tile, hold guard, and listen for his long purr when he wins.

## First match

The game opens on Micky versus Kabosu. Press Enter for a single-player round against the computer. Select **CPU** or press Tab to pick the other fighter. Choose Easy, Normal or Hard at the top. Q and E cycle through Neon Heights, Sakura Steps, Couch Kingdom and Moonlit Cove.

Win by emptying the other pet's health bar or having more health after 60 seconds. A tie goes to an eight-second tiebreaker. Try a rematch or choose **Next arena** for another opponent.

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Select or move | Arrow keys or WASD | Left stick or D-pad | Left stick or D-pad |
| Switch roster side | Tab | Y | Triangle |
| Change arena | Q / E | LB / RB | L1 / R1 |
| Random pet | R | X | Square |
| Start or confirm | Enter | A | Cross |
| Jump and double jump | W, Up or Space | A | Cross |
| Guard | S or Down | LB or Down | L1 or Down |
| Light strike | J | X | Square |
| Heavy strike | K | Y | Triangle |
| Special | L | B | Circle |
| Pause | Escape | Menu | Options |

Press C to see the selected fighter's moves. F changes difficulty from the roster. To connect a controller, pair it with your computer and press a button while the game is focused. On a touch screen, use the controls in the arena. Landscape gives you more space.

**Try a combo.** Move in close and tap J, J, K. Jump as the last hit launches your opponent, then tap J in the air. Double-tap a direction to dash. Guard just before an attack to parry. Guard + light sweeps low. Guard + heavy launches.

## Special moves

The small bar below health starts full and recharges during combat. Most specials use a full bar.

| Pet | Special | What to try |
| --- | --- | --- |
| Micky | High Note | Meow for a shock wave. A clean hit restores up to eight health. His loaf guard absorbs chip damage and knockback. |
| Winstony | Hakai | Tap special for a quiet honk or hold it for a loud one. Guard + special at full charge releases a purple burst. A perfect guard refills his meter. |
| Emmy | Side-Eye Blitz | Bound across the floor for three fast shoulder bumps. |
| Bender | Huh?! | Stun the other pet, then dash in for a combo. |
| Kabosu | Much Wow | Spin into an airborne pounce. |
| Grumpy Cat | Nope. | Time a counter to catch an incoming strike. |
| Pop Cat | Pop Barrage | Follow three traveling pops into close range. |
| Moo Deng | Zoomies | Charge through a hit and bounce your rival up. |
| Pesto | Belly Flop | Leap and land beside a grounded opponent. |

## Run locally

Use a recent browser with WebGL 2. For the source build, install Node.js 20 or newer and npm.

```sh
npm ci
npm test
npm run build
open dist/index.html
```

The last command is for macOS. You can also double-click the built HTML file. It contains the models, textures, fonts, game logic, and original synthesized sound. Once built, it plays offline.

## Contribute

Follow the [pet guide](CONTRIBUTING.md) to bring a pet to the roster with a portrait, Blender model, personality, and move. Submit a pull request. Keep private photos and raw Blender files off GitHub. The [reference notes](PETS.md) distinguish real habits from the game's interpretations.

The Blender generator in `blender/fighters.py` creates the original nine rigs. It writes local Blender files and replaces the generated GLBs. Run it in a fresh checkout to avoid overwriting edits.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/fighters.py
```

The game uses Three.js and original procedural stages. Portraits and face textures were made with [image generation](art/PROMPTS.md). The voices are synthesized interpretations. This is an unofficial fan game. The original pet accounts and institutions have not endorsed it.

Three.js is distributed under its [MIT license](THREE-LICENSE.txt). [Anton](fonts/anton-LICENSE.txt), [Barlow](fonts/barlow-LICENSE.txt) and [Barlow Condensed](fonts/barlow-condensed-LICENSE.txt) are distributed under the SIL Open Font License.
