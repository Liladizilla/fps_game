<<<<<<< HEAD
let scene, camera, renderer;
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let canJump = false;
let velocity = new THREE.Vector3();
let direction = new THREE.Vector3();
const enemies = [];
const pickups = [];
const obstacles = []; // meshes/groups enemies should avoid
const windowMeshes = []; // windows to animate emissive flicker
// Pathfinding grid (will be initialized after buildings/walls created)
let grid = null;
const GRID_CELL = 50; // coarse cell size
const GRID_HALF = 1000; // must match perimeter
let flowfield = null; // flowfield vectors for efficient horde movement
let flowfieldGoal = null; // last goal used for flowfield

let prevTime = performance.now();
const playerHeight = 10;
const moveSpeed = 400.0; // units per second
const jumpSpeed = 300;
 
// Model loading / animation mixers
const mixers = [];
let gltfLoader = (typeof THREE !== 'undefined' && THREE.GLTFLoader) ? new THREE.GLTFLoader() : null;
let enemyTemplate = null;
let enemyAnimations = [];
let acPrefab = null;

const instructions = document.getElementById('instructions');
let controlsEnabled = false;

// Player stats
let health = 100;
let score = 0;

// Weapons system
const weapons = [
    { name: 'Rifle', damage: 25, ammo: 30, reserve: 90, maxAmmo: 30, fireRate: 150, range: 800 },
    { name: 'Pistol', damage: 12, ammo: 12, reserve: 48, maxAmmo: 12, fireRate: 250, range: 500 },
    { name: 'Shotgun', damage: 60, ammo: 8, reserve: 32, maxAmmo: 8, fireRate: 700, range: 200 },
    { name: 'Sniper', damage: 120, ammo: 5, reserve: 20, maxAmmo: 5, fireRate: 1200, range: 1500 }
];
let currentWeapon = 0;
let lastShot = 0;

const raycaster = new THREE.Raycaster();

let yawObject, pitchObject;

init();
animate();

