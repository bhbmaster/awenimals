# Working on Awenimals

Awenimals is a browser fighting game built with plain JavaScript, Three.js and Web Audio. Keep bouts playful. The pets celebrate together after the deciding round. Spell the game **Awenimals** and the tribute cat **Micky**.

## Leave a lesson with each change

- Update nearby comments while changing behavior. Explain the decision, the unit, the coordinate space or the edge case a reader might miss. Delete stale explanations. Skip comments that only repeat the next line.
- For example, when changing projectile speed, explain which clock controls flight and why a reflected shot starts a new trail. Put executable examples of the timing in a test.
- For a new mechanic or control, update [Help](src/help.js), the affected guide tabs in [game.js](src/game.js) and the [README](README.md). Check that labels, costs and keys match what the player sees on keyboard, controller and touch.
- Keep contributor instructions in [CONTRIBUTING.md](CONTRIBUTING.md), animal credits in the README, and sources in [PETS.md](PETS.md), [audio/README.md](audio/README.md) or [art/PROMPTS.md](art/PROMPTS.md) as appropriate. Keep private reference photos, voice memos, local paths and metadata out of public assets.
- For video work, avoid HeyGen. Use a free, natural-sounding AI voice for narration. Ask before using any paid option if no suitable free voice is available.

## Follow a button press

1. [inputs.js](src/inputs.js) converts devices into two seats. [motions.js](src/motions.js) resolves directional sequences relative to the fighter's facing. Keep shared-keyboard and single-player maps separate.
2. [game.js](src/game.js) dispatches the command and samples held inputs for each fixed step. [combat.js](src/combat.js) advances at 120 Hz. Timing values in the simulation are seconds. Keep damage, movement, parries and clash decisions here or in the rule modules it calls. Use [health.js](src/health.js) to convert power to HP after applying modifiers. Rendering speed should never decide a hit.
3. [lessons.js](src/lessons.js) lists the drills for each fighter. Keep drill IDs stable for shared links. [training.js](src/training.js) uses the same attack and hit logic as a battle. Check that Auto advances only after the player lands the full sequence, while Repeat and Demo keep the selected drill. Test misses and interrupted strings as well as the happy path. [training-ui.js](src/training-ui.js) displays the controls for the active device.
4. Match events feed [world.js](src/world.js), [fx.js](src/fx.js) and [audio.js](src/audio.js). Keep those consumers independent of combat randomness. Reuse graphics buffers, honor reduced motion, and dispose of scene resources on arena changes. Screensaver can run indefinitely.

## Know which files move together

- [momentum.js](src/momentum.js) steers each fighter and integrates jumps. Keep walking velocity separate from knockback. [gait.js](src/gait.js) and [contact.js](src/contact.js) adjust only the visible poses. Check starts, stops, nose-to-nose attacks, corners and aerial crossovers from both sides.
- [finish-options.js](src/finish-options.js) handles celebration preferences and sound cues. [celebration.js](src/celebration.js) places the pair after the final bell. [high-five.js](src/high-five.js) aligns the limbs. Check Emmy’s hind paw, Pesto’s flipper, a tall and short pair, and a mirror match. Test the handoff to an exit in Screensaver and to the results menu in Solo.
- [clashes.js](src/clashes.js) decides which moves can meet. [beam-response.js](src/beam-response.js) gives the CPU a chance to answer a visible windup using regular inputs. Compare [clash rates](README.md#measure-beam-clashes) over full battles, reporting all matchups and eligible pairs separately.
- [fight-stats.js](src/fight-stats.js) observes accepted attacks without changing combat or drawing random numbers. [stat-run.js](src/stat-run.js) commits completed battles and [stat-store.js](src/stat-store.js) keeps local records. Test a Next Rival chain, a tower retry, both human seats and a practice reset when changing these paths. Demos and spectator modes must leave player records alone.
- Keep roster order and pet IDs stable. [pets.js](src/pets.js) defines identity and combo lessons. Check [moves.js](src/moves.js), [arsenal.js](src/arsenal.js), [arts.js](src/arts.js) and [traits.js](src/traits.js) for move definitions. Use the [Blender guide](blender/README.md) for models. Running the generator overwrites the selected scenes and GLBs. Back up hand edits and export only the fighters being changed.
- Add an arena at the end of [arenas.js](src/arenas.js). Supply its 16∶9 `art/stageN.webp` preview, lighting, weather, interaction effects, music and share link. The URL uses the name or a one-based number. Source arrays start at zero. Check the picker with arrows and touch.
- Review [launch.js](src/launch.js), [modes.js](src/modes.js) and [setup.js](src/setup.js) together for mode changes. Opening a direct link and choosing the same setup in the menu should agree.
- Register new style sheets in [build.mjs](build.mjs). The offline build embeds assets. The web build loads hashed files relative to the page. Preserve both paths and the license notices.

## Verify and publish

Use Node.js 20 or newer. Install dependencies with `npm ci` in a fresh checkout. Run `npm test` and `npm run build` from the repository root. For combat changes, compare identical seed sets with `node tools/balance.mjs 20 101` and check another set before tuning again.

Open `dist/index.html` offline. Serve `dist/web` locally with `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist/web`. Check the affected feature, pause, resume and return to the roster. For UI changes, check a small landscape viewport, rotation lock and touch. For effects, try Max and Low. Report any device or browser you could only simulate.

This preview lives on `graphics-lab`. Keep generated builds and editable Blender scenes out of source control. Publish the web build to **only** the `graphics-lab/` subdirectory of a clean `gh-pages` checkout. Preserve the main game at the root, older hashed assets and other previews. Follow the [Pages instructions](README.md#publishing-to-github-pages) and verify both URLs after deployment.

When testing graphics, compare the same arena and weather on Max, Medium and Low with tracing on and off. Check a round reset and a collapse exit. The settings and stats use the `awenimals.lab.` prefix to keep the main game’s saves separate.
