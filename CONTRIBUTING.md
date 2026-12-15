# Add your pet to Meme Versus

Start with one habit people recognize. A rabbit who flops over during ear rubs could turn that habit into a belly flop, then doze off in a victory cuddle. Keep every finish playful and harmless. Both pets should leave the match ready for a nap or a rematch.

## 1. Start a branch

Fork the repository on GitHub. Use **Code → Local** on your fork to clone it, then open a terminal in the project folder. Install Node.js with npm. Blender is handy for editing the model.

```sh
git switch -c pet/clover
npm ci
```

Use a unique lowercase name like `clover` for the files. Replace it with your pet’s name throughout these steps.

## 2. Make the artwork

- **Portrait** — Save one original square WebP as `art/clover.webp`. Face the pet straight toward the viewer, with level eyes and both ears in frame. Aim for the ears and chin to span about four fifths of the picture height. A dark background and a bright rim light match the existing portraits. See [the art notes](art/PROMPTS.md). Leave the shared roster sheets intact.
- **Model** — Import a rig such as [Winstony](models/winstony.glb) into Blender and save a local copy under a new name. Use its pivots as a starting point and shape the head, muzzle and body to match your pet. Assign the material named `face` to the head and ears and use `fur` or `skin` on the body.
- **Face texture** — The game also uses your portrait on the model. Open the WebP in Blender’s UV Editor, select the face and ear surfaces and project them from the front. Align the UVs over the entire square, checking the eyes, nose and ear tips. Keep the UVs inside the animal’s outline to avoid dark patches from the background. Name the head surface `head-face`. Align the eye and jaw pivots to the matching features.
- **Export** — Save a glTF Binary to `models/clover.glb`. Include meshes, empties, UVs and active vertex colors. Enable +Y Up. Omit cameras, lights and animation tracks. The game animates the parts directly.

The supplied rigs face −Y in Blender and +Z after export. Keep the feet at floor height, the root at the origin and the model around two units tall. Parent each moving part to its own empty. The front limbs use `armL` and `armR` at the shoulders. The rear legs use `footL` and `footR`. Keep the node names and capitalization shown here. L is on the negative X side.

```text
base
├── footL
├── footR
└── chest
    ├── armL
    ├── armR
    ├── tail                 (optional)
    └── head
        ├── eyeL
        ├── eyeR
        ├── jaw
        ├── earL             (optional)
        └── earR             (optional)
```

[The Blender generator](blender/fighters.py) shows the original naming and pivot positions. Running it in a fresh clone writes nine local Blender files into `blender/` and regenerates the original GLBs. Keep the editable files local. They may include personal filesystem metadata. You can add a pet without changing the generator.

## 3. Add a roster entry

Append an object inside the `pets` array in [src/pets.js](src/pets.js). Add a comma after the previous entry. Keep the original order because the character calls use roster positions.

```js
{
  id: 'clover', name: 'Clover', origin: 'House Rabbit',
  eyes: [220, 282, 407, 286, 43, 36],
  portrait: 'clover.webp', style: 'Heavyweight', color: '#83ecca',
  speed: 3.1, power: 1.12, size: 1.02,
  move: 'Bunny Flop', kind: 'slam', finisher: 'Ear Rubs',
  hint: 'Hop high, then land beside your rival for a bounce.'
}
```

For blinks and sleep, set `eyes` to the two eye centers (left x, left y, right x, right y) followed by one eye’s horizontal and vertical radii. Measure from the top left on a 627 × 627 grid. Multiply the coordinates by 627 divided by your portrait width if you measure on a larger square.

The `id` matches the GLB filename without its extension. The `portrait` field takes the filename including `.webp`, without the `art/` prefix. The `move` field names the special and `kind` chooses its behavior in [src/combat.js](src/combat.js). Start with an existing kind such as `leap`, `blitz` or `slam` and the speed and power of a similar fighter. Describe a signature pose in the pull request. Custom moves or animations need matching code.

Add a line to [PETS.md](PETS.md) explaining the habit behind the move. Credit the artist and, with permission, the pet’s public account. Mark fan creations as unofficial. Use original artwork and sounds you have permission to publish and share. Keep personal details, private links, photos, recordings and source footage out of the repository and pull request. A link to a public reference is enough.

## 4. Test and share

```sh
npm test
npm run build
open dist/index.html
```

The last command opens the game on a Mac. On other systems open `dist/index.html` in a browser. Select your pet on each side in turn. Check that the portrait fits, the feet stay grounded and the eyes blink. Test the special move and play through a win, a loss and a rematch.

Commit the model, portrait, roster change, credits and any related source edits. Leave `dist/`, `node_modules/` and Blender backups out of the commit.

```sh
git add models/clover.glb art/clover.webp src/pets.js PETS.md
git diff --cached --stat
git commit -m "Add Clover and the ear-rub flop"
git push -u origin pet/clover
```

On GitHub, open a pull request from your branch to the original project. Describe the signature habit, who made the artwork, what you have permission to share and which tests you ran. A screenshot of the pet in the game helps reviewers check the pose.
