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
