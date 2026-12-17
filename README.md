# Light Levels Overlay

A Foundry VTT module that tints each grid square by its D&D 5e light level, so everyone can see at a
glance where it's bright, dim or dark.

- **Bright** (yellow): inside a light's bright radius, or Global Illumination with "Bright" ticked
- **Dim** (blue): inside a light's dim radius, or Global Illumination without "Bright"
- **Darkness** (grey): no light reaches it
- **Magical darkness** (purple): inside a darkness source

Each of your own tokens also gets a label under its name (Bright, Dim, Dark or Magic dark) showing
the light level it's standing in, measured in 3D at the token's elevation. It's drawn above every token,
so health bars, effects and neighbouring tokens don't cover it.

The overlay is per user: each player turns it on or off for themselves with the **lightbulb** button in
the Token controls. You can also bind a key to it under **Configure Controls**. Players only see squares
in their tokens' line of sight; a GM with no token selected sees the whole scene.

Note: in Foundry, a light's **Dim** value is its total radius, not the extra distance past bright.

## Install

In Foundry: **Add-on Modules → Install Module**, paste this into **Manifest URL**, and click Install:

```
https://github.com/mhyde777/light-levels/releases/latest/download/module.json
```

Then enable **Light Levels Overlay** in your world under **Manage Modules**.

## Requirements

- Foundry VTT 14

## Feedback

Ideas and bugs are welcome: [open an issue](https://github.com/mhyde777/light-levels/issues/new/choose) and pick
**Feature request** or **Bug report**. This module doesn't take code contributions, so please don't
open pull requests.

## License

MIT