function init() {
    // Gradient skybox
    const skyGeo = new THREE.SphereGeometry(3000, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: {
            topColor: { value: new THREE.Color(0x87ceeb) },
            bottomColor: { value: new THREE.Color(0x223344) },
            offset: { value: 400 },
            exponent: { value: 0.8 }
        },
        vertexShader: `varying vec3 vWorldPosition;
        void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
        fragmentShader: `uniform vec3 topColor;
            uniform vec3 bottomColor;
            uniform float offset;
            uniform float exponent;
            varying vec3 vWorldPosition;
            void main() {
                float h = normalize(vWorldPosition + offset).y;
                gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h,0.0), exponent), 0.0)), 1.0);
            }`,
        side: THREE.BackSide,
        depthWrite: false
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene = new THREE.Scene();
    scene.add(sky);
    scene.fog = new THREE.Fog(0x87ceeb, 0, 2000);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 1, 5000);

    // Use yaw/pitch objects to rotate the camera like typical FPS controls
    yawObject = new THREE.Object3D();
    pitchObject = new THREE.Object3D();
    pitchObject.add(camera);
    yawObject.add(pitchObject);
    yawObject.position.y = playerHeight;
    scene.add(yawObject);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    document.body.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    // improved lighting: hemisphere + directional for soft sky lighting
    const hemi = new THREE.HemisphereLight(0x87ceeb, 0x444444, 0.6);
    scene.add(hemi);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(200, 400, 100);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -500;
    directionalLight.shadow.camera.right = 500;
    directionalLight.shadow.camera.top = 500;
    directionalLight.shadow.camera.bottom = -500;
    directionalLight.shadow.mapSize.set(2048, 2048);
    scene.add(directionalLight);

    createGround();
    // start loading models and prefabs (if loaders are available)
    loadModelsAndPrefabs();
    createWeaponModel();
    spawnEnemies(8);

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onMouseClick);
    instructions.addEventListener('click', () => {
        instructions.classList.add('hidden');
        document.body.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
        controlsEnabled = document.pointerLockElement === document.body;
    });

    window.addEventListener('resize', onWindowResize);

    updateHUD();
}

function createGround() {
    const geometry = new THREE.PlaneGeometry(2000, 2000);
    const material = new THREE.MeshLambertMaterial({ color: 0x228833 });
    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // Add perimeter wall and buildings for a more realistic scene
    createPerimeterWall(1000, 80);
    createBuildings(30);
}

function createPerimeterWall(halfSize = 1000, height = 80) {
    const wallThickness = 20;
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x555555 });

    // front/back
    const horizGeo = new THREE.BoxGeometry(halfSize * 2 + wallThickness * 2, height, wallThickness);
    const front = new THREE.Mesh(horizGeo, wallMat);
    front.position.set(0, height / 2, -halfSize - wallThickness / 2);
    front.receiveShadow = true;
    scene.add(front);
    obstacles.push(front);
    const back = new THREE.Mesh(horizGeo, wallMat);
    back.position.set(0, height / 2, halfSize + wallThickness / 2);
    back.receiveShadow = true;
    scene.add(back);
    obstacles.push(back);

    // left/right
    const vertGeo = new THREE.BoxGeometry(wallThickness, height, halfSize * 2 + wallThickness * 2);
    const left = new THREE.Mesh(vertGeo, wallMat);
    left.position.set(-halfSize - wallThickness / 2, height / 2, 0);
    left.receiveShadow = true;
    scene.add(left);
    obstacles.push(left);
    const right = new THREE.Mesh(vertGeo, wallMat);
    right.position.set(halfSize + wallThickness / 2, height / 2, 0);
    right.receiveShadow = true;
    scene.add(right);
    obstacles.push(right);
}

function createBuildings(count = 20) {
    const baseColors = [0x8d8d92, 0xa0a0a8, 0x6f6f74, 0xbdbdbd];
    for (let i = 0; i < count; i++) {
        const w = 40 + Math.random() * 160;
        const d = 40 + Math.random() * 160;
        const h = 40 + Math.random() * 360;
        const x = (Math.random() - 0.5) * 1600;
        const z = (Math.random() - 0.5) * 1600;

        const building = new THREE.Group();

        // main block
        const blockGeo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshLambertMaterial({ color: baseColors[Math.floor(Math.random() * baseColors.length)] });
        const block = new THREE.Mesh(blockGeo, mat);
        block.position.y = h / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        building.add(block);

        // add simple roof - low pyramid via cone or flat top
        if (Math.random() < 0.6) {
            const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.6, Math.max(w, d) * 0.3, 4);
            const roofMat = new THREE.MeshLambertMaterial({ color: 0x7a7a7a });
            const roof = new THREE.Mesh(roofGeo, roofMat);
            roof.rotation.y = Math.PI / 4;
            roof.position.y = h + (Math.max(w, d) * 0.15);
            building.add(roof);
        } else {
            // flat roof parapet
            const parapetGeo = new THREE.BoxGeometry(w * 1.02, Math.max(4, Math.min(20, h * 0.02)), d * 1.02);
            const parapetMat = new THREE.MeshLambertMaterial({ color: 0x666666 });
            const parapet = new THREE.Mesh(parapetGeo, parapetMat);
            parapet.position.y = h + (parapetGeo.parameters.height / 2 || 6);
            building.add(parapet);
        }

        // add window rows as small emissive planes (use Standard material for emissive control)
        const windowMat = new THREE.MeshStandardMaterial({ color: 0x111122, emissive: 0x223366, emissiveIntensity: 0.6, roughness: 0.8, metalness: 0.0 });
        const rows = Math.floor(h / 30);
        for (let r = 0; r < rows; r++) {
            const wy = 10 + r * 30;
            const cols = Math.floor(w / 30);
            for (let c = 0; c < cols; c++) {
                if (Math.random() > 0.7) continue; // some windows dark
                const ww = 8; const wh = 10;
                const winGeo = new THREE.PlaneGeometry(ww, wh);
                const win = new THREE.Mesh(winGeo, windowMat);
                win.position.set(-w / 2 + 15 + c * 30, wy, d / 2 + 0.6);
                win.rotation.y = 0;
                building.add(win);
                const win2 = new THREE.Mesh(winGeo, windowMat.clone());
                win2.position.set(-w / 2 + 15 + c * 30, wy, -d / 2 - 0.6);
                win2.rotation.y = Math.PI;
                building.add(win2);
                // track windows for emissive flicker
                windowMeshes.push(win);
                windowMeshes.push(win2);
            }
        }

        building.position.set(x, 0, z);
        // give building a procedural wall texture
        const wallTex = makeCanvasTexture(0xcccccc, 0x999999, 6, 6);
        block.material.map = wallTex;
        block.material.needsUpdate = true;
        scene.add(building);
        obstacles.push(building);
    }

    // after buildings are created, initialize pathfinding grid
    initGrid(GRID_CELL, GRID_HALF);
    flowfield = null;
    flowfieldGoal = null;
}

// Compute flowfield: for each cell, store a vector pointing toward the goal (player)
function computeFlowfield(goalWorld) {
    if (!grid) return;
    const cols = grid.cols, rows = grid.rows;
    flowfield = [];
    // goal in grid coords
    const goal = worldToGrid(goalWorld);
    // BFS from goal to fill distances
    const dist = [];
    for (let y = 0; y < rows; y++) dist[y] = new Array(cols).fill(Infinity);
    dist[goal.y][goal.x] = 0;
    const queue = [goal];
    while (queue.length > 0) {
        const cur = queue.shift();
        const curDist = dist[cur.y][cur.x];
        const neighbors = [
            {x: cur.x+1, y: cur.y}, {x: cur.x-1, y: cur.y}, {x: cur.x, y: cur.y+1}, {x: cur.x, y: cur.y-1},
            {x: cur.x+1, y: cur.y+1}, {x: cur.x-1, y: cur.y-1}, {x: cur.x+1, y: cur.y-1}, {x: cur.x-1, y: cur.y+1}
        ];
        for (const nb of neighbors) {
            if (nb.x < 0 || nb.x >= cols || nb.y < 0 || nb.y >= rows) continue;
            if (grid.cells[nb.y][nb.x] === 1) continue;
            const isDiag = Math.abs(nb.x - cur.x) === 1 && Math.abs(nb.y - cur.y) === 1;
            const cost = isDiag ? Math.SQRT2 : 1;
            if (dist[nb.y][nb.x] > curDist + cost) {
                dist[nb.y][nb.x] = curDist + cost;
                queue.push(nb);
            }
        }
    }
    // For each cell, compute vector to neighbor with lowest dist
    for (let y = 0; y < rows; y++) {
        flowfield[y] = new Array(cols);
        for (let x = 0; x < cols; x++) {
            if (grid.cells[y][x] === 1) {
                flowfield[y][x] = new THREE.Vector3(0,0,0);
                continue;
            }
            let minDist = dist[y][x];
            let best = null;
            const neighbors = [
                {x: x+1, y: y}, {x: x-1, y: y}, {x: x, y: y+1}, {x: x, y: y-1},
                {x: x+1, y: y+1}, {x: x-1, y: y-1}, {x: x+1, y: y-1}, {x: x-1, y: y+1}
            ];
            for (const nb of neighbors) {
                if (nb.x < 0 || nb.x >= cols || nb.y < 0 || nb.y >= rows) continue;
                if (dist[nb.y][nb.x] < minDist) {
                    minDist = dist[nb.y][nb.x];
                    best = nb;
                }
            }
            if (best) {
                const here = gridToWorld({x, y});
                const there = gridToWorld(best);
                const v = new THREE.Vector3().subVectors(there, here).normalize();
                flowfield[y][x] = v;
            } else {
                flowfield[y][x] = new THREE.Vector3(0,0,0);
            }
        }
    }
    flowfieldGoal = goalWorld.clone();
}

function makeCanvasTexture(color1, color2, rows = 8, cols = 8) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#' + color1.toString(16).padStart(6,'0');
    ctx.fillRect(0,0,size,size);
    ctx.fillStyle = '#' + color2.toString(16).padStart(6,'0');
    const cellW = size/cols, cellH = size/rows;
    for (let r=0;r<rows;r++){
        for (let c=0;c<cols;c++){
            if ((r+c)%2===0) ctx.fillRect(c*cellW, r*cellH, cellW, cellH);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1,1);
    return tex;
}

// Create a simple first-person weapon model and attach to the camera
let viewWeapon = null;
function createWeaponModel() {
    if (!camera) return;
    viewWeapon = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 });

    // barrel
    const barrelGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8);
    const barrel = new THREE.Mesh(barrelGeo, mat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.6, -0.25, -1.0);
    viewWeapon.add(barrel);

    // body
    const bodyGeo = new THREE.BoxGeometry(0.6, 0.12, 0.3);
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.set(0.2, -0.2, -0.7);
    viewWeapon.add(body);

    // handle
    const handleGeo = new THREE.BoxGeometry(0.12, 0.28, 0.12);
    const handle = new THREE.Mesh(handleGeo, mat);
    handle.position.set(-0.05, -0.45, -0.85);
    handle.rotation.x = -0.3;
    viewWeapon.add(handle);

    // simple sight
    const sightGeo = new THREE.BoxGeometry(0.06, 0.02, 0.06);
    const sight = new THREE.Mesh(sightGeo, new THREE.MeshStandardMaterial({ color: 0x111111 }));
    sight.position.set(0.9, -0.18, -1.05);
    viewWeapon.add(sight);

    // recoil state
    viewWeapon.userData.recoil = 0;

    // attach to camera so it moves with view
    camera.add(viewWeapon);
    viewWeapon.position.set(0.4, -0.35, -0.6);
    viewWeapon.rotation.set(0, 0, 0);
}

// Load GLTF models (enemy + AC prefab). Requires examples loader scripts included in index.html
function loadModelsAndPrefabs() {
    if (typeof THREE === 'undefined') return;
    if (!gltfLoader) {
        // try to create if the library is available globally (non-module build)
        if (THREE.GLTFLoader) gltfLoader = new THREE.GLTFLoader();
        else { console.warn('GLTFLoader not available. Place GLTFLoader script in index.html to load models.'); return; }
    }

    // Enemy (animated)
    gltfLoader.load('assets/models/enemy.glb', (gltf) => {
        const root = gltf.scene;
        root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
        enemyTemplate = root;
        enemyAnimations = gltf.animations || [];
        console.log('Loaded enemy model with', enemyAnimations.length, 'clips');
    }, undefined, (e) => { console.warn('Failed to load enemy model:', e); });

    // AC prefab (static)
    gltfLoader.load('assets/models/ac_unit.glb', (gltf) => {
        const root = gltf.scene;
        root.traverse((c) => { if (c.isMesh) c.castShadow = true; });
        acPrefab = root;
    }, undefined, (e) => { console.warn('Failed to load AC prefab:', e); });
}

// Spawn an enemy using the loaded enemy template (skinned GLTF).
// Falls back to the procedural `createHumanoid` if template or SkeletonUtils is missing.
function spawnEnemyFromTemplate(position) {
    if (!enemyTemplate) {
        // fallback to simple humanoid
        const e = createHumanoid(position);
        enemies.push(e);
        scene.add(e);
        return e;
    }

    // Prefer THREE.SkeletonUtils when available, otherwise global SkeletonUtils
    let clone = null;
    if (typeof THREE !== 'undefined' && THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function') {
        clone = THREE.SkeletonUtils.clone(enemyTemplate);
    } else if (typeof SkeletonUtils !== 'undefined' && typeof SkeletonUtils.clone === 'function') {
        clone = SkeletonUtils.clone(enemyTemplate);
    } else {
        console.warn('SkeletonUtils not available; spawning procedural humanoid instead.');
        const e = createHumanoid(position);
        enemies.push(e);
        scene.add(e);
        return e;
    }

    clone.position.copy(position);
    clone.position.y = 0;
    clone.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });

    // AI / movement fields
    clone.userData = clone.userData || {};
    clone.userData.hp = 100;
    clone.userData.speed = 40 + Math.random() * 80;
    clone.userData.path = [];
    clone.userData.pathIndex = 0;
    clone.userData.repathTimer = Math.random() * 1.5;

    // Animations
    if (enemyAnimations && enemyAnimations.length) {
        const mixer = new THREE.AnimationMixer(clone);
        mixers.push(mixer);
        clone.userData.mixer = mixer;
        const clip = THREE.AnimationClip.findByName(enemyAnimations, 'Walk') || enemyAnimations[0];
        try {
            const action = mixer.clipAction(clip);
            action.play();
            clone.userData.action = action;
        } catch (err) {
            console.warn('Failed to create animation action for enemy clone', err);
        }
    }

    scene.add(clone);
    enemies.push(clone);
    return clone;
}

function spawnEnemies(count) {
    for (let i = 0; i < count; i++) {
        const pos = new THREE.Vector3((Math.random() - 0.5) * 1200, 0, (Math.random() - 0.5) * 1200);
        const e = spawnEnemyFromTemplate(pos);
        // ensure path fields exist (spawnEnemyFromTemplate sets these for template clones)
        if (!e.userData) e.userData = {};
        e.userData.path = e.userData.path || [];
        e.userData.pathIndex = e.userData.pathIndex || 0;
        e.userData.repathTimer = e.userData.repathTimer || Math.random() * 1.5;
    }
}


function createHumanoid(position) {
    const group = new THREE.Group();

    // torso
    const torsoGeo = new THREE.BoxGeometry(10, 20, 6);
    const torsoMat = new THREE.MeshLambertMaterial({ color: 0x663333 });
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 14;
    group.add(torso);

    // head
    const headGeo = new THREE.SphereGeometry(5, 12, 8);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffd1b3 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 26;
    group.add(head);

    // arms
    const armGeo = new THREE.BoxGeometry(3, 16, 3);
    const armMat = new THREE.MeshLambertMaterial({ color: 0x554444 });
    const larm = new THREE.Mesh(armGeo, armMat);
    const rarm = larm.clone();
    larm.position.set(-7, 14, 0);
    rarm.position.set(7, 14, 0);
    group.add(larm); group.add(rarm);

    // legs
    const legGeo = new THREE.BoxGeometry(3.5, 14, 3.5);
    const legMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    const lleg = new THREE.Mesh(legGeo, legMat);
    const rleg = lleg.clone();
    lleg.position.set(-2.5, 7, 0);
    rleg.position.set(2.5, 7, 0);
    group.add(lleg); group.add(rleg);

    // small torso detail (shirt)
    const shirtGeo = new THREE.BoxGeometry(10.2, 10, 6.2);
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x336699 });
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.y = 14;
    group.add(shirt);

    // store references for animation
    group.userData.parts = { torso, head, larm, rarm, lleg, rleg, shirt };
    group.userData.walkPhase = Math.random() * Math.PI * 2;

    // set position and user data
    group.position.copy(position);
    group.position.y = 0;
    group.userData = Object.assign(group.userData, { hp: 100, speed: 40 + Math.random() * 80 });
    return group;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(e) {
    if (!controlsEnabled) return;
    const movementX = e.movementX || e.mozMovementX || e.webkitMovementX || 0;
    const movementY = e.movementY || e.mozMovementY || e.webkitMovementY || 0;
    yawObject.rotation.y -= movementX * 0.002;
    pitchObject.rotation.x -= movementY * 0.002;
    pitchObject.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitchObject.rotation.x));
}

function onMouseClick(e) {
    if (!controlsEnabled) return;
    shoot();
}

function shoot() {
    const now = performance.now();
    const weapon = weapons[currentWeapon];
    if (now - lastShot < weapon.fireRate) return;
    if (weapon.ammo <= 0) {
        showTemporaryMessage('No ammo - press R to reload');
        lastShot = now;
        return;
    }
    weapon.ammo--;
    lastShot = now;
    // apply recoil to view weapon if present
    if (viewWeapon) {
        viewWeapon.userData.recoil = Math.min(1.0, (viewWeapon.userData.recoil || 0) + 0.35);
    }
    // Raycast forward from camera (check child meshes recursively)
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const intersects = raycaster.intersectObjects(enemies, true);
    if (intersects.length > 0) {
        // find the top-level enemy group that has hp
        let target = intersects[0].object;
        while (target && !target.userData.hp) {
            target = target.parent;
        }
        if (target && target.userData && typeof target.userData.hp === 'number') {
            target.userData.hp -= weapon.damage;
            showHitMarker();
            if (target.userData.hp <= 0) {
                killEnemy(target);
            }
        }
    }
    updateHUD();
}

function showHitMarker() {
    const hm = document.getElementById('hit-marker');
    hm.classList.add('show');
    setTimeout(() => hm.classList.remove('show'), 120);
}

function killEnemy(enemy) {
    // stop and remove any animation mixer for this enemy
    if (enemy.userData && enemy.userData.mixer) {
        try { enemy.userData.mixer.stopAllAction(); } catch (e) {}
        const mi = mixers.indexOf(enemy.userData.mixer);
        if (mi !== -1) mixers.splice(mi, 1);
    }
    // remove from scene and array
    scene.remove(enemy);
    const idx = enemies.indexOf(enemy);
    if (idx !== -1) enemies.splice(idx, 1);
    score += 100;
    // small chance to drop ammo pickup
    if (Math.random() < 0.5) spawnAmmo(enemy.position);
    updateHUD();
}

function spawnAmmo(position) {
    const geo = new THREE.BoxGeometry(12, 12, 12);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffff00 });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(position);
    m.position.y = 6;
    m.userData = { type: 'ammo' };
    scene.add(m);
    pickups.push(m);
}

function onKeyDown(e) {
    switch (e.code) {
        case 'KeyW': moveForward = true; break;
        case 'KeyS': moveBackward = true; break;
        case 'KeyA': moveLeft = true; break;
        case 'KeyD': moveRight = true; break;
        case 'Space': if (canJump) { velocity.y += jumpSpeed; canJump = false; } break;
        case 'KeyR': reload(); break;
        case 'Digit1': switchWeapon(0); break;
        case 'Digit2': switchWeapon(1); break;
        case 'Digit3': switchWeapon(2); break;
        case 'Digit4': switchWeapon(3); break;
    }
}

function onKeyUp(e) {
    switch (e.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyD': moveRight = false; break;
    }
}

function reload() {
    const w = weapons[currentWeapon];
    const needed = w.maxAmmo - w.ammo;
    if (needed <= 0 || w.reserve <= 0) return;
    const taken = Math.min(needed, w.reserve);
    w.ammo += taken;
    w.reserve -= taken;
    updateHUD();
}

function switchWeapon(index) {
    if (index < 0 || index >= weapons.length) return;
    currentWeapon = index;
    // update inventory UI classes
    document.querySelectorAll('.inv-slot').forEach((el, i) => {
        el.classList.toggle('active', i === index);
    });
    updateHUD();
}

function updateEnemies(delta) {
    const playerPos = yawObject.position.clone();
    // update flowfield if player moved significantly or at interval
    if (grid) {
        if (!flowfieldGoal || flowfieldGoal.distanceTo(playerPos) > GRID_CELL * 1.5) {
            computeFlowfield(playerPos);
        }
    }
    // pathfinding + steering for each enemy
    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        // countdown to next path update
        e.userData.repathTimer -= delta;
        if (e.userData.repathTimer <= 0) {
            e.userData.repathTimer = 0.8 + Math.random() * 0.8;
            // compute grid path from enemy to player
            if (grid) {
                const start = worldToGrid(e.position);
                const goal = worldToGrid(playerPos);
                const p = aStarPath(start, goal);
                if (p && p.length > 0) {
                    // aStarPath now returns a smoothed world-space path (array of Vector3)
                    e.userData.path = p;
                    e.userData.pathIndex = 0;
                }
            }
        }

        // movement target: next path node or player
        let targetPos = playerPos;
        if (e.userData.path && e.userData.path.length > 0 && e.userData.pathIndex < e.userData.path.length) {
            targetPos = e.userData.path[e.userData.pathIndex];
            // if close to node, advance
            if (e.position.distanceTo(targetPos) < GRID_CELL * 0.4) {
                e.userData.pathIndex++;
                if (e.userData.pathIndex < e.userData.path.length) targetPos = e.userData.path[e.userData.pathIndex];
            }
        }

        const dir = new THREE.Vector3().subVectors(targetPos, e.position);
        const dist = dir.length();
        if (dist > 0.1) dir.normalize();

        // multi-ray avoidance: center, left, right
        const avoidDist = 60;
        const rayOrigin = e.position.clone(); rayOrigin.y += 12;
        const forward = dir.clone();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0,1,0)).normalize();
        const rays = [forward.clone(), forward.clone().addScaledVector(right, 0.6).normalize(), forward.clone().addScaledVector(right, -0.6).normalize()];
        let chosen = null;
        for (let rIdx = 0; rIdx < rays.length; rIdx++) {
            raycaster.set(rayOrigin, rays[rIdx]);
            const hits = raycaster.intersectObjects(obstacles, true);
            if (hits.length === 0 || hits[0].distance > avoidDist) {
                chosen = rays[rIdx];
                break;
            }
        }
        let moveDir = chosen || forward;

        // local avoidance: separation from nearby enemies
        const separationRadius = 30;
        const sep = new THREE.Vector3();
        let neighborCount = 0;
        for (let j = 0; j < enemies.length; j++) {
            if (j === i) continue;
            const other = enemies[j];
            const d = other.position.distanceTo(e.position);
            if (d > 0 && d < separationRadius) {
                const away = new THREE.Vector3().subVectors(e.position, other.position).normalize().multiplyScalar((separationRadius - d) / separationRadius);
                sep.add(away);
                neighborCount++;
            }
        }
        if (neighborCount > 0) {
            sep.multiplyScalar(1 / neighborCount);
            moveDir.add(sep).normalize();
        }

        // rotate torso/head toward movement smoothly
        e.lookAt(e.position.x + moveDir.x, e.position.y + 12, e.position.z + moveDir.z);

        // desired position based on movement
        const desiredPos = e.position.clone().addScaledVector(moveDir, e.userData.speed * delta);

        // Simple collision resolution against obstacles using cached boxes
        const radius = e.userData.radius || 6;
        for (const obs of obstacles) {
            if (!obs.userData || !obs.userData.box) continue;
            const box = obs.userData.box;
            const closest = new THREE.Vector3();
            box.clampPoint(desiredPos, closest);
            const d = desiredPos.distanceTo(closest);
            const buffer = 2.0;
            if (d < radius + buffer) {
                // push out along vector from box to desiredPos
                const push = desiredPos.clone().sub(closest);
                if (push.lengthSq() < 0.0001) {
                    // if exactly inside, push along inverse movement
                    push.copy(moveDir).negate();
                }
                push.normalize().multiplyScalar((radius + buffer) - d);
                desiredPos.add(push);
            }
        }

        // Enemy-enemy collision resolution (avoid overlapping)
        for (let j = 0; j < enemies.length; j++) {
            if (j === i) continue;
            const other = enemies[j];
            const otherRadius = other.userData && other.userData.radius ? other.userData.radius : 6;
            const dist = desiredPos.distanceTo(other.position);
            const minDist = radius + otherRadius + 0.5;
            if (dist < minDist && dist > 0.0001) {
                const push = desiredPos.clone().sub(other.position).normalize().multiplyScalar(minDist - dist);
                desiredPos.add(push);
            }
        }

        e.position.copy(desiredPos);

        // If close to player, damage
        if (e.position.distanceTo(playerPos) < 30) {
            health -= 10 * delta;
            if (health <= 0) { health = 0; gameOver(); }
            updateHUD();
        }

        // Smooth procedural animation
        const parts = e.userData.parts;
        if (parts) {
            const speedFactor = Math.max(0.5, e.userData.speed / 80);
            if (moveDir.length() > 0.01) e.userData.walkPhase += delta * 6 * speedFactor;
            const phase = e.userData.walkPhase;
            const swing = Math.sin(phase) * 0.8;
            parts.lleg.rotation.x = swing * 0.9;
            parts.rleg.rotation.x = -swing * 0.9;
            parts.larm.rotation.x = -swing * 0.6;
            parts.rarm.rotation.x = swing * 0.6;
            // torso bob using lerp for smoothness
            const bob = 0.6 * Math.abs(Math.sin(phase));
            parts.torso.position.y += (14 + bob - parts.torso.position.y) * 0.1;
            // head slight look offset
            parts.head.rotation.y += (Math.sin(phase * 0.5) * 0.05 - parts.head.rotation.y) * 0.1;
        }
    }
}

function checkPickups() {
    for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        const dist = p.position.distanceTo(yawObject.position);
        if (dist < 20) {
            // grant ammo
            const w = weapons[currentWeapon];
            w.reserve += 15;
            scene.remove(p);
            pickups.splice(i, 1);
            updateHUD();
        }
    }
}

function showTemporaryMessage(msg) {
    // minimal: reuse instructions box briefly
    const el = document.getElementById('instructions');
    el.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 800);
}

function gameOver() {
    const go = document.getElementById('game-over');
    document.getElementById('final-score').textContent = score;
    go.classList.add('show');
    controlsEnabled = false;
    try { document.exitPointerLock(); } catch (e) {}
}

function updateWindowFlicker(t) {
    if (!windowMeshes || windowMeshes.length === 0) return;
    for (let i = 0; i < windowMeshes.length; i++) {
        const m = windowMeshes[i];
        if (!m.material) continue;
        // flicker using per-window phase
        if (!m.userData.phase) m.userData.phase = Math.random() * Math.PI * 2;
        m.userData.phase += 0.8 + Math.sin(t + i) * 0.2;
        const intensity = 0.2 + Math.abs(Math.sin(m.userData.phase)) * 0.9 * (Math.random() * 0.4 + 0.8);
        if (m.material.emissive) {
            m.material.emissiveIntensity = Math.min(2.5, intensity);
            // optionally vary emissive color slightly
            const base = 0x223366;
            m.material.emissive.setHex(base);
        }
    }
}

function updateHUD() {
    document.getElementById('health').textContent = Math.round(health);
    const healthPct = Math.max(0, Math.min(100, health));
    document.getElementById('health-fill').style.width = `${healthPct}%`;
    const w = weapons[currentWeapon];
    document.getElementById('ammo').textContent = w.ammo;
    document.getElementById('reserve').textContent = w.reserve;
    document.getElementById('weapon').textContent = w.name;
    document.getElementById('enemies').textContent = enemies.length;
    document.getElementById('score').textContent = score;
    // ammo fill bar
    const ammoPct = (w.ammo / w.maxAmmo) * 100;
    document.getElementById('ammo-fill').style.width = `${ammoPct}%`;
}

function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = (time - prevTime) / 1000;

    // update animation mixers
    if (mixers && mixers.length) {
        for (let m of mixers) m.update(delta);
    }

    // update view weapon recoil (simple lerp back to neutral)
    if (viewWeapon) {
        const r = viewWeapon.userData.recoil || 0;
        // apply immediate backward translation based on recoil
        viewWeapon.position.z = -0.6 - r * 0.35;
        // decay recoil
        viewWeapon.userData.recoil = Math.max(0, r - delta * 2.5);
    }

    if (controlsEnabled) {
        // movement
        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize();

        // apply movement in local space
        if (direction.lengthSq() > 0) {
            const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(yawObject.quaternion);
            const right = new THREE.Vector3(1, 0, 0).applyQuaternion(yawObject.quaternion);
            yawObject.position.addScaledVector(forward, direction.z * moveSpeed * delta);
            yawObject.position.addScaledVector(right, direction.x * moveSpeed * delta);
        }

        // simple gravity & ground collision
        velocity.y -= 800 * delta; // gravity
        yawObject.position.y += velocity.y * delta;
        if (yawObject.position.y < playerHeight) {
            velocity.y = 0;
            yawObject.position.y = playerHeight;
            canJump = true;
        }

        updateEnemies(delta);
        checkPickups();
    }

    // animate windows emissive flicker
    updateWindowFlicker(time / 1000);

    prevTime = time;
    renderer.render(scene, camera);
}

// ------------------ Grid & Pathfinding ------------------
function initGrid(cellSize = GRID_CELL, halfSize = GRID_HALF) {
    const size = Math.ceil((halfSize * 2) / cellSize);
    const cols = size;
    const rows = size;
    grid = { cols, rows, cellSize, halfSize, cells: [] };
    for (let y = 0; y < rows; y++) {
        grid.cells[y] = new Array(cols).fill(0);
    }

    // mark blocked cells where obstacles intersect and cache obstacle bounds
    const tmpBox = new THREE.Box3();
    for (const obs of obstacles) {
        const box = new THREE.Box3().setFromObject(obs);
        // cache bounding box on the obstacle for simple collision checks
        obs.userData = obs.userData || {};
        obs.userData.box = box.clone();
        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const world = gridToWorld({ x: gx, y: gy });
                tmpBox.set(new THREE.Vector3(world.x - cellSize/2, -1000, world.z - cellSize/2), new THREE.Vector3(world.x + cellSize/2, 1000, world.z + cellSize/2));
                if (box.intersectsBox(tmpBox)) grid.cells[gy][gx] = 1;
            }
        }
    }
}

function worldToGrid(vec) {
    const gx = Math.floor((vec.x + GRID_HALF) / GRID_CELL);
    const gy = Math.floor((vec.z + GRID_HALF) / GRID_CELL);
    return { x: Math.max(0, Math.min(grid.cols-1, gx)), y: Math.max(0, Math.min(grid.rows-1, gy)) };
}

function gridToWorld(node) {
    const x = node.x * GRID_CELL - GRID_HALF + GRID_CELL / 2;
    const z = node.y * GRID_CELL - GRID_HALF + GRID_CELL / 2;
    return new THREE.Vector3(x, 0, z);
}

function aStarPath(start, goal) {
    if (!grid) return null;
    const cols = grid.cols, rows = grid.rows;
    const key = (n) => `${n.x},${n.y}`;
    const inBounds = (n) => n.x >= 0 && n.x < cols && n.y >= 0 && n.y < rows;
    const isBlocked = (n) => grid.cells[n.y][n.x] === 1;

    const open = new Map();
    const closed = new Set();
    const startKey = key(start), goalKey = key(goal);
    open.set(startKey, { node: start, g: 0, f: heuristic(start, goal), parent: null });
        open.set(startKey, { node: start, g: 0, f: heuristicDiag(start, goal), parent: null });
    while (open.size > 0) {
        // pick lowest f
        let currentEntry = null; let currentKey = null;
        for (const [k, v] of open) {
            if (!currentEntry || v.f < currentEntry.f) { currentEntry = v; currentKey = k; }
        }
        open.delete(currentKey);
        closed.add(currentKey);
        const current = currentEntry.node;
        if (current.x === goal.x && current.y === goal.y) {
            // reconstruct
            const path = [];
            let cur = currentEntry;
            while (cur) { path.unshift(cur.node); cur = cur.parent ? cur.parent : null; }
            // convert to world and smooth path
            const worldPath = path.map(n => gridToWorld(n));
            return smoothPath(worldPath);
                return smoothPathSpline(worldPath);

            // 8-directional neighbors (including diagonals)
            const neighbors = [
                {x: current.x+1, y: current.y}, {x: current.x-1, y: current.y}, {x: current.x, y: current.y+1}, {x: current.x, y: current.y-1},
                {x: current.x+1, y: current.y+1}, {x: current.x-1, y: current.y-1}, {x: current.x+1, y: current.y-1}, {x: current.x-1, y: current.y+1}
            ];
        for (const nb of neighbors) {
            if (!inBounds(nb) || isBlocked(nb)) continue;
                // prevent cutting corners: if diagonal, ensure adjacent orthogonals are free
                if (Math.abs(nb.x - current.x) === 1 && Math.abs(nb.y - current.y) === 1) {
                    const a = {x: nb.x, y: current.y};
                    const b = {x: current.x, y: nb.y};
                    if (isBlocked(a) || isBlocked(b)) continue;
                }
            const nbKey = key(nb);
            if (closed.has(nbKey)) continue;
            const isDiag = Math.abs(nb.x - current.x) === 1 && Math.abs(nb.y - current.y) === 1;
            const cost = isDiag ? Math.SQRT2 : 1;
            const g = currentEntry.g + cost;
            const f = g + heuristicDiag(nb, goal);
            if (!open.has(nbKey) || g < open.get(nbKey).g) {
                open.set(nbKey, { node: nb, g, f, parent: currentEntry });
            }
        }
    }
    return null;
}

function heuristic(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

// Attempt to simplify path by removing intermediate nodes where straight line is clear
function smoothPath(worldPath) {
    if (!worldPath || worldPath.length === 0) return worldPath;
    const out = [];
    let i = 0;
    while (i < worldPath.length) {
        let j = worldPath.length - 1;
        let found = i;
        for (; j > i; j--) {
            const a = worldPath[i].clone();
            const b = worldPath[j].clone();
            // raycast from a to b, check if intersects obstacles
            const dir = new THREE.Vector3().subVectors(b, a);
            const dist = dir.length();
            if (dist < 0.001) { found = j; break; }
            dir.normalize();
            const rayOrigin = a.clone(); rayOrigin.y += 12;
            raycaster.set(rayOrigin, dir);
            const hits = raycaster.intersectObjects(obstacles, true);
            if (hits.length === 0 || hits[0].distance > dist - 1.0) { found = j; break; }
        }
        out.push(worldPath[found].clone());
        i = found + 1;
    }
    // ensure start is first original node
    out.unshift(worldPath[0].clone());
    // remove duplicate adjacent nodes
    const final = [out[0]];
    for (let k = 1; k < out.length; k++) {
        if (out[k].distanceTo(final[final.length - 1]) > 1.0) final.push(out[k]);
    }
    return final;
=======
let scene, camera, renderer;
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let canJump = false;
let velocity = new THREE.Vector3();
let direction = new THREE.Vector3();
const enemies = [];
const pickups = [];
const obstacles = []; // meshes/groups enemies should avoid
const windowMeshes = []; // windows to animate emissive flicker
// Pathfinding grid (will be initialized after buildings/walls created)
let grid = null;
const GRID_CELL = 50; // coarse cell size
const GRID_HALF = 1000; // must match perimeter
let flowfield = null; // flowfield vectors for efficient horde movement
let flowfieldGoal = null; // last goal used for flowfield

let prevTime = performance.now();
const playerHeight = 10;
const moveSpeed = 400.0; // units per second
const jumpSpeed = 300;

const instructions = document.getElementById('instructions');
let controlsEnabled = false;

// Player stats
let health = 100;
let score = 0;

// Weapons system
const weapons = [
    { name: 'Rifle', damage: 25, ammo: 30, reserve: 90, maxAmmo: 30, fireRate: 150, range: 800 },
    { name: 'Pistol', damage: 12, ammo: 12, reserve: 48, maxAmmo: 12, fireRate: 250, range: 500 },
    { name: 'Shotgun', damage: 60, ammo: 8, reserve: 32, maxAmmo: 8, fireRate: 700, range: 200 },
    { name: 'Sniper', damage: 120, ammo: 5, reserve: 20, maxAmmo: 5, fireRate: 1200, range: 1500 }
];
let currentWeapon = 0;
let lastShot = 0;

const raycaster = new THREE.Raycaster();

let yawObject, pitchObject;

init();
animate();

function init() {
    // Gradient skybox
    const skyGeo = new THREE.SphereGeometry(3000, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: {
            topColor: { value: new THREE.Color(0x87ceeb) },
            bottomColor: { value: new THREE.Color(0x223344) },
            offset: { value: 400 },
            exponent: { value: 0.8 }
        },
        vertexShader: `varying vec3 vWorldPosition;
        void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
        fragmentShader: `uniform vec3 topColor;
            uniform vec3 bottomColor;
            uniform float offset;
            uniform float exponent;
            varying vec3 vWorldPosition;
            void main() {
                float h = normalize(vWorldPosition + offset).y;
                gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h,0.0), exponent), 0.0)), 1.0);
            }`,
        side: THREE.BackSide,
        depthWrite: false
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene = new THREE.Scene();
    scene.add(sky);
    scene.fog = new THREE.Fog(0x87ceeb, 0, 2000);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 1, 5000);

    // Use yaw/pitch objects to rotate the camera like typical FPS controls
    yawObject = new THREE.Object3D();
    pitchObject = new THREE.Object3D();
    pitchObject.add(camera);
    yawObject.add(pitchObject);
    yawObject.position.y = playerHeight;
    scene.add(yawObject);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    document.body.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    // improved lighting: hemisphere + directional for soft sky lighting
    const hemi = new THREE.HemisphereLight(0x87ceeb, 0x444444, 0.6);
    scene.add(hemi);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(200, 400, 100);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -500;
    directionalLight.shadow.camera.right = 500;
    directionalLight.shadow.camera.top = 500;
    directionalLight.shadow.camera.bottom = -500;
    directionalLight.shadow.mapSize.set(2048, 2048);
    scene.add(directionalLight);

    createGround();
    spawnEnemies(8);

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onMouseClick);
    instructions.addEventListener('click', () => {
        instructions.classList.add('hidden');
        document.body.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
        controlsEnabled = document.pointerLockElement === document.body;
    });

    window.addEventListener('resize', onWindowResize);

    updateHUD();
}

