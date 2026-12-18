# Comparing the fighters

[Open the gallery](https://bhbmaster.github.io/awenimals/graphics-lab/compare/) or run `npm run build` from the project root and open `dist/compare.html`. The gallery contains snapshots. Updating the game does not regenerate the pictures or sound samples.

## Pictures

The left side (**Before**) uses [Main at 347b494](https://github.com/bhbmaster/awenimals/tree/347b494) on Max. The right side uses [Graphics Lab at 4c6491e](https://github.com/bhbmaster/awenimals/tree/4c6491e) on Max with screen-space ray tracing enabled. This compares the complete lighting and rendering changes together. To isolate tracing, pause a live Lab match and switch tracing off and on.

Each pair comes from the game’s WebGL canvas at 1440 × 1080. For a new capture, load the same fighter and clear arena on both builds. Hide the rival and their shadow. Use the idle time and camera in [shots.json](shots.json), verify the eyes and paws line up, and export both frames to WebP. The two numbers in `face` locate the zoom center as fractions of width and height from the top left. Leave exposure and color grading in the hands of each renderer.

## Audio

The stereo WAV clips use the game’s own Web Audio mix with the music off. Render the same move on both builds with a fixed random seed so pitch variation does not skew the comparison. Store one Main clip when the cue is unchanged. Set `changed` and add a Lab clip when there are two versions to compare.

**New audio** shows 15 of 16 fighters. Honey Badger keeps the original clip. Listen for Bender’s question, Micky’s rising meow, Harambe’s chest grunts and Punch’s four-beat chatter. Listen for Winstony’s four honks and the recorded cat and dog calls on attacks. Micky’s beam chant and Winstony’s Hakai stay unchanged.

For [Kitty Cat](../../audio/README.md#kitty-cat), play **Cat Dance** (`dance`, meows) followed by **Disco Fever** (`disco`, dances). Let each original two-bar refrain finish at 140 BPM. Repeating the same move within ten seconds plays the shorter Main line.

Run `node --test tests/lab-gallery.test.js` before publishing. The web build loads images as they approach the viewport and waits for a tap to load audio. The standalone gallery includes all files for offline use.
