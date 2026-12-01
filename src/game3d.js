import * as THREE from 'three';

const WORLD_TILE = 4;
const DIRECTION_ANGLES = { up: 0, down: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };

function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
        value += 0x6D2B79F5;
        let t = value;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function canvasTexture(size, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    draw(context, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

function createGroundTexture() {
    return canvasTexture(512, (context, size) => {
        const random = seededRandom(73021);
        context.fillStyle = '#777268';
        context.fillRect(0, 0, size, size);
        for (let i = 0; i < 18000; i++) {
            const shade = 70 + Math.floor(random() * 80);
            context.fillStyle = `rgba(${shade},${shade - 4},${shade - 10},${0.08 + random() * 0.16})`;
            const radius = 0.5 + random() * 2.2;
            context.fillRect(random() * size, random() * size, radius, radius);
        }
        for (let i = 0; i < 90; i++) {
            const x = random() * size;
            const y = random() * size;
            const radius = 8 + random() * 42;
            const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, random() > 0.5 ? 'rgba(38,34,28,0.16)' : 'rgba(190,180,156,0.12)');
            gradient.addColorStop(1, 'rgba(0,0,0,0)');
            context.fillStyle = gradient;
            context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
        context.strokeStyle = 'rgba(35,31,26,0.22)';
        context.lineWidth = 1;
        for (let i = 0; i < 26; i++) {
            let x = random() * size;
            let y = random() * size;
            context.beginPath();
            context.moveTo(x, y);
            for (let j = 0; j < 5; j++) {
                x += (random() - 0.5) * 26;
                y += random() * 20;
                context.lineTo(x, y);
            }
            context.stroke();
        }
    });
}

function createBrickTexture() {
    return canvasTexture(256, (context, size) => {
        const random = seededRandom(9127);
        context.fillStyle = '#3c332d';
        context.fillRect(0, 0, size, size);
        const brickWidth = 64;
        const brickHeight = 32;
        for (let row = 0; row < size / brickHeight; row++) {
            const offset = row % 2 ? -brickWidth / 2 : 0;
            for (let col = -1; col < size / brickWidth + 1; col++) {
                const x = col * brickWidth + offset + 2;
                const y = row * brickHeight + 2;
                const tone = 104 + Math.floor(random() * 34);
                context.fillStyle = `rgb(${tone + 24},${tone - 18},${tone - 32})`;
                context.fillRect(x, y, brickWidth - 4, brickHeight - 4);
                context.fillStyle = 'rgba(255,220,180,0.12)';
                context.fillRect(x + 2, y + 2, brickWidth - 8, 2);
                context.fillStyle = 'rgba(20,12,8,0.22)';
                context.fillRect(x + 2, y + brickHeight - 6, brickWidth - 8, 2);
            }
        }
        for (let i = 0; i < 5000; i++) {
            context.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
            context.fillRect(random() * size, random() * size, 1.5, 1.5);
        }
    });
}

function createSteelTexture() {
    return canvasTexture(256, (context, size) => {
        const random = seededRandom(4419);
        const gradient = context.createLinearGradient(0, 0, size, size);
        gradient.addColorStop(0, '#8d999e');
        gradient.addColorStop(0.45, '#59666b');
        gradient.addColorStop(1, '#39454a');
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
        for (let i = 0; i < 900; i++) {
            const y = random() * size;
            context.strokeStyle = random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
            context.beginPath();
            context.moveTo(random() * size, y);
            context.lineTo(random() * size, y + (random() - 0.5) * 2);
            context.stroke();
        }
        context.strokeStyle = 'rgba(220,235,238,0.32)';
        context.lineWidth = 3;
        context.strokeRect(7, 7, size - 14, size - 14);
        context.fillStyle = 'rgba(210,225,230,0.45)';
        for (const [x, y] of [[16, 16], [size - 16, 16], [16, size - 16], [size - 16, size - 16]]) {
            context.beginPath();
            context.arc(x, y, 4, 0, Math.PI * 2);
            context.fill();
        }
    });
}

function createCamoTexture() {
    return canvasTexture(256, (context, size) => {
        const random = seededRandom(1881);
        context.fillStyle = '#b8b4a5';
        context.fillRect(0, 0, size, size);
        const colors = ['#777b68', '#4d5548', '#8d8b76', '#343d36'];
        for (let i = 0; i < 70; i++) {
            context.fillStyle = colors[Math.floor(random() * colors.length)];
            context.globalAlpha = 0.22 + random() * 0.2;
            context.beginPath();
            const x = random() * size;
            const y = random() * size;
            const radius = 10 + random() * 34;
            for (let point = 0; point < 8; point++) {
                const angle = point / 8 * Math.PI * 2;
                const r = radius * (0.55 + random() * 0.65);
                const px = x + Math.cos(angle) * r;
                const py = y + Math.sin(angle) * r;
                if (point === 0) context.moveTo(px, py);
                else context.lineTo(px, py);
            }
            context.closePath();
            context.fill();
        }
        context.globalAlpha = 1;
    });
}

function createGlowTexture() {
    return canvasTexture(128, (context, size) => {
        const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(0.18, 'rgba(255,255,255,0.9)');
        gradient.addColorStop(0.48, 'rgba(255,255,255,0.24)');
        gradient.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
    });
}

function createLabelTexture(symbol, color) {
    return canvasTexture(128, (context, size) => {
        context.clearRect(0, 0, size, size);
        context.fillStyle = 'rgba(8,12,18,0.88)';
        context.strokeStyle = color;
        context.lineWidth = 5;
        context.beginPath();
        context.roundRect(10, 10, size - 20, size - 20, 20);
        context.fill();
        context.stroke();
        context.fillStyle = color;
        context.font = '700 64px Arial, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(symbol, size / 2, size / 2 + 3);
    });
}

const THEMES = [
    { sky: 0x101a26, fog: 0x18222b, ground: 0x8a8272, sun: 0xffd7a3, hemiSky: 0xc7dcff, hemiGround: 0x393129, sunPower: 3.1 },
    { sky: 0x10231d, fog: 0x1b3027, ground: 0x66745a, sun: 0xffe0aa, hemiSky: 0xc9e8d2, hemiGround: 0x263326, sunPower: 2.8 },
    { sky: 0x1d2330, fog: 0x2b313b, ground: 0x777a78, sun: 0xd8e6ff, hemiSky: 0xd7e5ff, hemiGround: 0x2d3138, sunPower: 2.5 },
    { sky: 0x211b1b, fog: 0x322725, ground: 0x887565, sun: 0xffc27d, hemiSky: 0xffd8b0, hemiGround: 0x3b2a24, sunPower: 3.2 },
    { sky: 0x17202b, fog: 0x25303c, ground: 0x707a7d, sun: 0xc8dcff, hemiSky: 0xd5e6ff, hemiGround: 0x29333c, sunPower: 2.3 },
    { sky: 0x13251c, fog: 0x203629, ground: 0x5f7552, sun: 0xffdf9e, hemiSky: 0xcde7c4, hemiGround: 0x223222, sunPower: 2.7 },
    { sky: 0x181b24, fog: 0x272b35, ground: 0x6f7073, sun: 0xd7e2ff, hemiSky: 0xc7d5f2, hemiGround: 0x292b31, sunPower: 2.2 },
    { sky: 0x102530, fog: 0x1c3945, ground: 0x7b8178, sun: 0xffe0ad, hemiSky: 0xc5e9f2, hemiGround: 0x2b3a3c, sunPower: 3.0 },
    { sky: 0x211d29, fog: 0x302a39, ground: 0x797379, sun: 0xe4d5ff, hemiSky: 0xd9cdf5, hemiGround: 0x302a37, sunPower: 2.4 },
    { sky: 0x261619, fog: 0x3a2022, ground: 0x77645c, sun: 0xffb17a, hemiSky: 0xffc9a8, hemiGround: 0x351f1d, sunPower: 3.4 }
];

export class Tank3DRenderer {
    constructor({ canvas, logicalWidth, logicalHeight, tileSize }) {
        this.canvas = canvas;
        this.logicalWidth = logicalWidth;
        this.logicalHeight = logicalHeight;
        this.tileSize = tileSize;
        this.worldWidth = logicalWidth / tileSize * WORLD_TILE;
        this.worldDepth = logicalHeight / tileSize * WORLD_TILE;
        this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
        this.pixelRatio = this.maxPixelRatio;
        this.frameTimes = [];
        this.qualityTimer = 0;
        this.elapsed = 0;
        this.frameCounter = 0;
        this.currentLevel = -1;
        this.tankMeshes = new Map();
        this.bulletMeshes = new Map();
        this.powerUpMeshes = new Map();
        this.explosionMeshes = new Map();
        this.lastBushKey = '';
        this.cameraCenter = new THREE.Vector3();
        this.cameraDirection = new THREE.Vector3(0, 0.86, 0.51).normalize();
        this.cameraBasePosition = new THREE.Vector3();
        this.cameraShakeOffset = new THREE.Vector3();
        this.cameraCorners = [];
        for (const x of [-this.worldWidth / 2 - 5, this.worldWidth / 2 + 5]) {
            for (const y of [0, 5]) {
                for (const z of [-this.worldDepth / 2 - 5, this.worldDepth / 2 + 5]) {
                    this.cameraCorners.push(new THREE.Vector3(x, y, z));
                }
            }
        }
        this.viewMode = 'arena';
        this.baseFov = 48;
        this.firstPersonFov = 75;
        this.fpEyeHeight = 2.0;
        this.fpYaw = 0;
        this.fpNeedsSnap = true;
        this.fpPosition = new THREE.Vector3();
        this.fpForward = new THREE.Vector3(0, 0, -1);
        this.tempVector = new THREE.Vector3();
        this.tempColor = new THREE.Color();
        this.tempQuaternion = new THREE.Quaternion();
        this.dummy = new THREE.Object3D();

        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(this.pixelRatio);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.shadowMap.autoUpdate = false;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x101a26);
        this.scene.fog = new THREE.FogExp2(0x18222b, 0.0085);
        this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 800);
        this.camera.position.set(0, 70, 42);
        this.camera.lookAt(this.cameraCenter);

        this.glowTexture = createGlowTexture();
        this.camoTexture = createCamoTexture();
        this.groundTexture = createGroundTexture();
        this.groundTexture.repeat.set(20, 15);
        this.brickTexture = createBrickTexture();
        this.steelTexture = createSteelTexture();
        this.tankMaterials = new Map();
        this.geometries = this.createGeometries();
        this.materials = this.createMaterials();

        this.createLighting();
        this.createArena();
        this.createInstancedWorld();
        this.createParticleSystem();
        this.createBase();
        this.resize();
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas);
        window.addEventListener('resize', () => this.resize());
        canvas.style.opacity = '1';
    }

    createGeometries() {
        return {
            track: new THREE.BoxGeometry(0.58, 0.72, 3.45),
            wheel: new THREE.CylinderGeometry(0.29, 0.29, 0.2, 12),
            hull: new THREE.BoxGeometry(2.45, 0.72, 3.05),
            frontPlate: new THREE.BoxGeometry(2.25, 0.18, 0.9),
            turret: new THREE.CylinderGeometry(0.88, 1.02, 0.52, 12),
            turretTop: new THREE.BoxGeometry(1.45, 0.42, 1.55),
            barrel: new THREE.CylinderGeometry(0.1, 0.14, 2.25, 10),
            muzzle: new THREE.CylinderGeometry(0.17, 0.17, 0.42, 10),
            hatch: new THREE.CylinderGeometry(0.38, 0.38, 0.12, 12),
            antenna: new THREE.CylinderGeometry(0.025, 0.035, 1.25, 6),
            headlight: new THREE.BoxGeometry(0.24, 0.16, 0.1),
            bullet: new THREE.SphereGeometry(0.14, 10, 8),
            tracer: new THREE.CylinderGeometry(0.045, 0.045, 1.3, 6),
            powerUp: new THREE.OctahedronGeometry(0.72, 0),
            powerUpRing: new THREE.TorusGeometry(1.0, 0.055, 6, 28),
            explosionCore: new THREE.SphereGeometry(1, 16, 12),
            particle: new THREE.IcosahedronGeometry(1, 0)
        };
    }

    createMaterials() {
        const concrete = new THREE.MeshStandardMaterial({ color: 0x64615a, roughness: 0.94, metalness: 0.02 });
        const darkMetal = new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.5, metalness: 0.72 });
        const rubber = new THREE.MeshStandardMaterial({ color: 0x141718, roughness: 0.92, metalness: 0.05 });
        const brick = new THREE.MeshStandardMaterial({ map: this.brickTexture, bumpMap: this.brickTexture, bumpScale: 0.12, roughness: 0.93, metalness: 0.0 });
        const steel = new THREE.MeshStandardMaterial({ map: this.steelTexture, bumpMap: this.steelTexture, bumpScale: 0.055, roughness: 0.48, metalness: 0.72 });
        const bush = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0, flatShading: true });
        const ground = new THREE.MeshStandardMaterial({ map: this.groundTexture, bumpMap: this.groundTexture, bumpScale: 0.16, color: 0x8a8272, roughness: 0.98, metalness: 0.0 });
        const base = new THREE.MeshStandardMaterial({ color: 0x5c625b, roughness: 0.66, metalness: 0.42 });
        const baseAccent = new THREE.MeshStandardMaterial({ color: 0xe9c46a, emissive: 0xe9a93b, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.55 });
        return { concrete, darkMetal, rubber, brick, steel, bush, ground, base, baseAccent };
    }

    createLighting() {
        this.hemisphere = new THREE.HemisphereLight(0xc7dcff, 0x393129, 1.7);
        this.scene.add(this.hemisphere);
        this.sun = new THREE.DirectionalLight(0xffd7a3, 3.1);
        this.sun.position.set(-24, 38, 18);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(2048, 2048);
        this.sun.shadow.camera.left = -46;
        this.sun.shadow.camera.right = 46;
        this.sun.shadow.camera.top = 40;
        this.sun.shadow.camera.bottom = -40;
        this.sun.shadow.camera.near = 1;
        this.sun.shadow.camera.far = 110;
        this.sun.shadow.bias = -0.00035;
        this.sun.shadow.normalBias = 0.025;
        this.scene.add(this.sun);
        this.fill = new THREE.DirectionalLight(0x8fbaff, 0.65);
        this.fill.position.set(25, 16, -22);
        this.scene.add(this.fill);
    }

    createArena() {
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.worldWidth + 48, this.worldDepth + 48), this.materials.ground);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.04;
        ground.receiveShadow = true;
        this.scene.add(ground);
        this.ground = ground;

        const barrierGeometry = new THREE.BoxGeometry(2.2, 1.45, this.worldDepth + 4.4);
        const frontGeometry = new THREE.BoxGeometry(this.worldWidth + 4.4, 1.45, 2.2);
        for (const x of [-this.worldWidth / 2 - 1.1, this.worldWidth / 2 + 1.1]) {
            const barrier = new THREE.Mesh(barrierGeometry, this.materials.concrete);
            barrier.position.set(x, 0.72, 0);
            barrier.castShadow = true;
            barrier.receiveShadow = true;
            this.scene.add(barrier);
        }
        for (const z of [-this.worldDepth / 2 - 1.1, this.worldDepth / 2 + 1.1]) {
            const barrier = new THREE.Mesh(frontGeometry, this.materials.concrete);
            barrier.position.set(0, 0.72, z);
            barrier.castShadow = true;
            barrier.receiveShadow = true;
            this.scene.add(barrier);
        }

        const random = seededRandom(992);
        const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
        const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x5d5b54, roughness: 0.96, flatShading: true });
        const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 46);
        for (let i = 0; i < 46; i++) {
            const side = i % 4;
            const along = (random() - 0.5) * (side < 2 ? this.worldDepth + 18 : this.worldWidth + 18);
            const distance = (side < 2 ? this.worldWidth / 2 : this.worldDepth / 2) + 5 + random() * 12;
            const x = side < 2 ? (side === 0 ? -distance : distance) : along;
            const z = side < 2 ? along : (side === 2 ? -distance : distance);
            const scale = 0.5 + random() * 1.8;
            this.dummy.position.set(x, scale * 0.35, z);
            this.dummy.rotation.set(random(), random() * Math.PI, random());
            this.dummy.scale.set(scale, scale * 0.55, scale * 0.85);
            this.dummy.updateMatrix();
            rocks.setMatrixAt(i, this.dummy.matrix);
        }
        rocks.castShadow = true;
        rocks.receiveShadow = true;
        this.scene.add(rocks);
    }

    createInstancedWorld() {
        this.brickWalls = new THREE.InstancedMesh(new THREE.BoxGeometry(WORLD_TILE * 0.98, 2.55, WORLD_TILE * 0.98), this.materials.brick, 512);
        this.steelWalls = new THREE.InstancedMesh(new THREE.BoxGeometry(WORLD_TILE * 0.98, 2.15, WORLD_TILE * 0.98), this.materials.steel, 512);
        for (const mesh of [this.brickWalls, this.steelWalls]) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(mesh);
        }
        this.bushMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.materials.bush, 900);
        this.bushMesh.castShadow = true;
        this.bushMesh.receiveShadow = true;
        this.bushMesh.frustumCulled = false;
        this.bushMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.bushMesh);
    }

    createParticleSystem() {
        const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending });
        this.particleMesh = new THREE.InstancedMesh(this.geometries.particle, material, 700);
        this.particleMesh.frustumCulled = false;
        this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.particleMesh);
    }

    createBase() {
        this.baseGroup = new THREE.Group();
        const platform = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.45, 8), this.materials.concrete);
        platform.position.y = 0.22;
        platform.scale.x = 1.4;
        platform.castShadow = true;
        platform.receiveShadow = true;
        this.baseGroup.add(platform);
        const bunker = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 1.55, 8), this.materials.base);
        bunker.position.y = 1.05;
        bunker.castShadow = true;
        bunker.receiveShadow = true;
        this.baseGroup.add(bunker);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.materials.base);
        dome.position.y = 1.82;
        dome.castShadow = true;
        this.baseGroup.add(dome);
        this.baseCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 16), this.materials.baseAccent);
        this.baseCore.position.y = 2.78;
        this.baseGroup.add(this.baseCore);
        const antenna = new THREE.Mesh(this.geometries.antenna, this.materials.darkMetal);
        antenna.position.set(0.85, 3.0, 0.2);
        this.baseGroup.add(antenna);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), this.materials.baseAccent);
        beacon.position.set(0.85, 3.65, 0.2);
        this.baseGroup.add(beacon);
        this.baseGroup.visible = false;
        this.scene.add(this.baseGroup);
    }

    getTankMaterials(color) {
        const key = `${color.main}-${color.accent}`;
        if (this.tankMaterials.has(key)) return this.tankMaterials.get(key);
        const hull = new THREE.MeshStandardMaterial({ color: color.main, map: this.camoTexture, roughness: 0.52, metalness: 0.48 });
        const accent = new THREE.MeshStandardMaterial({ color: color.accent, emissive: color.accent, emissiveIntensity: 0.22, roughness: 0.38, metalness: 0.62 });
        const materials = { hull, accent };
        this.tankMaterials.set(key, materials);
        return materials;
    }

    createTank(tank) {
        const group = new THREE.Group();
        const materials = this.getTankMaterials(tank.color);
        const addMesh = (geometry, material, position, rotation = null, castShadow = true) => {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(...position);
            if (rotation) mesh.rotation.set(...rotation);
            mesh.castShadow = castShadow;
            mesh.receiveShadow = true;
            group.add(mesh);
            return mesh;
        };
        addMesh(this.geometries.track, this.materials.rubber, [-1.32, 0.55, 0]);
        addMesh(this.geometries.track, this.materials.rubber, [1.32, 0.55, 0]);
        for (const x of [-1.32, 1.32]) {
            for (const z of [-1.12, -0.38, 0.38, 1.12]) {
                addMesh(this.geometries.wheel, this.materials.darkMetal, [x, 0.48, z], [0, 0, Math.PI / 2], false);
            }
        }
        addMesh(this.geometries.hull, materials.hull, [0, 0.93, 0]);
        addMesh(this.geometries.frontPlate, materials.hull, [0, 1.02, -1.48], [-0.24, 0, 0]);
        const turret = new THREE.Group();
        turret.position.y = 1.48;
        const turretBase = new THREE.Mesh(this.geometries.turret, materials.hull);
        turretBase.castShadow = true;
        turret.add(turretBase);
        const turretTop = new THREE.Mesh(this.geometries.turretTop, materials.hull);
        turretTop.position.y = 0.35;
        turretTop.castShadow = true;
        turret.add(turretTop);
        const barrel = new THREE.Mesh(this.geometries.barrel, materials.accent);
        barrel.geometry = barrel.geometry.clone();
        barrel.geometry.rotateX(Math.PI / 2);
        barrel.position.set(0, 0.38, -1.45);
        barrel.castShadow = true;
        turret.add(barrel);
        const muzzle = new THREE.Mesh(this.geometries.muzzle, materials.accent);
        muzzle.geometry = muzzle.geometry.clone();
        muzzle.geometry.rotateX(Math.PI / 2);
        muzzle.position.set(0, 0.38, -2.62);
        muzzle.castShadow = true;
        turret.add(muzzle);
        const hatch = new THREE.Mesh(this.geometries.hatch, materials.accent);
        hatch.position.set(0.25, 0.64, 0.2);
        turret.add(hatch);
        const antenna = new THREE.Mesh(this.geometries.antenna, this.materials.darkMetal);
        antenna.position.set(-0.58, 1.0, 0.52);
        turret.add(antenna);
        group.add(turret);
        addMesh(this.geometries.headlight, materials.accent, [-0.88, 1.02, -1.93], null, false);
        addMesh(this.geometries.headlight, materials.accent, [0.88, 1.02, -1.93], null, false);
        const shield = new THREE.Mesh(new THREE.SphereGeometry(2.25, 18, 12), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.14, wireframe: true, depthWrite: false }));
        shield.position.y = 1.25;
        shield.visible = false;
        group.add(shield);
        group.userData.turret = turret;
        group.userData.shield = shield;
        const scale = tank.width / (this.tileSize * 0.9);
        group.scale.setScalar(scale);
        this.scene.add(group);
        return group;
    }

    createBullet(bullet) {
        const group = new THREE.Group();
        const piercing = bullet.type === 'piercing';
        const color = piercing ? 0xc084fc : 0xffd166;
        const coreMaterial = new THREE.MeshBasicMaterial({ color });
        const core = new THREE.Mesh(this.geometries.bullet, coreMaterial);
        group.add(core);
        const tracer = new THREE.Mesh(this.geometries.tracer, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
        tracer.geometry = tracer.geometry.clone();
        tracer.geometry.rotateX(Math.PI / 2);
        tracer.position.z = 0.72;
        group.add(tracer);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTexture, color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.set(1.5, 1.5, 1.5);
        group.add(halo);
        if (piercing) group.scale.setScalar(1.45);
        this.scene.add(group);
        return group;
    }

    createPowerUp(powerUp) {
        const group = new THREE.Group();
        const color = new THREE.Color(powerUp.config.color);
        const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.55 });
        const crystal = new THREE.Mesh(this.geometries.powerUp, material);
        crystal.castShadow = true;
        group.add(crystal);
        const ring = new THREE.Mesh(this.geometries.powerUpRing, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: createLabelTexture(powerUp.config.symbol, powerUp.config.color), transparent: true, depthWrite: false }));
        label.position.y = 1.45;
        label.scale.set(1.25, 1.25, 1.25);
        group.add(label);
        this.scene.add(group);
        return group;
    }

    createExplosion(explosion) {
        const group = new THREE.Group();
        const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
        const fireMaterial = new THREE.MeshBasicMaterial({ color: 0xff7a18, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x3b3b3b, transparent: true, opacity: 0.5, depthWrite: false });
        const core = new THREE.Mesh(this.geometries.explosionCore, coreMaterial);
        const fire = new THREE.Mesh(this.geometries.explosionCore, fireMaterial);
        const smoke = new THREE.Mesh(this.geometries.explosionCore, smokeMaterial);
        group.add(core, fire, smoke);
        group.userData = { core, fire, smoke };
        this.scene.add(group);
        return group;
    }

    toWorld(x, y, height = 0) {
        return this.tempVector.set(
            (x / this.logicalWidth - 0.5) * this.worldWidth,
            height,
            (y / this.logicalHeight - 0.5) * this.worldDepth
        );
    }

    syncWalls(walls) {
        let brickCount = 0;
        let steelCount = 0;
        for (const wall of walls) {
            const mesh = wall.type === 'steel' ? this.steelWalls : this.brickWalls;
            const index = wall.type === 'steel' ? steelCount++ : brickCount++;
            if (index >= mesh.instanceMatrix.count) continue;
            this.toWorld(wall.x + wall.width / 2, wall.y + wall.height / 2, wall.type === 'steel' ? 1.075 : 1.275);
            this.dummy.position.copy(this.tempVector);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();
            mesh.setMatrixAt(index, this.dummy.matrix);
        }
        this.brickWalls.count = brickCount;
        this.steelWalls.count = steelCount;
        this.brickWalls.instanceMatrix.needsUpdate = true;
        this.steelWalls.instanceMatrix.needsUpdate = true;
    }

    syncBushes(bushes, level) {
        const key = `${level}-${bushes.length}`;
        if (key === this.lastBushKey) return;
        this.lastBushKey = key;
        const random = seededRandom(5000 + level * 97 + bushes.length);
        let count = 0;
        for (const bush of bushes) {
            for (let i = 0; i < 7; i++) {
                if (count >= this.bushMesh.instanceMatrix.count) break;
                const x = bush.x + random() * bush.width;
                const y = bush.y + random() * bush.height;
                const scale = 0.55 + random() * 0.75;
                this.toWorld(x, y, 0.55 + random() * 0.45);
                this.dummy.position.copy(this.tempVector);
                this.dummy.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.3);
                this.dummy.scale.set(scale * 1.25, scale * 0.78, scale * 1.15);
                this.dummy.updateMatrix();
                this.bushMesh.setMatrixAt(count, this.dummy.matrix);
                const green = 0.24 + random() * 0.18;
                this.bushMesh.setColorAt(count, new THREE.Color(green * 0.72, green, green * 0.48));
                count++;
            }
        }
        this.bushMesh.count = count;
        this.bushMesh.instanceMatrix.needsUpdate = true;
        if (this.bushMesh.instanceColor) this.bushMesh.instanceColor.needsUpdate = true;
    }

    syncBase(base) {
        this.baseGroup.visible = Boolean(base);
        if (!base) return;
        this.toWorld(base.x + base.width / 2, base.y + base.height / 2, 0);
        this.baseGroup.position.copy(this.tempVector);
        this.baseGroup.rotation.z = base.destroyed ? 0.22 : 0;
        this.baseCore.material = base.destroyed ? this.materials.darkMetal : this.materials.baseAccent;
    }

    syncTanks(player, enemies, dt) {
        const active = new Set();
        const tanks = player ? [player, ...enemies] : enemies;
        for (const tank of tanks) {
            active.add(tank);
            let mesh = this.tankMeshes.get(tank);
            if (!mesh) {
                mesh = this.createTank(tank);
                this.toWorld(tank.x + tank.width / 2, tank.y + tank.height / 2, 0);
                mesh.position.copy(this.tempVector);
                mesh.rotation.y = DIRECTION_ANGLES[tank.direction] || 0;
                this.tankMeshes.set(tank, mesh);
            }
            this.toWorld(tank.x + tank.width / 2, tank.y + tank.height / 2, 0);
            mesh.position.copy(this.tempVector);
            const targetAngle = DIRECTION_ANGLES[tank.direction] || 0;
            mesh.rotation.y = targetAngle;
            const blinking = (tank.invincible && Math.floor(tank.invincibilityTimer / 8) % 2 === 0) ||
                (tank.starInvincible && Math.floor(tank.starInvincibleTimer / 4) % 2 === 0);
            mesh.visible = !blinking && !(this.viewMode === 'firstPerson' && tank === player);
            const shield = mesh.userData.shield;
            shield.visible = Boolean(tank.armor || tank.starInvincible);
            shield.material.color.set(tank.starInvincible ? 0xfacc15 : 0x60a5fa);
            shield.material.opacity = tank.starInvincible ? 0.2 + Math.sin(this.elapsed * 0.012) * 0.06 : 0.13;
            shield.rotation.y += dt * 0.0012;
        }
        for (const [tank, mesh] of this.tankMeshes) {
            if (!active.has(tank)) {
                this.scene.remove(mesh);
                this.tankMeshes.delete(tank);
            }
        }
    }

    syncBullets(bullets) {
        const active = new Set();
        for (const bullet of bullets) {
            active.add(bullet);
            let mesh = this.bulletMeshes.get(bullet);
            if (!mesh) {
                mesh = this.createBullet(bullet);
                this.bulletMeshes.set(bullet, mesh);
            }
            this.toWorld(bullet.x + bullet.width / 2, bullet.y + bullet.height / 2, 1.15);
            mesh.position.copy(this.tempVector);
            mesh.rotation.y = DIRECTION_ANGLES[bullet.direction] || 0;
            const pulse = 1 + Math.sin(this.elapsed * 0.025 + bullet.x) * 0.12;
            mesh.scale.setScalar((bullet.type === 'piercing' ? 1.45 : 1) * pulse);
        }
        for (const [bullet, mesh] of this.bulletMeshes) {
            if (!active.has(bullet)) {
                this.scene.remove(mesh);
                this.bulletMeshes.delete(bullet);
            }
        }
    }

    syncPowerUps(powerUps) {
        const active = new Set();
        let index = 0;
        for (const powerUp of powerUps) {
            active.add(powerUp);
            let mesh = this.powerUpMeshes.get(powerUp);
            if (!mesh) {
                mesh = this.createPowerUp(powerUp);
                this.powerUpMeshes.set(powerUp, mesh);
            }
            this.toWorld(powerUp.x + powerUp.width / 2, powerUp.y + powerUp.height / 2, 1.45 + Math.sin(this.elapsed * 0.003 + index) * 0.22);
            mesh.position.copy(this.tempVector);
            mesh.rotation.y = this.elapsed * 0.0018 + index;
            mesh.visible = !(powerUp.lifetime < 300 && Math.floor(powerUp.blinkTimer / 15) % 2 === 0);
            index++;
        }
        for (const [powerUp, mesh] of this.powerUpMeshes) {
            if (!active.has(powerUp)) {
                this.scene.remove(mesh);
                this.powerUpMeshes.delete(powerUp);
            }
        }
    }

    syncExplosions(explosions) {
        const active = new Set();
        for (const explosion of explosions) {
            active.add(explosion);
            let mesh = this.explosionMeshes.get(explosion);
            if (!mesh) {
                mesh = this.createExplosion(explosion);
                this.explosionMeshes.set(explosion, mesh);
            }
            const progress = Math.max(0, explosion.life / explosion.maxLife);
            const size = explosion.size / this.tileSize * WORLD_TILE;
            this.toWorld(explosion.x, explosion.y, 1.1);
            mesh.position.copy(this.tempVector);
            const { core, fire, smoke } = mesh.userData;
            const coreScale = size * (0.35 + (1 - progress) * 0.55);
            core.scale.setScalar(coreScale);
            core.material.opacity = Math.max(0, (progress - 0.55) / 0.45);
            fire.scale.setScalar(size * (0.55 + (1 - progress) * 0.85));
            fire.material.opacity = progress * 0.82;
            smoke.scale.setScalar(size * (0.7 + (1 - progress) * 1.25));
            smoke.position.y = (1 - progress) * size * 1.1;
            smoke.material.opacity = (1 - progress) * 0.48;
        }
        for (const [explosion, mesh] of this.explosionMeshes) {
            if (!active.has(explosion)) {
                this.scene.remove(mesh);
                this.explosionMeshes.delete(explosion);
            }
        }
    }

    syncParticles(particles) {
        let count = 0;
        for (const particle of particles) {
            if (count >= this.particleMesh.instanceMatrix.count) break;
            const alpha = Math.max(0, particle.life / particle.maxLife);
            const smoke = particle.type === 'smoke';
            this.toWorld(particle.x, particle.y, smoke ? 1.6 + (1 - alpha) * 1.8 : 1.05);
            this.dummy.position.copy(this.tempVector);
            this.dummy.rotation.set(0, 0, 0);
            const scale = particle.size / this.tileSize * WORLD_TILE * (smoke ? 1.8 : 1) * (0.35 + alpha * 0.65);
            this.dummy.scale.setScalar(Math.max(0.01, scale));
            this.dummy.updateMatrix();
            this.particleMesh.setMatrixAt(count, this.dummy.matrix);
            this.tempColor.set(particle.color);
            if (smoke) this.tempColor.multiplyScalar(0.38);
            this.particleMesh.setColorAt(count, this.tempColor);
            count++;
        }
        this.particleMesh.count = count;
        this.particleMesh.instanceMatrix.needsUpdate = true;
        if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    applyTheme(level) {
        if (level === this.currentLevel) return;
        this.currentLevel = level;
        const theme = THEMES[level % THEMES.length];
        this.scene.background.set(theme.sky);
        this.scene.fog.color.set(theme.fog);
        this.materials.ground.color.set(theme.ground);
        this.sun.color.set(theme.sun);
        this.sun.intensity = theme.sunPower;
        this.hemisphere.color.set(theme.hemiSky);
        this.hemisphere.groundColor.set(theme.hemiGround);
    }

    setViewMode(mode) {
        const next = mode === 'firstPerson' ? 'firstPerson' : 'arena';
        if (next !== this.viewMode) {
            this.viewMode = next;
            if (next === 'firstPerson') this.fpNeedsSnap = true;
        }
        return this.viewMode;
    }

    toggleViewMode() {
        return this.setViewMode(this.viewMode === 'arena' ? 'firstPerson' : 'arena');
    }

    updateCamera(state, dt) {
        this.cameraShakeOffset.set(0, 0, 0);
        if (state.screenShake && state.screenShake.duration > 0) {
            const strength = state.screenShake.intensity * 0.035;
            this.cameraShakeOffset.set(
                (Math.random() - 0.5) * strength,
                (Math.random() - 0.5) * strength,
                (Math.random() - 0.5) * strength
            );
        }
        const usingFirstPerson = this.viewMode === 'firstPerson' && state.player;
        if (usingFirstPerson) {
            this.updateFirstPersonCamera(state.player, dt);
        } else {
            this.camera.position.copy(this.cameraBasePosition).add(this.cameraShakeOffset);
            this.camera.lookAt(this.cameraCenter);
        }
        const targetFov = usingFirstPerson ? this.firstPersonFov : this.baseFov;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
            const t = 1 - Math.exp(-dt / 110);
            this.camera.fov += (targetFov - this.camera.fov) * t;
            this.camera.updateProjectionMatrix();
        }
    }

    updateFirstPersonCamera(player, dt) {
        this.toWorld(player.x + player.width / 2, player.y + player.height / 2, this.fpEyeHeight);
        const targetYaw = DIRECTION_ANGLES[player.direction] || 0;
        if (this.fpNeedsSnap) {
            this.fpYaw = targetYaw;
            this.fpPosition.copy(this.tempVector);
            this.fpNeedsSnap = false;
        } else {
            const t = 1 - Math.exp(-dt / 90);
            let diff = targetYaw - this.fpYaw;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            this.fpYaw += diff * t;
            this.fpPosition.lerp(this.tempVector, t);
        }
        this.fpForward.set(-Math.sin(this.fpYaw), 0, -Math.cos(this.fpYaw));
        this.camera.position.copy(this.fpPosition).add(this.cameraShakeOffset);
        this.camera.lookAt(
            this.fpPosition.x + this.fpForward.x,
            this.fpEyeHeight,
            this.fpPosition.z + this.fpForward.z
        );
    }

    fitCameraToArena() {
        let nearDistance = 20;
        let farDistance = 800;
        for (let i = 0; i < 16; i++) {
            const distance = (nearDistance + farDistance) / 2;
            this.camera.position.copy(this.cameraCenter).addScaledVector(this.cameraDirection, distance);
            this.camera.lookAt(this.cameraCenter);
            this.camera.updateMatrixWorld();
            let fits = true;
            for (const corner of this.cameraCorners) {
                this.tempVector.copy(corner).project(this.camera);
                if (Math.abs(this.tempVector.x) > 0.95 || Math.abs(this.tempVector.y) > 0.9) {
                    fits = false;
                    break;
                }
            }
            if (fits) farDistance = distance;
            else nearDistance = distance;
        }
        this.cameraBasePosition.copy(this.cameraCenter).addScaledVector(this.cameraDirection, farDistance);
        this.camera.position.copy(this.cameraBasePosition);
        this.camera.lookAt(this.cameraCenter);
        this.scene.fog.density = 0.45 / farDistance;
    }

    adaptQuality(dt) {
        this.frameTimes.push(dt);
        this.qualityTimer += dt;
        if (this.frameTimes.length < 100 || this.qualityTimer < 2500) return;
        const average = this.frameTimes.reduce((sum, value) => sum + value, 0) / this.frameTimes.length;
        let nextRatio = this.pixelRatio;
        if (average > 20.5 && this.pixelRatio > 0.65) nextRatio = Math.max(0.65, this.pixelRatio - 0.1);
        else if (average < 15.8 && this.pixelRatio < this.maxPixelRatio) nextRatio = Math.min(this.maxPixelRatio, this.pixelRatio + 0.05);
        if (Math.abs(nextRatio - this.pixelRatio) > 0.01) {
            this.pixelRatio = nextRatio;
            this.renderer.setPixelRatio(this.pixelRatio);
            this.resize();
        }
        this.frameTimes.length = 0;
        this.qualityTimer = 0;
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return;
        this.renderer.setSize(rect.width, rect.height, false);
        this.camera.aspect = rect.width / rect.height;
        this.camera.updateProjectionMatrix();
        this.fitCameraToArena();
    }

    render(state, dt) {
        this.elapsed += dt;
        this.applyTheme(state.currentLevel);
        this.syncWalls(state.walls);
        this.syncBushes(state.bushes, state.currentLevel);
        this.syncBase(state.base);
        this.syncTanks(state.player, state.enemies, dt);
        this.syncBullets(state.bullets);
        this.syncPowerUps(state.powerUps);
        this.syncExplosions(state.explosions);
        this.syncParticles(state.particles);
        this.updateCamera(state, dt);
        this.adaptQuality(dt);
        this.renderer.shadowMap.needsUpdate = this.frameCounter++ % 2 === 0;
        this.renderer.render(this.scene, this.camera);
    }
}

window.Tank3DRenderer = Tank3DRenderer;