function createGround() {
    const geometry = new THREE.PlaneGeometry(2000, 2000);
    const material = new THREE.MeshLambertMaterial({ color: 0x228833 });
    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // Add perimeter wall and buildings for a more realistic scene
    createPerimeterWall(1000, 80);
    createBuildings(30);
}

function createPerimeterWall(halfSize = 1000, height = 80) {
    const wallThickness = 20;
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x555555 });

    // front/back
    const horizGeo = new THREE.BoxGeometry(halfSize * 2 + wallThickness * 2, height, wallThickness);
    const front = new THREE.Mesh(horizGeo, wallMat);
    front.position.set(0, height / 2, -halfSize - wallThickness / 2);
    front.receiveShadow = true;
    scene.add(front);
    obstacles.push(front);
    const back = new THREE.Mesh(horizGeo, wallMat);
    back.position.set(0, height / 2, halfSize + wallThickness / 2);
    back.receiveShadow = true;
    scene.add(back);
    obstacles.push(back);

    // left/right
    const vertGeo = new THREE.BoxGeometry(wallThickness, height, halfSize * 2 + wallThickness * 2);
    const left = new THREE.Mesh(vertGeo, wallMat);
    left.position.set(-halfSize - wallThickness / 2, height / 2, 0);
    left.receiveShadow = true;
    scene.add(left);
    obstacles.push(left);
    const right = new THREE.Mesh(vertGeo, wallMat);
    right.position.set(halfSize + wallThickness / 2, height / 2, 0);
    right.receiveShadow = true;
    scene.add(right);
    obstacles.push(right);
}

