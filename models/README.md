# The models of the kingdom

Everything in [`../public/world/`](../public/world/) is made here from numbers: no bought models, no photos, no picture generator. It costs nothing and nobody else has rights in it.

| File | What it makes |
|---|---|
| `kit.py` | The building kit: walls, cusped arches, domes, balconies, kiosks |
| `fort.py` | The fort and every building, in all their stages |
| `nature.py` | Shore, hills, trees, crops and the picture of their leaves |
| `beings.py` | People, soldiers, elephants, the dragon |
| `jewels.py` | The treasure room and what lies in it |
| `textures.py` | Sandstone, carvings, marble, inlay, wood, rock and the other surfaces |
| `bake.py` | Puts all together, bakes soft light into every corner, packs `world.bin` |
| `stamp.py` | Writes the number of the files into `world.js`, so devices fetch new ones |
| `blend.py` | Quick pictures of single parts with Blender, only to look at them |
| `three-parts.js` | The parts of three.js for `../public/vendor/three.js` |

```bash
pip install numpy scipy pillow embreex scikit-image fast-simplification
python textures.py ../public/world        # 10 seconds
python bake.py ../public/world 48         # 20 seconds
python stamp.py
cd ../tests && npm test
```

The leaves are made with `python -c "import nature; nature.leaves('../public/world/leaf.webp')"`. `gate.webp` and `fort.webp` are pictures of the finished kingdom that show while it loads.

Lengths are metres; x is east, y is north, z is up, and the lake lies at 0. Three things to know before you change something:

- A part that can come and go (a building, a stage of the palace) has its own name in `bake.py`. `landState` in `app.js` says which ones stand.
- `OPTIONAL_ON_GROUND` lists the parts that throw a soft shade on the ground around them. The app has room for 39.
- The app has room for 160 colours (`tints`) and 13 surfaces.
