# Yuletide | Christmas Cabin & Snowfall

A Canvas 2D wallpaper set beside a frozen alpine pond on Christmas Eve. The painted chalet and forest sit beneath a live moonlit sky with drifting snow and northern lights.

## Features

- **4 Winter Palettes**: Classic Noel, Nordic Frost, Hearth & Ember, and Silent Night.
- **Layered Winter Scene**: Snow-capped alpine mountains, evergreen pine forests, glowing multi-pane cabin windows, curling chimney smoke, a decorated outdoor Christmas tree with twinkling fairy lights and star topper, wrapped presents, and shimmering frozen pond reflections.
- **Multi-Layered Snowfall & Interactivity**: Configurable snow density, speed, and wind strength; mouse depth parallax, warm pointer lantern glow, and click/tap starlight flurry bursts.
- **Optional Northern Lights & Santa's Sleigh**: Toggleable undulating aurora borealis and periodic Santa's sleigh & reindeer silhouette gliding across the moonlit sky.
- **Audio Reactivity**: Fairy lights, hearth glow, aurora, and two optional frozen-pond audio visualizers (*Festive Garland Lights* and *Aurora Ice Wave*). The visualizers fade out during silence.
- **Refined Holiday Clock HUD**: Optional digital clock with 12h/24h format, seconds, live Christmas countdown, media title display, 8 presets + custom positioning, and taskbar offset.
- **Offline & Responsive**: Self-contained production `dist/index.html` with zero external network requests, supporting 16:9, 16:10, 21:9, 32:9, portrait, and 4K displays.

## Development & Build

```bash
pnpm --filter wallpaper-engine-yuletide dev
pnpm --filter wallpaper-engine-yuletide typecheck
pnpm --filter wallpaper-engine-yuletide build
pnpm --filter wallpaper-engine-yuletide generate:preview
```

## Reddit video preview

Run `pnpm --filter wallpaper-engine-yuletide generate:video` after building to export a 20-second, 1920 × 1080, 30 FPS H.264/AAC video to `yuletide/.temp/yuletide-reddit.mp4`. Pass an output path after the command to save elsewhere. FFmpeg is required on PATH. The video uses the live wallpaper with a fixed clock, seeded animation, and an original synthesized bell soundtrack. The poster and soundtrack are saved alongside the video and stay outside the production build.

## Landscape artwork

Vite embeds [alpine-noel.webp](src/alpine-noel.webp) in the offline build. The sharpened 1942 × 809 illustration was upscaled with Lanczos resampling to 3884 × 1618 for high-density displays. The four palettes share one illustration. `Landscape.ts` grades its cool tones when the preset changes. Light, smoke and reflection positions in `WinterSceneRenderer.ts` use the original 1942 × 809 coordinates.

<details>
<summary>Sharpening prompt for the built-in image generator</summary>

Use case: precise-object-edit. Image 1 is the edit target. Produce a faithful 4K 3840 x 1600 high-resolution remaster of this panoramic illustration for a large desktop, with the exact same proportions, framing and composition. Upscale and improve fine edge definition only. Preserve the painterly brushwork, original color balance, brightness, contrast, and every object and detail at the identical normalized coordinates. Make the snowy branches, snow-covered ridges, timber grain, individual tiny lights on the tree, garland, window mullions and rippled ice reflections sharper and cleaner when viewed at full size. Preserve the gauzy blue sky. No extra elements, no new lights, no text, no moon, no snowflakes or smoke, no halos, no cropping or changes to the arrangement. Render at maximum 4K resolution.

</details>

<details>
<summary>Original illustration prompt for the built-in image generator</summary>

Use case: illustration-story. Wide panoramic desktop wallpaper background, 2.4:1 composition, maximum resolution, edge to edge art. An exceptionally beautiful hand-painted Christmas Eve in a snowy alpine wilderness at deep blue hour, viewed straight across a still frozen lake. Premium cinematic animation background painting, painterly gouache, meticulous shapes, soft atmospheric depth, richly textured brushwork and crisp fine details. Deep sapphire, peacock blue and cool luminous periwinkle snow against sumptuous glowing amber honey, vermilion and warm white lights. Serene, nostalgic, magical.
Composition is essential: In the middle distance on the far shore, group the TWO main subjects closely together at the center of frame. At 57% across, a charming warmly lit timber chalet in three-quarter view, steep snow piled gables and a stone chimney, softly radiant golden mullioned windows, festive evergreen garlands with red bows and tiny warm fairy lights tracing the eaves, porch with a red door and wreath, amber light spilling over the snowy steps. Just to its left at 42% across, a splendid tall outdoor fir Christmas tree, snow on the boughs, decorated with strings of sparkling golden lights and ruby ornaments, one bright gold five-pointed star on top and little wrapped gifts at its foot. They occupy together only the central 34% of the width. Their bases are 68% down from the top. Lanterns along rustic split rail fences leading away on either side. A few softly lit distant cottages nestled in the hills on the left. Layers of snowy dark evergreen forests and misty jagged snow peaks recede in the distance either side of the cabin. Tall snow-laden firs framing both outer edges. Keep top third open, a vast clean deep midnight indigo sky fading to soft turquoise at the horizon, faint painterly wisps of clouds and sparse pinprick stars. Bottom quarter is a dark quiet glossy ice pond with broken, shimmering vertical gold reflections of the windows and tree. Some dark blue banks of snow on either outer corner. No lettering, no borders, no text or UI. No moon, no aurora, no people or animals, no falling snow, no smoke (will animate those separately).

</details>