function createBuildings(count = 20) {
    const baseColors = [0x8d8d92, 0xa0a0a8, 0x6f6f74, 0xbdbdbd];
    for (let i = 0; i < count; i++) {
        const w = 40 + Math.random() * 160;
        const d = 40 + Math.random() * 160;
        const h = 40 + Math.random() * 360;
        const x = (Math.random() - 0.5) * 1600;
        const z = (Math.random() - 0.5) * 1600;

        const building = new THREE.Group();

        // main block
        const blockGeo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshLambertMaterial({ color: baseColors[Math.floor(Math.random() * baseColors.length)] });
        const block = new THREE.Mesh(blockGeo, mat);
        block.position.y = h / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        building.add(block);

        // add simple roof - low pyramid via cone or flat top
        if (Math.random() < 0.6) {
            const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.6, Math.max(w, d) * 0.3, 4);
            const roofMat = new THREE.MeshLambertMaterial({ color: 0x7a7a7a });
            const roof = new THREE.Mesh(roofGeo, roofMat);
            roof.rotation.y = Math.PI / 4;
            roof.position.y = h + (Math.max(w, d) * 0.15);
            building.add(roof);
        } else {
            // flat roof parapet
            const parapetGeo = new THREE.BoxGeometry(w * 1.02, Math.max(4, Math.min(20, h * 0.02)), d * 1.02);
            const parapetMat = new THREE.MeshLambertMaterial({ color: 0x666666 });
            const parapet = new THREE.Mesh(parapetGeo, parapetMat);
            parapet.position.y = h + (parapetGeo.parameters.height / 2 || 6);
            building.add(parapet);
        }

        // add window rows as small emissive planes (use Standard material for emissive control)
        const windowMat = new THREE.MeshStandardMaterial({ color: 0x111122, emissive: 0x223366, emissiveIntensity: 0.6, roughness: 0.8, metalness: 0.0 });
        const rows = Math.floor(h / 30);
        for (let r = 0; r < rows; r++) {
            const wy = 10 + r * 30;
            const cols = Math.floor(w / 30);
            for (let c = 0; c < cols; c++) {
                if (Math.random() > 0.7) continue; // some windows dark
                const ww = 8; const wh = 10;
                const winGeo = new THREE.PlaneGeometry(ww, wh);
                const win = new THREE.Mesh(winGeo, windowMat);
                win.position.set(-w / 2 + 15 + c * 30, wy, d / 2 + 0.6);
                win.rotation.y = 0;
                building.add(win);
                const win2 = new THREE.Mesh(winGeo, windowMat.clone());
                win2.position.set(-w / 2 + 15 + c * 30, wy, -d / 2 - 0.6);
                win2.rotation.y = Math.PI;
                building.add(win2);
                // track windows for emissive flicker
                windowMeshes.push(win);
                windowMeshes.push(win2);
            }
        }

        building.position.set(x, 0, z);
        // give building a procedural wall texture
        const wallTex = makeCanvasTexture(0xcccccc, 0x999999, 6, 6);
        block.material.map = wallTex;
        block.material.needsUpdate = true;
        scene.add(building);
        obstacles.push(building);
    }

    // after buildings are created, initialize pathfinding grid
    initGrid(GRID_CELL, GRID_HALF);
    flowfield = null;
    flowfieldGoal = null;
}

