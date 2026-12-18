# Traveler portraits

The game uses modified [MakeHuman Community data](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) and the [MakeHuman system assets CC0 pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The model data and textures are available under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). See the [MakeHuman license](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) for the distinction between software and assets.

- The two adult heads use the hm08 base mesh with young adult macro targets, head shape, chin width, mouth and eyelid targets. The meshes are cropped, triangulated and fitted to the game's neck joint.
- The fitted accessories use high-poly eyes, eyebrow002, eyebrow004, eyelashes01, short02, long01, braid01 and ponytail01. The ponytail is coiled into a bun.
- The WebP maps are derived from the young adult male and female diffuse maps, brown_eye and the matching brow, lash and hair textures. The game applies skin, hair and iris colors at runtime.

## Mesh format

`portraits.bin` holds consecutive little-endian records. Each starts with a 16-byte null-padded ASCII part name, followed by three uint16 counts for vertices, indices and position streams. Triangle indices are uint16, UV pairs are normalized uint16 and XYZ triples are int16 in units of 1/50000 meter. The male and female streams share topology. For the face and lashes each base stream is followed by its relative blink offsets.
