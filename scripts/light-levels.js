// light-levels.js v1.3.0 — per-user overlay of 5e light levels (Foundry v14)
// v1.1.0: badge above your tokens with the light level at the token's own elevation.
// v1.1.1: bright/dim judged by true 3D distance to the light (5e spheres), not flat map distance.
// v1.2.0: the per-token label is now a small icon in the token's bottom-right corner (no text, no elevation).
// v1.3.0: the icon is replaced by a labelled pill (Bright / Dim / Dark / Magic dark) under the token's name,
//         drawn above every token so bars, effects and neighbouring tokens can't cover it.
//
// Each grid square is tinted by what Foundry's own lighting says at its centre:
//   bright (yellow)  — inside a light's bright radius, or Global Illumination (with "Bright" ticked) is on
//   dim    (blue)    — inside a light's dim radius, or Global Illumination without "Bright" is on
//   dark   (grey)    — no light reaches it
//   magical darkness (purple) — inside a darkness source (Darkness spell tokens, darkness lights)
// Players only get squares inside their tokens' line of sight. The GM with no token selected sees all.
// Everything is computed on this client. Darkness tokens made by the optional shadow-arts module are
// skipped here, since that module decides per client who sees them.

const MODULE = "light-levels";
const LEVELS = {
  bright: { color: 0xffd84a, alpha: 0.22, label: "Bright light" },
  dim:    { color: 0x3d7bff, alpha: 0.30, label: "Dim light" },
  dark:   { color: 0x14141c, alpha: 0.45, label: "Darkness" },
  magic:  { color: 0x8a2be2, alpha: 0.50, label: "Magical darkness" }
};

let gfx = null;
let labels = null;
let legend = null;

const isOn = () => game.settings.get(MODULE, "enabled");

function classify(point) {
  const fx = canvas.effects;
  for (const s of fx.darknessSources) if (s.active && s.testPoint(point)) return "magic";

  // Global Illumination counts as bright only when the scene's "Bright" box is ticked; otherwise it is dim.
  let level = "dark";
  const global = canvas.environment.globalLightSource;
  if (global?.active) {
    const { min, max } = global.data.darkness;
    const d = fx.getDarknessLevel(point);
    if (d >= min && d <= max) {
      if (global.data.bright > 0) return "bright";
      level = "dim";
    }
  }

  for (const s of fx.lightSources) {
    if (!s.active || s === global || s.constructor.name === "GlobalLightSource") continue;
    // Foundry's test: walls + the light's shape, within its radius vertically.
    if (!s.testPoint(point)) continue;
    // 5e: light reaches a sphere, so use true 3D distance (map distance + height difference).
    const dz = ((point.elevation ?? 0) - (s.data.elevation ?? 0)) * canvas.dimensions.distancePixels;
    const d3 = Math.hypot(point.x - s.data.x, point.y - s.data.y, dz);
    if (d3 <= (s.data.bright ?? 0)) return "bright";
    if (d3 <= Math.max(s.data.dim ?? 0, s.data.bright ?? 0)) level = "dim";
  }
  return level;
}

function cells() {
  const grid = canvas.grid;
  const r = canvas.dimensions.sceneRect;
  const out = [];
  if (grid.isGridless) {
    const s = grid.size;
    for (let x = r.x; x < r.right; x += s) for (let y = r.y; y < r.bottom; y += s) {
      out.push({ center: { x: x + s / 2, y: y + s / 2 }, poly: [x, y, x + s, y, x + s, y + s, x, y + s] });
    }
    return out;
  }
  const a = grid.getOffset({ x: r.x + 1, y: r.y + 1 });
  const b = grid.getOffset({ x: r.right - 1, y: r.bottom - 1 });
  for (let i = a.i; i <= b.i; i++) for (let j = a.j; j <= b.j; j++) {
    const center = grid.getCenterPoint({ i, j });
    const poly = grid.getVertices({ i, j }).flatMap(v => [v.x, v.y]);
    out.push({ center, poly });
  }
  return out;
}

function render() {
  if (!canvas.ready || !gfx || gfx.destroyed) return;
  gfx.clear();
  if (!isOn()) return;

  const sources = [...canvas.effects.visionSources].filter(s => s.active && s.los);
  const restrict = !(game.user.isGM && !sources.length);
  if (restrict && !sources.length) return;
  const elevation = canvas.tokens.controlled[0]?.document.elevation ?? 0;

  const byLevel = { bright: [], dim: [], dark: [], magic: [] };
  for (const { center, poly } of cells()) {
    if (restrict && !sources.some(s => s.los.contains(center.x, center.y))) continue;
    byLevel[classify({ x: center.x, y: center.y, elevation })].push(poly);
  }
  for (const [key, polys] of Object.entries(byLevel)) {
    if (!polys.length) continue;
    gfx.beginFill(LEVELS[key].color, LEVELS[key].alpha);
    for (const p of polys) gfx.drawPolygon(p);
    gfx.endFill();
  }
}