// Compute flowfield: for each cell, store a vector pointing toward the goal (player)
function computeFlowfield(goalWorld) {
    if (!grid) return;
    const cols = grid.cols, rows = grid.rows;
    flowfield = [];
    // goal in grid coords
    const goal = worldToGrid(goalWorld);
    // BFS from goal to fill distances
    const dist = [];
    for (let y = 0; y < rows; y++) dist[y] = new Array(cols).fill(Infinity);
    dist[goal.y][goal.x] = 0;
    const queue = [goal];
    while (queue.length > 0) {
        const cur = queue.shift();
        const curDist = dist[cur.y][cur.x];
        const neighbors = [
            {x: cur.x+1, y: cur.y}, {x: cur.x-1, y: cur.y}, {x: cur.x, y: cur.y+1}, {x: cur.x, y: cur.y-1},
            {x: cur.x+1, y: cur.y+1}, {x: cur.x-1, y: cur.y-1}, {x: cur.x+1, y: cur.y-1}, {x: cur.x-1, y: cur.y+1}
        ];
        for (const nb of neighbors) {
            if (nb.x < 0 || nb.x >= cols || nb.y < 0 || nb.y >= rows) continue;
            if (grid.cells[nb.y][nb.x] === 1) continue;
            const isDiag = Math.abs(nb.x - cur.x) === 1 && Math.abs(nb.y - cur.y) === 1;
            const cost = isDiag ? Math.SQRT2 : 1;
            if (dist[nb.y][nb.x] > curDist + cost) {
                dist[nb.y][nb.x] = curDist + cost;
                queue.push(nb);
            }
        }
    }
    // For each cell, compute vector to neighbor with lowest dist
    for (let y = 0; y < rows; y++) {
        flowfield[y] = new Array(cols);
        for (let x = 0; x < cols; x++) {
            if (grid.cells[y][x] === 1) {
                flowfield[y][x] = new THREE.Vector3(0,0,0);
                continue;
            }
            let minDist = dist[y][x];
            let best = null;
            const neighbors = [
                {x: x+1, y: y}, {x: x-1, y: y}, {x: x, y: y+1}, {x: x, y: y-1},
                {x: x+1, y: y+1}, {x: x-1, y: y-1}, {x: x+1, y: y-1}, {x: x-1, y: y+1}
            ];
            for (const nb of neighbors) {
                if (nb.x < 0 || nb.x >= cols || nb.y < 0 || nb.y >= rows) continue;
                if (dist[nb.y][nb.x] < minDist) {
                    minDist = dist[nb.y][nb.x];
                    best = nb;
                }
            }
            if (best) {
                const here = gridToWorld({x, y});
                const there = gridToWorld(best);
                const v = new THREE.Vector3().subVectors(there, here).normalize();
                flowfield[y][x] = v;
            } else {
                flowfield[y][x] = new THREE.Vector3(0,0,0);
            }
        }
    }
    flowfieldGoal = goalWorld.clone();
}

