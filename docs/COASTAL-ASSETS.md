# Vibe Coast asset credits

Vibe Coast uses original environment geometry and interface art along with the following third party assets. The names and visual designs in the district are fictional.

## Characters

The five rigged characters in `public/coastal/people/` are Vibe Tribe adaptations of CC0 [MakeHuman Community](https://github.com/makehumancommunity) assets:

- Body mesh, age and face morphs, and HM08 default skeleton and skin weights: [MakeHuman 2 source snapshot](https://github.com/makehumancommunity/makehuman2/tree/4f00e666181d086b9e5717eb222e6388a7631920/data). The bundled data is covered by the [asset terms in the MakeHuman license](https://github.com/makehumancommunity/makehuman2/blob/4f00e666181d086b9e5717eb222e6388a7631920/data/licenses/makehuman_license.txt).
- Clothes, hair, shoes, skins and eyes: [MakeHuman System Assets CC0 pack](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip).

The adaptations fit the garments to five adult body shapes, resize textures, and export skinned GLBs with an original procedural movement rig for the game. No MakeHuman application code runs in the game.

To rebuild the models, unpack the system assets into a local source directory. Copy `data/base/hm08/base.obj` from the snapshot to the source directory as `base.obj`. Copy the six `*-young.target` files from `data/target/hm08/macro_age/`, and copy `data/rigs/hm08/default.mhskel` and `default_weights.mhw` as `rig.json` and `weights.json`. Run `python scripts/export-coastal-humans.py --source SOURCE_DIR` with NumPy and Pillow installed. The game needs only the resulting GLB files.

## Environment textures

Poly Haven publishes its [textures under CC0](https://polyhaven.com/license). Vibe Tribe uses resized WebP versions of:

- [Asphalt 02](https://polyhaven.com/a/asphalt_02) diffuse and normal maps
- [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02)
- [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall)
- [Coast Sand 01](https://polyhaven.com/a/coast_sand_01)

The [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/) applies to the credited source assets.
