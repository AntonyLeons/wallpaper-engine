# Eid Mubarak | Crescent Bay

From the workspace root, run `pnpm --filter wallpaper-engine-eid build`, then open
`eid/dist/index.html` directly or load `eid/dist/project.json` in Wallpaper Engine.
Run `pnpm --filter wallpaper-engine-eid test` after building for the offline Chrome checks.

The background switches at 3:4 and 21:10. A centered crop preserves the aspect
ratio of each painting. Canvas draws only light and particles, with a 2.3 megapixel
budget and a 30 FPS default until Wallpaper Engine supplies its frame limit.

## Wallpaper Engine controls

| Property key | Default | Effect |
| --- | --- | --- |
| `greeting` | `off` | Show عيد مبارك with `ar` or Eid Mubarak with `en`. |
| `glow` | 65 | Adjust extra lantern light and crescent glints from 0 to 100. |
| `sparks` | 45 | Adjust drifting sparks from 0 to 100, up to 150 particles. |
| `stars` | On | Toggle animated starlight. |
| `water` | On | Toggle glints along the water reflections. |
| `motion` | 100% | Set animation speed from 0 to 200%. Zero freezes the scene. |

## Artwork

The built-in imagegen tool created the three local PNGs. The dimensions below
are the actual files. Requested dimensions in the prompts were suggestions.
The two variants use the original bay painting as their reference.

### public/bay.png (1672 × 941)

Create a breathtaking cinematic widescreen 16:9 full-bleed desktop wallpaper for Eid, 3840x2160. A tranquil nocturnal fantasy painting of a luminous gold filigree crescent floating above a historic mosque city on a bay. The single elegant slim crescent is the hero, centered horizontally, in the upper middle of the frame with ample space above it, about 37% of the frame height, tips pointing diagonally upward to the right. It is a three dimensional artisan ornament of fine pierced arabesque brass, exquisite interlocking geometric latticework with internal warm candlelight, tiny gilded beads and one small glowing Moroccan lantern hanging by a fine vertical chain from its upper tip into the hollow. Behind it a vast midnight indigo sky with a luminous deep peacock teal gradient at the horizon, a delicate dusting of tiny stars, soft painterly wisps of blue clouds along the outer edges. The distant skyline along the lower third has layered hazy teal mountains, domes and slender spires, warm glowing windows. One grand beautifully detailed Ottoman mosque with terraced domes and pencil minarets on the right bank balances the crescent, smaller buildings on the left, open luminous mist directly below the crescent at the center. The bottom quarter is open lightly rippled dark water with long broken shimmering gold reflections. Frame the far left and far right upper corners with a few exquisitely detailed glowing amber glass and antique pierced gold fanous lanterns hanging from thin chains at varied heights, slightly out of focus in the foreground. Luxurious, serene fine art digital matte painting, richly layered depth, velvety dark edges, subtle atmospheric bloom, crisp intricate details, restrained warm light, beautiful negative space. No words, letters, calligraphy, typography, logos, borders, people or extra moons.

### public/panorama.png (2172 × 724)

Adapt the attached Eid wallpaper to a super ultrawide panoramic 3:1 aspect ratio, 3072x1024. Extend horizontally to the left AND right. Preserve the luminous gold crescent with its single small dangling lantern exactly centered in the middle of the sky, with generous dark clear starry sky above it. Keep the mosque on the right, the luminous waterfront small town on the left, and the full width of reflecting water across the bottom quarter. Continue the city further along both shores, blue mountains behind. Move the hanging foreground lanterns to the outer corners of the new composition. Keep the same level of intricate detail, the teal and midnight blue colors, and the elegant peaceful painterly lighting. No text, no extra moons, no borders. Very wide panoramic horizontal desktop background.

### public/portrait.png (941 × 1672)

Recompose the attached Eid wallpaper into a tall vertical 9:16 portrait monitor wallpaper. Preserve the luminous golden filigree crescent with single small hanging lantern, completely visible, upper middle, about 55 percent of the width with ample starry sky. Keep the mosque visible below it on the right bank, town on the left, fine glowing lanterns hanging from the upper corners. Keep open sky just below the crescent. Keep the luminous reflections and dark rippling water across the bottom quarter. Same exquisitely detailed matte painting style, color palette and light. No text, no borders, no extra moons.