function makeCanvasTexture(color1, color2, rows = 8, cols = 8) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#' + color1.toString(16).padStart(6,'0');
    ctx.fillRect(0,0,size,size);
    ctx.fillStyle = '#' + color2.toString(16).padStart(6,'0');
    const cellW = size/cols, cellH = size/rows;
    for (let r=0;r<rows;r++){
        for (let c=0;c<cols;c++){
            if ((r+c)%2===0) ctx.fillRect(c*cellW, r*cellH, cellW, cellH);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1,1);
    return tex;
}

function spawnEnemies(count) {
    for (let i = 0; i < count; i++) {
        const pos = new THREE.Vector3((Math.random() - 0.5) * 1200, 0, (Math.random() - 0.5) * 1200);
        const e = createHumanoid(pos);
        enemies.push(e);
        scene.add(e);
        // path data
        e.userData.path = [];
        e.userData.pathIndex = 0;
        e.userData.repathTimer = Math.random() * 1.5;
    }
}


function createHumanoid(position) {
    const group = new THREE.Group();

    // torso
    const torsoGeo = new THREE.BoxGeometry(10, 20, 6);
    const torsoMat = new THREE.MeshLambertMaterial({ color: 0x663333 });
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 14;
    group.add(torso);

    // head
    const headGeo = new THREE.SphereGeometry(5, 12, 8);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffd1b3 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 26;
    group.add(head);

    // arms
    const armGeo = new THREE.BoxGeometry(3, 16, 3);
    const armMat = new THREE.MeshLambertMaterial({ color: 0x554444 });
    const larm = new THREE.Mesh(armGeo, armMat);
    const rarm = larm.clone();
    larm.position.set(-7, 14, 0);
    rarm.position.set(7, 14, 0);
    group.add(larm); group.add(rarm);

    // legs
    const legGeo = new THREE.BoxGeometry(3.5, 14, 3.5);
    const legMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    const lleg = new THREE.Mesh(legGeo, legMat);
    const rleg = lleg.clone();
    lleg.position.set(-2.5, 7, 0);
    rleg.position.set(2.5, 7, 0);
    group.add(lleg); group.add(rleg);

    // small torso detail (shirt)
    const shirtGeo = new THREE.BoxGeometry(10.2, 10, 6.2);
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x336699 });
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.y = 14;
    group.add(shirt);

    // store references for animation
    group.userData.parts = { torso, head, larm, rarm, lleg, rleg, shirt };
    group.userData.walkPhase = Math.random() * Math.PI * 2;

    // set position and user data
    group.position.copy(position);
    group.position.y = 0;
    group.userData = Object.assign(group.userData, { hp: 100, speed: 40 + Math.random() * 80 });
    return group;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(e) {
    if (!controlsEnabled) return;
    const movementX = e.movementX || e.mozMovementX || e.webkitMovementX || 0;
    const movementY = e.movementY || e.mozMovementY || e.webkitMovementY || 0;
    yawObject.rotation.y -= movementX * 0.002;
    pitchObject.rotation.x -= movementY * 0.002;
    pitchObject.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitchObject.rotation.x));
}

