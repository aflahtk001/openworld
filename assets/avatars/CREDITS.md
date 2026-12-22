# Traveler portraits

The game uses modified [MakeHuman Community data](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) and the [MakeHuman system assets CC0 pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The model data and textures are available under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). See the [MakeHuman license](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) for the distinction between software and assets.

- The two adult heads use the hm08 base mesh with young adult macro targets, head shape, chin width, mouth and eyelid targets. The meshes are cropped, triangulated and fitted to the game's neck joint.
- The fitted accessories use high-poly eyes, eyebrow002, eyebrow004, eyelashes01, short02, long01, braid01 and ponytail01. The ponytail is coiled into a bun. `hair.bin` adds afro01, bob02, short01 and short03 in the same format as `portraits.bin`.
- The WebP maps are derived from the young adult male and female diffuse maps, brown_eye and the matching brow, lash and hair textures. The game applies skin, hair and iris colors at runtime.

## Mesh format

`portraits.bin` holds consecutive little-endian records. Each starts with a 16-byte null-padded ASCII part name, followed by three uint16 counts for vertices, indices and position streams. Triangle indices are uint16, UV pairs are normalized uint16 and XYZ triples are int16 in units of 1/50000 meter. The male and female streams share topology. For the face and lashes each base stream is followed by its relative blink offsets.

# Bodies, clothes and hands

`bodies.bin` is made from the same CC0 data: the hm08 base mesh with its default skeleton weights, dressed in male_casualsuit01 (shirt and trousers), male_casualsuit02 (the lighter clothes villagers wear) and shoes01, plus a boot shaft shaped from the calf. The meshes are fitted to the game's joints. `cloth*.webp`, `boots*.webp` and `hands-*.webp` come from the matching diffuse, normal and skin maps, with the colors removed from cloth and leather so the game can dye them.

It starts with four uint16 (parts, outline levels, outline angles, 0), then float32 finger joints for each body and a uint16 table of how far the clothed trunk reaches (1/50000 meter). Each part has a 16-byte name, uint16 vertex and index counts, uint16 indices, uint16 UVs, four uint8 bone numbers and four uint8 weights per vertex, then int16 positions (1/20000 meter) and int8 normals for the male and the female body, padded to four bytes.

# Recorded motion

`motion.bin` is derived from recordings of real people:

- Walking, running, sidestepping and moving backward: the Neutral style of the [100STYLE dataset](https://zenodo.org/records/8127870) by Ian Mason, Sebastian Starke and Taku Komura, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The clips were cut into single strides, averaged, made symmetrical and fitted to the game's skeleton.
- Sitting down, standing up, jumping and standing still: the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), created with funding from NSF EIA-0196217, in Bruce Hahne's BVH conversion. It is free to use.

The file starts with five float32 values for each of eight clips (duration, stride, left foot start, right and left stance share), followed by int16 values in units of 1/8000: eight clips of 48 frames by 44 channels, sitting and rising (33 by 8 each), a jump (29 by 10) and ten seconds of standing sway (40 by 17).
