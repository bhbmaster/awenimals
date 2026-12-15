# Meme Versus

**[Play in your browser](https://bhbmaster.github.io/meme-versus/)** · [Meet the pets](PETS.md) · [Add your pet](CONTRIBUTING.md)

Nine pets, five arenas and one rule for the winner. Cuddle your rival until they fall asleep.

![Micky and Kabosu on the fighter selection screen](preview/roster.jpg)

**For Micky.** The biggest cat had the smallest, sweetest meow. Even a big dog couldn’t shake him out of his loaf. Pick the center tile, hold guard, and listen for his long purr when he wins.

![Micky and Kabosu by the water in Saratoga Springs](preview/spring.jpg)

## Your first match

Press **Enter** to play as Micky against the computer’s Kabosu at Spring in Saratoga Springs. Use **Tab** to switch between choosing your pet and choosing your opponent. **Q** and **E** cycle through Neon Heights, Sakura Steps, Couch Kingdom, Moonlit Cove and Spring.

Fighters appear about 25% smaller at the opening bell. Pull apart to see more of the arena, then dash back in for a close-up. Each pet has its own jump height, weight, air control, gravity and dash. CPU opponents have individual habits and can try their signature combos.

Win by emptying your rival’s health bar or having more health after 60 seconds. A tie sends both pets into an eight-second tiebreaker with one health each. Choose **Next arena** to face another opponent.

### Choose a fighter

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Select a pet | WASD or arrows | Left stick or D-pad | Left stick or D-pad |
| Switch roster side | Tab | Y | Triangle |
| Change arena | Q / E | LB / RB | L1 / R1 |
| Random pet | R | X | Square |
| CPU difficulty | F | Menu | Options |
| Moves and controls | C | B | Circle |
| Fight or confirm | Enter or Space | A | Cross |

Pair your controller and press a button while the browser tab is focused. On a touch screen, tap a pet and use the on-screen controls in the arena. Landscape gives you more space.

The **Voice** button beside the speaker controls occasional ringside calls for Winstony. Try **I** when standing still, then listen to his answer. Toggle the voice from the pause menu to keep music and animal sounds on their own.

### In the arena

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Move left or right | A / D or ← / → | Left stick or D-pad | Left stick or D-pad |
| Jump or double jump | W or ↑ | A or up | Cross or up |
| Duck or evade | S or ↓ | Down | Down |
| Guard or parry | Space | LB | L1 |
| Light strike | J | X | Square |
| Heavy strike | K | Y | Triangle |
| Skill | I | RB | R1 |
| Special | L | B | Circle |
| Enhance an attack | Hold Shift | Hold LT | Hold L2 |
| Pause or resume | Escape | Menu | Options |

- **Move and defend.** Double-tap left or right to dash. Hold duck to slip under high attacks. Duck just before impact to evade one strike, even a mid. Low attacks still connect. Guard just before a hit to parry.
- **Attack low or launch.** Hold duck and tap light to sweep, or tap heavy to launch a rival into the air.
- **Try a combo.** Get close and press **J → J → K → W → J → K**. Press each attack as the previous one lands. Hold toward the other pet when you jump to stay in reach.
- **Check your moves.** Press **C** or pause and choose **Controls**. Use left and right to switch between the move list, combos and control layout.

## Signature moves

The bar below health starts full. Each of the four segments holds 25 points. Land free attacks, guard or time an evade to build meter. Hold **Shift**, **LT** or **L2** to see enhanced moves on the controls strip. Enhanced light gives every pet a two-hit **Flurry** and enhanced heavy gives them an armored **Breaker**. Either costs 25.

| Pet | Skill · free | Special · 100 | Enhanced skill · 50 | Enhanced special · 100 |
| --- | --- | --- | --- | --- |
| Micky | Head Bonk | High Note | Loaf Roll | Lionheart |
| Winstony | Long Look | Tiny Honk · 20 or Mega Honk · 50 | Echo Honk | Hakai |
| Emmy | Hello Hop | Side-Eye Blitz | Double Bounce | Tiny Tornado |
| Bender | Head Tilt | Huh?! | Double Take | Big Question |
| Kabosu | Tail Whip | Much Wow | Such Speed | Very Air |
| Grumpy Cat | Side Glare | Nope. | Vacuum Ride | Hard Pass |
| Pop Cat | Bug Snap | Pop Barrage | Bubble Bounce | Pop Chorus |
| Moo Deng | Knee Nibble | Zoomies | U-Turn | Splash Zone |
| Pesto | Flipper Flick | Belly Flop | Ice Slide | Snow Day |

### Signature combos and traits

Press **C** and choose **Combos** for your current input device. The yellow entry belongs to your fighter. Get close, start with full meter and press the next button as the previous move lands. Hold toward the opponent when chasing into the air. Wait for the second hit of **Double Bounce** or **Very Air** before jumping.

| Pet | Keyboard combo | What to try |
| --- | --- | --- |
| Micky | **Bonk & Purr** · J → J → I → L | His loaf stops chip damage and pushback. High Note restores up to eight health on a clean hit. |
| Winstony | **Honk Twice** · J → J → Shift+I | Tap L for a tiny honk, hold L for a big one. A parry fills his meter for Hakai. |
| Emmy | **Sky Bounce** · Shift+I → W → J → K | On a double jump, land a light strike to unlock a third jump. |
| Bender | **What Now?** · I → K → L | Start with Head Tilt to freeze a rival in place for longer. |
| Kabosu | **Such Air** · J → J → Shift+L → W → J → K | Evade a strike, then jump within a second to bound toward your rival. |
| Grumpy Cat | **Evil Eye** · J → I → K | Block a hit and your next standing heavy starts faster for two seconds. |
| Pop Cat | **Double Snap** · I → W → J → I | Catch a jumping rival with Bug Snap for 15 extra meter. |
| Moo Deng | **Knee Chase** · I → L → W → J → K | Land beside a standing rival to push them back. Guard stops the splash. |
| Pesto | **Snowstorm** · J → I → Shift+L | Double jump to float down, then attack to end the float. |

**Emmy’s flips** work with Shift+W, LT+A on Xbox or L2+Cross on PlayStation. Hold away from your rival for a backflip. Her second jump also flips. Try her Tiny Tornado with Shift+L for five quick hits.

## Run locally

Use a recent browser with WebGL 2. To build from source, install Node.js 20 or newer with npm. The repository includes the exported models, so Blender is optional.

```sh
npm ci
npm test
npm run build
open dist/index.html
```

The last command is for macOS. You can also double-click the built HTML file. It contains the models, textures, fonts, game logic, recordings and music. Once built, it plays offline.

## Add a pet

The [contribution guide](CONTRIBUTING.md) walks through adapting a Blender rig, painting a portrait, choosing moves and opening a pull request. The [reference notes](PETS.md) pair each animal’s real habits with animation ideas.

To inspect a single fighter in Blender on macOS, run this in a clean checkout. It creates a local editable scene and **replaces the selected GLB**. Omit `-- micky` to regenerate all nine fighters.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --threads 4 --python blender/fighters.py -- micky
open blender/micky.blend
```

## Credits

The game uses Three.js, animated Blender rigs, original stages, edited animal recordings and synthesized music and effects. The recordings are stand-ins for the pets. Micky’s voice mixes a three-week-old kitten’s call with a cat’s meow. The optional ringside lines use a stock synthetic voice with original dialogue. See the [audio credits](audio/README.md). The [art notes](art/PROMPTS.md) describe the generated portraits, coat texture and Spring backdrop. This is an unofficial fan project. The original pet accounts and institutions have not endorsed it.

Three.js is distributed under its [MIT license](THREE-LICENSE.txt). [Anton](fonts/anton-LICENSE.txt), [Barlow](fonts/barlow-LICENSE.txt), [Barlow Condensed](fonts/barlow-condensed-LICENSE.txt) and [IBM Plex Mono](fonts/ibm-plex-mono-LICENSE.txt) are distributed under the SIL Open Font License.