function onMouseClick(e) {
    if (!controlsEnabled) return;
    shoot();
}

function shoot() {
    const now = performance.now();
    const weapon = weapons[currentWeapon];
    if (now - lastShot < weapon.fireRate) return;
    if (weapon.ammo <= 0) {
        showTemporaryMessage('No ammo - press R to reload');
        lastShot = now;
        return;
    }
    weapon.ammo--;
    lastShot = now;
    // Raycast forward from camera (check child meshes recursively)
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const intersects = raycaster.intersectObjects(enemies, true);
    if (intersects.length > 0) {
        // find the top-level enemy group that has hp
        let target = intersects[0].object;
        while (target && !target.userData.hp) {
            target = target.parent;
        }
        if (target && target.userData && typeof target.userData.hp === 'number') {
            target.userData.hp -= weapon.damage;
            showHitMarker();
            if (target.userData.hp <= 0) {
                killEnemy(target);
            }
        }
    }
    updateHUD();
}

function showHitMarker() {
    const hm = document.getElementById('hit-marker');
    hm.classList.add('show');
    setTimeout(() => hm.classList.remove('show'), 120);
}

function killEnemy(enemy) {
    scene.remove(enemy);
    const idx = enemies.indexOf(enemy);
    if (idx !== -1) enemies.splice(idx, 1);
    score += 100;
    // small chance to drop ammo pickup
    if (Math.random() < 0.5) spawnAmmo(enemy.position);
    updateHUD();
}

function spawnAmmo(position) {
    const geo = new THREE.BoxGeometry(12, 12, 12);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffff00 });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(position);
    m.position.y = 6;
    m.userData = { type: 'ammo' };
    scene.add(m);
    pickups.push(m);
}

function onKeyDown(e) {
    switch (e.code) {
        case 'KeyW': moveForward = true; break;
        case 'KeyS': moveBackward = true; break;
        case 'KeyA': moveLeft = true; break;
        case 'KeyD': moveRight = true; break;
        case 'Space': if (canJump) { velocity.y += jumpSpeed; canJump = false; } break;
        case 'KeyR': reload(); break;
        case 'Digit1': switchWeapon(0); break;
        case 'Digit2': switchWeapon(1); break;
        case 'Digit3': switchWeapon(2); break;
        case 'Digit4': switchWeapon(3); break;
    }
}

function onKeyUp(e) {
    switch (e.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyD': moveRight = false; break;
    }
}

function reload() {
    const w = weapons[currentWeapon];
    const needed = w.maxAmmo - w.ammo;
    if (needed <= 0 || w.reserve <= 0) return;
    const taken = Math.min(needed, w.reserve);
    w.ammo += taken;
    w.reserve -= taken;
    updateHUD();
}

function switchWeapon(index) {
    if (index < 0 || index >= weapons.length) return;
    currentWeapon = index;
    // update inventory UI classes
    document.querySelectorAll('.inv-slot').forEach((el, i) => {
        el.classList.toggle('active', i === index);
    });
    updateHUD();
}

function updateEnemies(delta) {
    const playerPos = yawObject.position.clone();
    // update flowfield if player moved significantly or at interval
    if (grid) {
        if (!flowfieldGoal || flowfieldGoal.distanceTo(playerPos) > GRID_CELL * 1.5) {
            computeFlowfield(playerPos);
        }
    }
    // pathfinding + steering for each enemy
    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        // countdown to next path update
        e.userData.repathTimer -= delta;
        if (e.userData.repathTimer <= 0) {
            e.userData.repathTimer = 0.8 + Math.random() * 0.8;
            // compute grid path from enemy to player
            if (grid) {
                const start = worldToGrid(e.position);
                const goal = worldToGrid(playerPos);
                const p = aStarPath(start, goal);
                if (p && p.length > 0) {
                    // aStarPath now returns a smoothed world-space path (array of Vector3)
                    e.userData.path = p;
                    e.userData.pathIndex = 0;
                }
            }
        }

        // movement target: next path node or player
        let targetPos = playerPos;
        if (e.userData.path && e.userData.path.length > 0 && e.userData.pathIndex < e.userData.path.length) {
            targetPos = e.userData.path[e.userData.pathIndex];
            // if close to node, advance
            if (e.position.distanceTo(targetPos) < GRID_CELL * 0.4) {
                e.userData.pathIndex++;
                if (e.userData.pathIndex < e.userData.path.length) targetPos = e.userData.path[e.userData.pathIndex];
            }
        }

        const dir = new THREE.Vector3().subVectors(targetPos, e.position);
        const dist = dir.length();
        if (dist > 0.1) dir.normalize();

        // multi-ray avoidance: center, left, right
        const avoidDist = 60;
        const rayOrigin = e.position.clone(); rayOrigin.y += 12;
        const forward = dir.clone();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0,1,0)).normalize();
        const rays = [forward.clone(), forward.clone().addScaledVector(right, 0.6).normalize(), forward.clone().addScaledVector(right, -0.6).normalize()];
        let chosen = null;
        for (let rIdx = 0; rIdx < rays.length; rIdx++) {
            raycaster.set(rayOrigin, rays[rIdx]);
            const hits = raycaster.intersectObjects(obstacles, true);
            if (hits.length === 0 || hits[0].distance > avoidDist) {
                chosen = rays[rIdx];
                break;
            }
        }
        let moveDir = chosen || forward;

        // local avoidance: separation from nearby enemies
        const separationRadius = 30;
        const sep = new THREE.Vector3();
        let neighborCount = 0;
        for (let j = 0; j < enemies.length; j++) {
            if (j === i) continue;
            const other = enemies[j];
            const d = other.position.distanceTo(e.position);
            if (d > 0 && d < separationRadius) {
                const away = new THREE.Vector3().subVectors(e.position, other.position).normalize().multiplyScalar((separationRadius - d) / separationRadius);
                sep.add(away);
                neighborCount++;
            }
        }
        if (neighborCount > 0) {
            sep.multiplyScalar(1 / neighborCount);
            moveDir.add(sep).normalize();
        }

        // rotate torso/head toward movement smoothly
        e.lookAt(e.position.x + moveDir.x, e.position.y + 12, e.position.z + moveDir.z);

        e.position.addScaledVector(moveDir, e.userData.speed * delta);

        // If close to player, damage
        if (e.position.distanceTo(playerPos) < 30) {
            health -= 10 * delta;
            if (health <= 0) { health = 0; gameOver(); }
            updateHUD();
        }

        // Smooth procedural animation
        const parts = e.userData.parts;
        if (parts) {
            const speedFactor = Math.max(0.5, e.userData.speed / 80);
            if (moveDir.length() > 0.01) e.userData.walkPhase += delta * 6 * speedFactor;
            const phase = e.userData.walkPhase;
            const swing = Math.sin(phase) * 0.8;
            parts.lleg.rotation.x = swing * 0.9;
            parts.rleg.rotation.x = -swing * 0.9;
            parts.larm.rotation.x = -swing * 0.6;
            parts.rarm.rotation.x = swing * 0.6;
            // torso bob using lerp for smoothness
            const bob = 0.6 * Math.abs(Math.sin(phase));
            parts.torso.position.y += (14 + bob - parts.torso.position.y) * 0.1;
            // head slight look offset
            parts.head.rotation.y += (Math.sin(phase * 0.5) * 0.05 - parts.head.rotation.y) * 0.1;
        }
    }
}

function checkPickups() {
    for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        const dist = p.position.distanceTo(yawObject.position);
        if (dist < 20) {
            // grant ammo
            const w = weapons[currentWeapon];
            w.reserve += 15;
            scene.remove(p);
            pickups.splice(i, 1);
            updateHUD();
        }
    }
}

