# Deadfall Protocol — 3D Zombie FPS

A browser-based 3D first-person shooter built with **Three.js + Vite**. You are the last
operator holding the line against wave after wave of zombies — across three maps, with
three weapons, headshot multipliers, pickups, and a living menu backdrop.

## Play locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build (outputs to `dist/`):

```bash
npm run build
npm run preview    # preview the production build
```

Requires Node 18+. Desktop + mouse/keyboard recommended (basic touch controls included).

## Deploy on Vercel via GitHub (3 minutes, free)

1. **Push to GitHub** — create a new repo and push this folder:
   ```bash
   git init
   git add .
   git commit -m "Deadfall Protocol — 3D zombie FPS"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. **Import on Vercel** — go to [vercel.com](https://vercel.com) → *Add New → Project* →
   import your GitHub repo.
3. **Deploy** — Vercel auto-detects the included `vercel.json` ( framework: Vite,
   build: `npm run build`, output: `dist/` ). Just click **Deploy**.
4. Every push to `main` on GitHub will auto-deploy a fresh version.

No environment variables or server code are needed — it's a fully static site.

## Zombie faces — upload them on the website

Faces are **uploadable directly in the game menu** (*02 · Zombie Faces*), and every
upload goes through the **Crop Studio**:

- Click **▲ Upload** on any slot, the big **Upload Faces** button (1–6 images at
  once — files named `faceN.*` land in slot N automatically), or simply
  **drag & drop** images onto a slot.
- **Face Crop mode** — zoom/pan/drag a square crop (live oval guide + head preview).
  The photo is warped around a spherical 3D head — blended into skin, ears, hair
  cap and back-of-head hair — so it wraps the model instead of sitting flat.
- **Full Model mode** — frame a whole person: the site samples the shirt, pants,
  skin and hair colours from the photo, prints the photo's own clothes onto the
  zombie's torso and legs (wrap-around textures), and derives the face crop from
  the head region. Zombies in that slot wear your outfit.
- Either way the result applies immediately and is **saved on that device**
  (localStorage), so it's still there next visit. **Reset** restores the shipped face.
- Because the deployed site is static, uploads live in the visitor's browser.
  To make an uploaded face appear for *every* player: use **▼ Save faceN.png**
  on the slot, put the downloaded file in **`public/faces/`**, commit & push —
  Vercel redeploys it automatically. (Files dropped straight into
  `public/faces/` also work; extensions tried: `png → jpg → jpeg → webp`.)
- Missing files fall back to generated placeholder faces, so the game always runs.
- Regenerate the bundled placeholder faces any time with:
  `python scripts/generate_placeholder_faces.py` (requires Pillow).

## Maps

| Map | Theme | Notes |
| --- | --- | --- |
| **Dead City** | Overcast downtown ruins | Buildings, wrecks, alleys. Shotgun-friendly. |
| **Dustfall Compound** | Desert military base, golden hour | HQ, depots, watchtowers, helipad, open lanes. |
| **Westfield University** | Autumn campus | Clock tower, library, lecture rotunda, fountain quad, basketball court, falling leaves. |
| **Hollowcreek** | Night graveyard | Dense fog, dead trees, mausoleum. Flashlight on by default. |

All maps are built large (130–155 m across) with long sight-lines and plenty of
flanking routes — and the horde spawns at the far gates, so you have ground to trade
for time. Main buildings are **enterable**: hollow interiors with real doorways,
furnished rooms (library stacks, dorm bunks, ops tables, sarcophagi…), and a light
that follows you indoors — good for a last stand, if you can hold the door.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| Mouse | Look |
| `LMB` | Fire |
| `RMB` | Aim down sights |
| `Shift` | Sprint |
| `Space` | Jump |
| `Ctrl` / `C` | Crouch |
| `R` | Reload |
| `1` `2` `3` / Wheel | Rifle / Shotgun / Pistol |
| `F` | Flashlight |
| `M` | Mute |
| `Esc` | Pause |

**Zombies:** Walkers shamble, Runners sprint, Crawlers stay low and fast, Brutes tank
damage. They cut toward where you're heading, lunge when they close in, speed up in
packs, and swipe faster the meaner they get. Halfway through every wave a **mid-wave
surge** punches through the perimeter and spawns hostiles inside the map around you.
Headshots deal 3× damage. Zombies drop ammo and medkits (scarcer than they used to be).
Health regenerates after 6 s out of combat. Waves scale hard in count, speed and
toughness — survive as long as you can; your best score per map is saved locally.

**Arsenal progression:** you start with the **M9 pistol**. Kills and wave clears earn
XP (saved between sessions): the **M870 shotgun unlocks at Level 2** and the **AR-15
rifle at Level 3** — including mid-run, with a level-up banner when it happens. Locked
weapons show in the HUD slots and are refused with a "LOCKED" message until earned.
Aim-down-sights shows a working gunsight (red-dot optic on the rifle, bead on the
shotgun, post on the pistol) centred on your point of aim.

**Music player:** the menu has a built-in YouTube music player — paste any YouTube
link or video ID, press play, and it keeps playing while you fight (some videos
disable embedding and will report an error). Presets for lofi radio and 80s pop
are included.

## Project structure

```
index.html            UI: menu, HUD, pause/game-over screens
src/main.js           Game loop, player controller, shooting, waves, HUD, minimap
src/maps.js           The 3 maps (geometry, colliders, spawns, lighting)
src/zombie.js         Procedural zombie models + animation, 4 zombie types
src/weapons.js        Weapon stats + first-person viewmodels (rifle/shotgun/pistol)
src/faces.js          Face texture loading from public/faces/ (+fallbacks)
src/textures.js       Procedural canvas textures (asphalt, facades, sand, wood…)
src/audio.js          Synthesized SFX (gunfire, groans, wind) — no audio files
public/faces/         face1…face6.png/jpg — YOUR zombie faces go here
scripts/              Placeholder face generator
vercel.json           Vercel deployment config
```

## Tech notes

- Everything is procedural: textures are drawn on canvas at runtime, zombies and
  weapons are built from primitives and animated in code, and all sound is
  synthesized with WebAudio — so the repo is tiny and deploys instantly.
- Realistic feel: ACES tone mapping, soft shadows, fog, per-map sun/moon lighting,
  muzzle flash + tracers + impact particles, camera bob/shake/recoil, ADS, a live
  minimap, and hitmarkers.
