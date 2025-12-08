<<<<<<< HEAD
# FPS Game

A small browser-based 3D FPS demo using Three.js.

Quick start

- Place model files under `assets/models/` (for example, `enemy.glb`, `ac_unit.glb`).
- Open `index.html` in a modern browser (or serve the folder with a local static server).

Recommended local workflow (PowerShell):

```powershell
# in project root (where index.html is)
git init
git add .
git commit -m "Initial commit"
# add your remote (example provided by you):
git remote add origin https://github.com/Liladizilla/fps_game.git
git branch -M main
git push -u origin main
```

If you plan to store large `.glb` files, consider using Git LFS:

```powershell
# install git-lfs (once)
git lfs install
# track glb files
git lfs track "*.glb"
# commit .gitattributes then push
```

Notes

- The game is plain HTML/CSS/JS using Three.js. If you use modules or a bundler, update the README accordingly.
- If you want, I can add a small `package.json` + `live-server` script to make serving easier.
# FPS Game — Design & Gameplay

Overview
- A fast-paced first-person shooter that emphasizes movement, map control, and tactical weapon choice. Encounters reward accurate aim and positioning; momentum and map knowledge create opportunities for advanced play.

Player Mechanics
- Movement: Standard WASD locomotion with sprint and optional crouch for tighter strafing and smaller hitbox.
- Aiming: Smooth mouse-look with sensitivity settings. Precision is rewarded — headshots and center-mass hits deal increased damage.
- Health & Damage: Players have a finite health pool. Certain weapons inflict varying damage types (instant, damage-over-time) and have different effective ranges.

Weapons & Items
- Weapon Classes: Melee, pistols, rifles, and heavy weapons. Each class balances rate-of-fire, recoil, damage, and magazine size.
- Pickups: Ammo and health pickups are distributed across maps to encourage movement and strategic control of high-value zones.
- Attachments/Modifiers: Weapons may include simple modifiers that alter recoil, accuracy, or damage at the cost of handling or weight.

Combat Systems
- Recoil & Re-centering: Sustained fire increases recoil; weapon bloom or recoil patterns require short bursts for accuracy.
- Hit Registration: Projectiles register hits on collision; hit location modifies damage output.
- Cover & Line-of-Sight: Map geometry provides cover opportunities; peeking and pre-aiming are core tactics.

Enemies & AI
- Enemy Types: Standard grunts with basic pathing, patrols that follow set routes, and tougher elites that flank and use cover.
- AI Behavior: Enemies react to player noise and sightlines, pursue when alerted, and attempt to use cover intelligently.

Map & Flow
- Objectives: Maps can be arena-based or objective-driven; common objectives include area control and item retrieval.
- Flow Design: Maps are designed with multiple routes, sightlines, and choke points to support varied playstyles.

Scoring & Progression
- Score: Points are awarded for eliminations, objective completion, and assists. Multipliers exist for streaks and skillful play.
- Rewards: Progression is cosmetic or meta-level only; gameplay balance is preserved by keeping core mechanics consistent.

Audio & Visual Feedback
- Audio Cues: Distinct sounds for footsteps, weapon fire, and pickups support situational awareness.
- Visual Feedback: Hit indicators, blood splatter, muzzle flashes, and screen shake provide immediate combat feedback without obscuring gameplay.

Design Principles
- Skill-First: The game prioritizes player skill through precise aim, movement, and map knowledge.
- Readability: Visual and audio signals are designed to be clear and informative so players can make fast tactical decisions.
- Emergent Play: Systems are tuned to allow emergent strategies (e.g., movement cancels, grenade bounces) without breaking core balance.

Notes
- This document focuses exclusively on how the game works at a systems and player-experience level. Implementation and build/run instructions are intentionally omitted.
=======
# FPS Game

A small browser-based 3D FPS demo using Three.js.

Quick start

- Place model files under `assets/models/` (for example, `enemy.glb`, `ac_unit.glb`).
- Open `index.html` in a modern browser (or serve the folder with a local static server).

Recommended local workflow (PowerShell):

```powershell
# in project root (where index.html is)
git init
git add .
git commit -m "Initial commit"
# add your remote (example provided by you):
git remote add origin https://github.com/Liladizilla/fps_game.git
git branch -M main
git push -u origin main
```

If you plan to store large `.glb` files, consider using Git LFS:

```powershell
# install git-lfs (once)
git lfs install
# track glb files
git lfs track "*.glb"
# commit .gitattributes then push
```

Notes

- The game is plain HTML/CSS/JS using Three.js. If you use modules or a bundler, update the README accordingly.
- If you want, I can add a small `package.json` + `live-server` script to make serving easier.
>>>>>>> origin/main