/* Token badges: the light level at each of your tokens, tested at the token's own elevation, so a token on a
   balcony or flying is judged by the light at its height rather than the floor square under it.
   Players: every token they own. GM: the tokens they have selected. */
function badgeTokens() {
  return canvas.tokens.placeables.filter(t => t.visible && t.actor
    && !t.document.getFlag("shadow-arts", "casterActorId")
    && (game.user.isGM ? t.controlled : t.isOwner));
}

function renderBadges() {
  if (!canvas.ready || !labels || labels.destroyed) return;
  for (const c of labels.removeChildren()) c.destroy({ children: true });
  if (!isOn()) return;
  for (const t of badgeTokens()) {
    const key = classify({ x: t.center.x, y: t.center.y, elevation: t.document.elevation ?? 0 });
    labels.addChild(drawLabel(t, key));
  }
}

/* Light label: a pill with the light level's name, in the overlay's colour, centred under the token's
   nameplate. The space for the name is kept even while the name is hidden, so the pill doesn't jump on hover. */
const PILL_TEXT = { bright: "Bright", dim: "Dim", dark: "Dark", magic: "Magic dark" };

function drawLabel(t, key) {
  const s = canvas.dimensions.uiScale;
  const style = CONFIG.canvasTextStyle.clone();
  style.fontSize = 20;
  style.fill = key === "bright" ? 0x1a1a1a : 0xffffff;
  style.strokeThickness = 0;
  style.dropShadow = false;
  const text = new foundry.canvas.containers.PreciseText(PILL_TEXT[key], style);
  text.anchor.set(0.5);

  const w = text.width + 16;
  const h = text.height + 6;
  const bg = new PIXI.Graphics();
  bg.lineStyle(2, key === "dark" ? 0x9a9a9a : 0x000000, 1)
    .beginFill(LEVELS[key].color, 0.95)
    .drawRoundedRect(-w / 2, -h / 2, w, h, h / 2)
    .endFill();

  const pill = new PIXI.Container();
  pill.addChild(bg, text);
  pill.scale.set(s);
  const gap = CONFIG.Canvas.objectBorderThickness * 0.75 * s;
  const nameHeight = t.nameplate?.text ? t.nameplate.height : 0;
  pill.position.set(t.x + t.w / 2, t.y + t.h + gap + nameHeight + (h * s) / 2 + 2 * s);
  return pill;
}

const scheduleRender = foundry.utils.debounce(render, 120);
const scheduleBadges = foundry.utils.debounce(renderBadges, 60);

function showLegend(on) {
  legend?.remove();
  legend = null;
  if (!on) return;
  legend = document.createElement("div");
  legend.id = "light-levels-legend";
  legend.style.cssText = "position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:100;"
    + "display:flex;gap:12px;padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.75);color:#eee;"
    + "font-size:12px;pointer-events:none";
  legend.innerHTML = Object.values(LEVELS).map(l =>
    `<span><span style="display:inline-block;width:10px;height:10px;margin-right:4px;border:1px solid #888;`
    + `background:#${l.color.toString(16).padStart(6, "0")}"></span>${l.label}</span>`).join("");
  document.body.append(legend);
}

function apply() {
  showLegend(isOn());
  render();
  renderBadges();
}

Hooks.once("init", () => {
  game.settings.register(MODULE, "enabled", {
    name: "Show light levels", scope: "user", config: false, type: Boolean, default: false,
    onChange: () => { apply(); ui.controls?.render(); }
  });
  game.keybindings.register(MODULE, "toggle", {
    name: "Toggle light levels overlay", editable: [],
    onDown: () => { game.settings.set(MODULE, "enabled", !isOn()); return true; }
  });
});

Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools.lightLevels = {
    name: "lightLevels", order: 100, title: "Light levels (bright / dim / dark)",
    icon: "fa-solid fa-lightbulb", toggle: true, active: isOn(),
    onChange: (_event, active) => { if (active !== isOn()) game.settings.set(MODULE, "enabled", active); }
  };
});

Hooks.on("canvasReady", () => {
  gfx = new PIXI.Graphics();
  gfx.eventMode = "none";
  canvas.interface.addChildAt(gfx, 0);
  labels = new PIXI.Container();
  labels.zIndex = 1050;
  labels.eventMode = "none";
  canvas.interface.addChild(labels);
  apply();
});
Hooks.on("canvasTearDown", () => { gfx = null; labels = null; });
for (const hook of ["lightingRefresh", "sightRefresh", "controlToken"]) {
  Hooks.on(hook, () => { if (isOn()) { scheduleRender(); scheduleBadges(); } });
}
// Token moved, changed elevation, or finished animating.
Hooks.on("refreshToken", t => { if (isOn() && !t.document.getFlag("shadow-arts", "casterActorId")) scheduleBadges(); });