function showTemporaryMessage(msg) {
    // minimal: reuse instructions box briefly
    const el = document.getElementById('instructions');
    el.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 800);
}

function gameOver() {
    const go = document.getElementById('game-over');
    document.getElementById('final-score').textContent = score;
    go.classList.add('show');
    controlsEnabled = false;
    try { document.exitPointerLock(); } catch (e) {}
}

function updateWindowFlicker(t) {
    if (!windowMeshes || windowMeshes.length === 0) return;
    for (let i = 0; i < windowMeshes.length; i++) {
        const m = windowMeshes[i];
        if (!m.material) continue;
        // flicker using per-window phase
        if (!m.userData.phase) m.userData.phase = Math.random() * Math.PI * 2;
        m.userData.phase += 0.8 + Math.sin(t + i) * 0.2;
        const intensity = 0.2 + Math.abs(Math.sin(m.userData.phase)) * 0.9 * (Math.random() * 0.4 + 0.8);
        if (m.material.emissive) {
            m.material.emissiveIntensity = Math.min(2.5, intensity);
            // optionally vary emissive color slightly
            const base = 0x223366;
            m.material.emissive.setHex(base);
        }
    }
}

function updateHUD() {
    document.getElementById('health').textContent = Math.round(health);
    const healthPct = Math.max(0, Math.min(100, health));
    document.getElementById('health-fill').style.width = `${healthPct}%`;
    const w = weapons[currentWeapon];
    document.getElementById('ammo').textContent = w.ammo;
    document.getElementById('reserve').textContent = w.reserve;
    document.getElementById('weapon').textContent = w.name;
    document.getElementById('enemies').textContent = enemies.length;
    document.getElementById('score').textContent = score;
    // ammo fill bar
    const ammoPct = (w.ammo / w.maxAmmo) * 100;
    document.getElementById('ammo-fill').style.width = `${ammoPct}%`;
}

function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = (time - prevTime) / 1000;

    if (controlsEnabled) {
        // movement
        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize();

        // apply movement in local space
        if (direction.lengthSq() > 0) {
            const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(yawObject.quaternion);
            const right = new THREE.Vector3(1, 0, 0).applyQuaternion(yawObject.quaternion);
            yawObject.position.addScaledVector(forward, direction.z * moveSpeed * delta);
            yawObject.position.addScaledVector(right, direction.x * moveSpeed * delta);
        }

        // simple gravity & ground collision
        velocity.y -= 800 * delta; // gravity
        yawObject.position.y += velocity.y * delta;
        if (yawObject.position.y < playerHeight) {
            velocity.y = 0;
            yawObject.position.y = playerHeight;
            canJump = true;
        }

        updateEnemies(delta);
        checkPickups();
    }

    // animate windows emissive flicker
    updateWindowFlicker(time / 1000);

    prevTime = time;
    renderer.render(scene, camera);
}

// ------------------ Grid & Pathfinding ------------------
function initGrid(cellSize = GRID_CELL, halfSize = GRID_HALF) {
    const size = Math.ceil((halfSize * 2) / cellSize);
    const cols = size;
    const rows = size;
    grid = { cols, rows, cellSize, halfSize, cells: [] };
    for (let y = 0; y < rows; y++) {
        grid.cells[y] = new Array(cols).fill(0);
    }

    // mark blocked cells where obstacles intersect
    const tmpBox = new THREE.Box3();
    for (const obs of obstacles) {
        const box = new THREE.Box3().setFromObject(obs);
        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const world = gridToWorld({ x: gx, y: gy });
                tmpBox.set(new THREE.Vector3(world.x - cellSize/2, -1000, world.z - cellSize/2), new THREE.Vector3(world.x + cellSize/2, 1000, world.z + cellSize/2));
                if (box.intersectsBox(tmpBox)) grid.cells[gy][gx] = 1;
            }
        }
    }
}

function worldToGrid(vec) {
    const gx = Math.floor((vec.x + GRID_HALF) / GRID_CELL);
    const gy = Math.floor((vec.z + GRID_HALF) / GRID_CELL);
    return { x: Math.max(0, Math.min(grid.cols-1, gx)), y: Math.max(0, Math.min(grid.rows-1, gy)) };
}

function gridToWorld(node) {
    const x = node.x * GRID_CELL - GRID_HALF + GRID_CELL / 2;
    const z = node.y * GRID_CELL - GRID_HALF + GRID_CELL / 2;
    return new THREE.Vector3(x, 0, z);
}

function aStarPath(start, goal) {
    if (!grid) return null;
    const cols = grid.cols, rows = grid.rows;
    const key = (n) => `${n.x},${n.y}`;
    const inBounds = (n) => n.x >= 0 && n.x < cols && n.y >= 0 && n.y < rows;
    const isBlocked = (n) => grid.cells[n.y][n.x] === 1;

    const open = new Map();
    const closed = new Set();
    const startKey = key(start), goalKey = key(goal);
    open.set(startKey, { node: start, g: 0, f: heuristic(start, goal), parent: null });
        open.set(startKey, { node: start, g: 0, f: heuristicDiag(start, goal), parent: null });
    while (open.size > 0) {
        // pick lowest f
        let currentEntry = null; let currentKey = null;
        for (const [k, v] of open) {
            if (!currentEntry || v.f < currentEntry.f) { currentEntry = v; currentKey = k; }
        }
        open.delete(currentKey);
        closed.add(currentKey);
        const current = currentEntry.node;
        if (current.x === goal.x && current.y === goal.y) {
            // reconstruct
            const path = [];
            let cur = currentEntry;
            while (cur) { path.unshift(cur.node); cur = cur.parent ? cur.parent : null; }
            // convert to world and smooth path
            const worldPath = path.map(n => gridToWorld(n));
            return smoothPath(worldPath);
                return smoothPathSpline(worldPath);

            // 8-directional neighbors (including diagonals)
            const neighbors = [
                {x: current.x+1, y: current.y}, {x: current.x-1, y: current.y}, {x: current.x, y: current.y+1}, {x: current.x, y: current.y-1},
                {x: current.x+1, y: current.y+1}, {x: current.x-1, y: current.y-1}, {x: current.x+1, y: current.y-1}, {x: current.x-1, y: current.y+1}
            ];
        for (const nb of neighbors) {
            if (!inBounds(nb) || isBlocked(nb)) continue;
                // prevent cutting corners: if diagonal, ensure adjacent orthogonals are free
                if (Math.abs(nb.x - current.x) === 1 && Math.abs(nb.y - current.y) === 1) {
                    const a = {x: nb.x, y: current.y};
                    const b = {x: current.x, y: nb.y};
                    if (isBlocked(a) || isBlocked(b)) continue;
                }
            const nbKey = key(nb);
            if (closed.has(nbKey)) continue;
            const isDiag = Math.abs(nb.x - current.x) === 1 && Math.abs(nb.y - current.y) === 1;
            const cost = isDiag ? Math.SQRT2 : 1;
            const g = currentEntry.g + cost;
            const f = g + heuristicDiag(nb, goal);
            if (!open.has(nbKey) || g < open.get(nbKey).g) {
                open.set(nbKey, { node: nb, g, f, parent: currentEntry });
            }
        }
    }
    return null;
}

function heuristic(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

// Attempt to simplify path by removing intermediate nodes where straight line is clear
function smoothPath(worldPath) {
    if (!worldPath || worldPath.length === 0) return worldPath;
    const out = [];
    let i = 0;
    while (i < worldPath.length) {
        let j = worldPath.length - 1;
        let found = i;
        for (; j > i; j--) {
            const a = worldPath[i].clone();
            const b = worldPath[j].clone();
            // raycast from a to b, check if intersects obstacles
            const dir = new THREE.Vector3().subVectors(b, a);
            const dist = dir.length();
            if (dist < 0.001) { found = j; break; }
            dir.normalize();
            const rayOrigin = a.clone(); rayOrigin.y += 12;
            raycaster.set(rayOrigin, dir);
            const hits = raycaster.intersectObjects(obstacles, true);
            if (hits.length === 0 || hits[0].distance > dist - 1.0) { found = j; break; }
        }
        out.push(worldPath[found].clone());
        i = found + 1;
    }
    // ensure start is first original node
    out.unshift(worldPath[0].clone());
    // remove duplicate adjacent nodes
    const final = [out[0]];
    for (let k = 1; k < out.length; k++) {
        if (out[k].distanceTo(final[final.length - 1]) > 1.0) final.push(out[k]);
    }
    return final;
>>>>>>> origin/main
}}