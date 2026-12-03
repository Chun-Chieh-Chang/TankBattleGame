window.addEventListener('load', function () {
    const canvas = document.getElementById('gameCanvas');
    const gameContainer = document.getElementById('game-container');
    const ctx = canvas.getContext('2d');
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const endBtn = document.getElementById('endBtn');
    const fullscreenBtn = document.getElementById('fullscreenBtn');
    const viewBtn = document.getElementById('viewBtn');
    const menuToggleBtn = document.getElementById('menuToggleBtn');
    const menuCloseBtn = document.getElementById('menuCloseBtn');
    const menuBackdrop = document.getElementById('menuBackdrop');
    const loadingOverlay = document.getElementById('loading-overlay');

    let pausedByMenu = false;

    function setMobileMenuOpen(open) {
        const isOpen = Boolean(open);
        document.body.classList.toggle('mobile-menu-open', isOpen);
        if (menuToggleBtn) {
            menuToggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            menuToggleBtn.setAttribute('aria-label', isOpen ? '關閉選單' : '開啟選單');
            menuToggleBtn.textContent = isOpen ? '✕' : '☰';
        }
        if (menuBackdrop) {
            menuBackdrop.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
        }
        if (isOpen && gameState === 'PLAYING') {
            gameState = 'PAUSED';
            pausedByMenu = true;
            if (pauseBtn) pauseBtn.textContent = '繼續遊戲';
            pauseBackgroundMusic();
        } else if (!isOpen && pausedByMenu && gameState === 'PAUSED') {
            gameState = 'PLAYING';
            pausedByMenu = false;
            if (pauseBtn) pauseBtn.textContent = '暫停遊戲';
            resumeBackgroundMusic();
        } else if (!isOpen) {
            pausedByMenu = false;
        }
    }

    // --- 遊戲設定 ---
    const TILE_SIZE = 48;
    const MAP_WIDTH_TILES = 20;
    const MAP_HEIGHT_TILES = 15;
    const GAME_WIDTH = MAP_WIDTH_TILES * TILE_SIZE;
    const GAME_HEIGHT = MAP_HEIGHT_TILES * TILE_SIZE;

    let hudScale = 1;
    let hudOffsetX = 0;
    let hudOffsetY = 0;
    let renderer3d = null;

    function resizeHudCanvas() {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
        hudScale = Math.min(canvas.width / GAME_WIDTH, canvas.height / GAME_HEIGHT);
        hudOffsetX = (canvas.width - GAME_WIDTH * hudScale) / 2;
        hudOffsetY = (canvas.height - GAME_HEIGHT * hudScale) / 2;
    }

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if (document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
            }
        } catch (error) {
            console.warn('無法切換全螢幕:', error);
        }
    }

    function updateFullscreenButton() {
        if (fullscreenBtn) fullscreenBtn.textContent = document.fullscreenElement ? '退出全螢幕' : '全螢幕';
    }

    function toggleViewMode() {
        if (!renderer3d) return;
        const mode = renderer3d.toggleViewMode();
        document.body.classList.toggle('fp-view', mode === 'firstPerson');
        if (viewBtn) viewBtn.textContent = mode === 'firstPerson' ? '鳥瞰視角' : '第一視角';
    }

    resizeHudCanvas();
    requestAnimationFrame(resizeHudCanvas);
    window.addEventListener('resize', resizeHudCanvas);
    if (window.ResizeObserver) new ResizeObserver(resizeHudCanvas).observe(canvas);
    document.addEventListener('fullscreenchange', () => {
        resizeHudCanvas();
        updateFullscreenButton();
    });

    const TANK_SIZE = TILE_SIZE * 0.9;
    const TANK_SPEED = 2.5; // Slightly faster for responsiveness
    const BULLET_SPEED = 7; // Faster bullets
    const BULLET_SIZE = 10;
    const PLAYER_START_LIVES = 3;
    const INVINCIBILITY_TIME = 180; // 3 seconds (60fps) -> will need to update timers too!
    const BLINK_INTERVAL = 8; // 閃爍間隔

    // --- 視覺增強設定 ---
    const VISUAL_EFFECTS = {
        BACKGROUND_ANIMATION: true,
        SMOOTH_MOVEMENT: true,
        PARTICLE_EFFECTS: true,
        SCREEN_SHAKE: true,
        ENHANCED_UI: true
    };

    // 背景動畫變數
    let backgroundOffset = 0;
    let screenShake = { x: 0, y: 0, intensity: 0, duration: 0 };
    let particles = [];
    let bgGradientCache = null; // 霓虹背景漸層快取，避免每幀重新建立
    
    // --- 優化物件池與網格 ---
    let bulletPool, particlePool, spatialGrid;
    try {
        bulletPool = new ObjectPool(() => new Bullet(0, 0, 'up', null), 200);
        particlePool = new ObjectPool(() => new Particle(0, 0), 300);
        spatialGrid = new SpatialGrid(GAME_WIDTH, GAME_HEIGHT, TILE_SIZE * 2);
    } catch (e) {
        console.warn('Optimization classes not loaded, falling back to standard instantiation', e);
        // Fallback or handle error
    }

    // --- 顏色與敵人設定（復古街機霓虹 Synthwave 色票） ---
    const COLORS = {
        PLAYER: { main: '#05d9e8', accent: '#00fff0', glow: 'rgba(5, 217, 232, 0.65)' },
        ENEMY_NORMAL: { main: '#ff2e97', accent: '#ff6ec7', glow: 'rgba(255, 46, 151, 0.6)' },
        ENEMY_TOUGH: { main: '#ff9e00', accent: '#ffc766', glow: 'rgba(255, 158, 0, 0.6)' },
        BULLET: '#f9f871',
        BRICK: { main: '#c724b1', highlight: '#ff6ec7', shadow: '#5a0e63', glow: 'rgba(199, 36, 177, 0.35)' },
        STEEL: { main: '#3fd1e0', highlight: '#b8fff5', shadow: '#0c4a52', rivet: '#05d9e8', glow: 'rgba(63, 209, 224, 0.35)' },
        BUSH: { main: 'rgba(157, 78, 221, 0.55)', dark: 'rgba(90, 24, 154, 0.6)', light: 'rgba(200, 140, 255, 0.6)', glow: 'rgba(157, 78, 221, 0.4)' },
        BASE: { main: '#f9f871', shadow: '#ff9e00', destroyed: '#3a2a4a', glow: 'rgba(249, 248, 113, 0.6)' },
        BACKGROUND: { main: '#0a0118', grid: 'rgba(5, 217, 232, 0.16)', accent: '#1a0b2e', sun: ['#ff2e97', '#ff9e00', '#f9f871'] },
        EXPLOSION: ['#ffffff', '#f9f871', '#ff9e00', '#ff2e97'],
        UI: { main: '#f8f4ff', accent: '#05d9e8', success: '#00ff9c', warning: '#ff9e00', danger: '#ff2e97' },
        PARTICLE: { spark: '#f9f871', smoke: '#9d4edd', energy: '#ff6ec7' }
    };
    const ENEMY_TYPES = {
        NORMAL: { colors: COLORS.ENEMY_NORMAL, health: 2, speed: 0.85, points: 100 }, // 增加血量和速度
        TOUGH: { colors: COLORS.ENEMY_TOUGH, health: 3, speed: 0.75, points: 300 },   // 增加血量和速度
        ELITE: { colors: { main: '#9d4edd', accent: '#c77dff', glow: 'rgba(157, 78, 221, 0.65)' }, health: 4, speed: 0.9, points: 500 } // 新增精英敵人
    };

    // --- 街機風格字型（需搭配 index.html 引入的 Google Fonts） ---
    const FONT_DISPLAY = '"Press Start 2P", "Courier New", monospace'; // 像素標題字
    const FONT_UI = '"Orbitron", "Courier New", monospace'; // HUD／內文字

    // --- AI 增強設定 ---
    const AI_CONFIG = {
        FORMATION_DISTANCE: TILE_SIZE * 3, // 陣型保持距離
        COORDINATION_RANGE: TILE_SIZE * 5, // 協調攻擊範圍
        RETREAT_HEALTH_THRESHOLD: 0.15, // 血量低於15%時撤退（更低的撤退閾值）
        AMBUSH_PROBABILITY: 0.25, // 埋伏機率（提高）
        FLANKING_PROBABILITY: 0.35, // 包夸機率（提高）
        GROUP_ATTACK_THRESHOLD: 2, // 當2人時群攻（降低閾值）
        SMART_PATHFINDING: true, // 智能尋路
        DYNAMIC_DIFFICULTY: true, // 動態難度
        ENEMY_SHOOT_COOLDOWN: 20, // 敵人射擊冷卻時間（從35降勺20，更快連續射擊）
        AGGRESSIVE_BONUS_SPEED: 1.2, // 攻擊性坦克速度加成
        COMBAT_AGGRESSION: 0.7 // 提高戰鬥積極性
    };

    // --- 道具系統設定 ---
    const POWERUP_TYPES = {
        RAPID_FIRE: { color: '#ff3860', symbol: 'R', duration: 600, points: 200 }, // 10秒快速射擊
        ARMOR: { color: '#3fd1e0', symbol: 'A', duration: 900, points: 300 }, // 15秒護甲
        EXTRA_LIFE: { color: '#00ff9c', symbol: 'L', duration: 0, points: 500 }, // 額外生命
        INVINCIBLE: { color: '#f9f871', symbol: 'S', duration: 300, points: 1000 }, // 5秒無敵星星
        SHOTGUN: { color: '#ff2e97', symbol: 'W', duration: 600, points: 400 }, // 散彈槍
        LASER: { color: '#c77dff', symbol: 'Z', duration: 400, points: 500 } // 雷射
    };
    const POWERUP_SPAWN_CHANCE = 0.15; // 15%機率生成道具
    const POWERUP_SIZE = TILE_SIZE * 0.8;
    const POWERUP_LIFETIME = 1200; // 20秒後消失

    // --- 音效系統設定 ---
    const AUDIO_ENABLED = true;
    let audioContext;
    let audioInitialized = false;
    let backgroundMusic = null; // 背景音樂控制器
    let musicPlaying = false; // 背景音樂播放狀態

    // 初始化音效系統（自動啟動）
    function initAudio() {
        if (audioInitialized || !AUDIO_ENABLED) return;
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            audioInitialized = true;
            initSfxEngine();
            console.log('音效系統已啟動');

            // 初始化成功後開始播放背景音樂
            startBackgroundMusic();
        } catch (error) {
            console.warn('無法初始化音效:', error);
            audioInitialized = false;
        }
    }

    const POINTS = {
        ENEMY_NORMAL: 100,
        ENEMY_TOUGH: 300,
        LEVEL_COMPLETE: 1000,
        BRICK_DESTROY: 10
    };

    // --- 地圖佈局 ---
    // 關卡資料已移至 levels.js
    const levelLayouts = LEVEL_LAYOUTS;

    let keys = {}, player, base;
    let enemies = [], bullets = [], walls = [], explosions = [], bushes = [], powerUps = [];
    let playerLives, playerSpawnPos;
    let currentLevel = 0;
    let gameState = 'MENU'; // PLAYING, PAUSED, LEVEL_CLEAR, GAME_OVER, MENU
    let playerScore = 0;
    let highScore = parseInt(localStorage.getItem('tankGameHighScore')) || 0;
    let showAIStats = false; // AI狀態面板顯示開關
    let gameFrame = 0;
    let collisionGrid = []; // 碰撞網格快取，用於優化AI尋路性能
    const joystickInput = { x: 0, y: 0, active: false, direction: null, speedScale: 0 };
    const directionStack = []; // 鍵盤四向按鍵堆疊（最新按鍵優先，杜絕同時雙鍵造成斜角漂移）

    function mapKeyToDirection(code) {
        if (code === 'ArrowUp' || code === 'KeyW') return 'up';
        if (code === 'ArrowDown' || code === 'KeyS') return 'down';
        if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
        if (code === 'ArrowRight' || code === 'KeyD') return 'right';
        return null;
    }

    function pushDirectionKey(dir) {
        if (!dir) return;
        const idx = directionStack.indexOf(dir);
        if (idx !== -1) directionStack.splice(idx, 1);
        directionStack.push(dir);
    }

    function removeDirectionKey(dir) {
        if (!dir) return;
        const idx = directionStack.indexOf(dir);
        if (idx !== -1) directionStack.splice(idx, 1);
    }

    function resolveJoystickDirection(dx, dy, prevDir) {
        const angle = Math.atan2(dy, dx);
        const hysteresis = 0.105; // ~6° 遲滯帶，避免手指停在 45° 邊界時頻繁抖動切換
        const centers = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
        if (prevDir && centers[prevDir] !== undefined) {
            let diff = angle - centers[prevDir];
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= Math.PI / 4 + hysteresis) return prevDir;
        }
        return Math.abs(dx) >= Math.abs(dy)
            ? (dx >= 0 ? 'right' : 'left')
            : (dy >= 0 ? 'down' : 'up');
    }

    class InputHandler {
        constructor() {
            window.addEventListener('keydown', (e) => {
                keys[e.code] = true;
                if (!e.repeat) pushDirectionKey(mapKeyToDirection(e.code));

                if (e.code === 'KeyF') {
                    toggleFullscreen();
                }

                // V鍵切換第一視角/鳥瞰視角
                if (e.code === 'KeyV') {
                    toggleViewMode();
                }

                // I鍵切換AI狀態面板
                if (e.code === 'KeyI') {
                    showAIStats = !showAIStats;
                    console.log(`AI狀態面板: ${showAIStats ? '開啟' : '關閉'}`);
                }

                // Enter鍵進入下一關或重新開始遊戲
                if (e.code === 'Enter') {
                    try {
                        if (!audioInitialized) {
                            initAudio(); // 初始化音效
                        }

                        if (gameState === 'LEVEL_CLEAR') {
                            console.log(`Enter鍵進入下一關: ${currentLevel} -> ${currentLevel + 1}`);
                            currentLevel++;
                            init(currentLevel, false, true); // 強制開始
                        }
                        else if (gameState === 'GAME_OVER') {
                            console.log('Enter鍵重新開始遊戲');
                            currentLevel = 0;
                            init(currentLevel, true, true); // 強制開始
                        }
                    } catch (error) {
                        console.error('Enter鍵事件錯誤:', error);
                    }
                }
            });
            window.addEventListener('keyup', (e) => {
                keys[e.code] = false;
                removeDirectionKey(mapKeyToDirection(e.code));
            });
            window.addEventListener('blur', () => {
                directionStack.length = 0;
            });

            // Touch Controls Support (Virtual Joystick + Multi-touch Shoot)
            this.setupTouchControls();
        }

        setupTouchControls() {
            const joystickZone = document.getElementById('joystick-zone');
            const joystickBase = document.getElementById('joystick-base');
            const joystickKnob = document.getElementById('joystick-knob');
            const shootBtn = document.getElementById('btn-shoot');

            if (joystickZone && joystickBase && joystickKnob) {
                let activeTouchId = null;
                let mouseDragging = false;
                let centerX = 0;
                let centerY = 0;
                let maxRadius = 38;
                const deadzone = 0.14;

                const syncBaseGeometry = () => {
                    const rect = joystickBase.getBoundingClientRect();
                    centerX = rect.left + rect.width / 2;
                    centerY = rect.top + rect.height / 2;
                    const knobHalf = joystickKnob.offsetWidth ? joystickKnob.offsetWidth / 2 : 24;
                    maxRadius = Math.max(24, rect.width / 2 - knobHalf * 0.45);
                };

                const updateStick = (clientX, clientY) => {
                    const rawDx = clientX - centerX;
                    const rawDy = clientY - centerY;
                    const dist = Math.hypot(rawDx, rawDy);
                    const clampedDist = Math.min(dist, maxRadius);
                    const angle = Math.atan2(rawDy, rawDx);
                    const offsetX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
                    const offsetY = dist > 0 ? Math.sin(angle) * clampedDist : 0;

                    joystickKnob.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0)`;

                    const normMag = clampedDist / maxRadius;
                    if (normMag < deadzone) {
                        joystickInput.x = 0;
                        joystickInput.y = 0;
                        joystickInput.active = false;
                        joystickInput.direction = null;
                        joystickInput.speedScale = 0;
                    } else {
                        const scaledMag = Math.min(1, (normMag - deadzone) / (1 - deadzone));
                        joystickInput.x = Math.cos(angle) * scaledMag;
                        joystickInput.y = Math.sin(angle) * scaledMag;
                        joystickInput.active = true;
                        joystickInput.direction = resolveJoystickDirection(rawDx, rawDy, joystickInput.direction);
                        joystickInput.speedScale = Math.min(1, scaledMag / 0.45);
                    }
                };

                const resetStick = () => {
                    activeTouchId = null;
                    mouseDragging = false;
                    joystickInput.x = 0;
                    joystickInput.y = 0;
                    joystickInput.active = false;
                    joystickInput.direction = null;
                    joystickInput.speedScale = 0;
                    joystickZone.classList.remove('active');
                    joystickKnob.style.transform = 'translate3d(0, 0, 0)';
                };

                joystickZone.addEventListener('touchstart', (e) => {
                    if (activeTouchId !== null) return;
                    const touch = e.changedTouches[0];
                    if (!touch) return;
                    e.preventDefault();
                    if (!audioInitialized) initAudio();
                    activeTouchId = touch.identifier;
                    syncBaseGeometry();
                    joystickZone.classList.add('active');
                    updateStick(touch.clientX, touch.clientY);
                }, { passive: false });

                window.addEventListener('touchmove', (e) => {
                    if (activeTouchId === null) return;
                    for (let i = 0; i < e.changedTouches.length; i++) {
                        const touch = e.changedTouches[i];
                        if (touch.identifier === activeTouchId) {
                            e.preventDefault();
                            updateStick(touch.clientX, touch.clientY);
                            break;
                        }
                    }
                }, { passive: false });

                const endTouch = (e) => {
                    if (activeTouchId === null) return;
                    for (let i = 0; i < e.changedTouches.length; i++) {
                        if (e.changedTouches[i].identifier === activeTouchId) {
                            resetStick();
                            break;
                        }
                    }
                };
                window.addEventListener('touchend', endTouch, { passive: true });
                window.addEventListener('touchcancel', endTouch, { passive: true });

                // Desktop / Playwright pointer fallback for testing virtual joystick
                joystickZone.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    mouseDragging = true;
                    syncBaseGeometry();
                    joystickZone.classList.add('active');
                    updateStick(e.clientX, e.clientY);
                });
                window.addEventListener('mousemove', (e) => {
                    if (!mouseDragging) return;
                    updateStick(e.clientX, e.clientY);
                });
                window.addEventListener('mouseup', () => {
                    if (mouseDragging) resetStick();
                });
                window.addEventListener('blur', resetStick);
            }

            if (shootBtn) {
                let shootTouchId = null;
                const setShooting = (active) => {
                    keys['Space'] = active;
                    shootBtn.classList.toggle('active', active);
                };

                shootBtn.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    if (!audioInitialized) initAudio();
                    const touch = e.changedTouches[0];
                    if (touch) shootTouchId = touch.identifier;
                    setShooting(true);
                }, { passive: false });

                const releaseShootTouch = (e) => {
                    if (shootTouchId === null) return;
                    for (let i = 0; i < e.changedTouches.length; i++) {
                        if (e.changedTouches[i].identifier === shootTouchId) {
                            shootTouchId = null;
                            setShooting(false);
                            break;
                        }
                    }
                };
                window.addEventListener('touchend', releaseShootTouch, { passive: true });
                window.addEventListener('touchcancel', releaseShootTouch, { passive: true });

                shootBtn.addEventListener('mousedown', (e) => { e.preventDefault(); setShooting(true); });
                shootBtn.addEventListener('mouseup', (e) => { e.preventDefault(); setShooting(false); });
                shootBtn.addEventListener('mouseleave', () => setShooting(false));
            }
        }
    }

    function drawTankBody(ctx, x, y, size, direction, colors) {
        const rx = Math.round(x);
        const ry = Math.round(y);
        const treadWidth = size * 0.2;
        const bodyWidth = size * 0.6;
        const bodyHeight = size * 0.8;
        const bodyVOffset = size * 0.1;
        const bodyHOffset = size * 0.1;

        // 地面陰影，讓戰車有懸浮於霓虹地板上的立體感
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(rx + size / 2, ry + size * 0.9, size * 0.42, size * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();

        // 履帶（加上分段紋理，避免整塊死板）
        ctx.fillStyle = colors.accent;
        if (direction === 'up' || direction === 'down') {
            ctx.fillRect(rx, ry, treadWidth, size);
            ctx.fillRect(rx + size - treadWidth, ry, treadWidth, size);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            for (let t = 1; t < size; t += 6) {
                ctx.fillRect(rx, ry + t, treadWidth, 2);
                ctx.fillRect(rx + size - treadWidth, ry + t, treadWidth, 2);
            }
        } else {
            ctx.fillRect(rx, ry, size, treadWidth);
            ctx.fillRect(rx, ry + size - treadWidth, size, treadWidth);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            for (let t = 1; t < size; t += 6) {
                ctx.fillRect(rx + t, ry, 2, treadWidth);
                ctx.fillRect(rx + t, ry + size - treadWidth, 2, treadWidth);
            }
        }

        // 車身：線性漸層做出霓虹斜切的立體感，並加上亮邊描邊
        let bodyRect;
        if (direction === 'up' || direction === 'down') {
            bodyRect = { x: rx + treadWidth, y: ry + bodyVOffset, w: bodyWidth, h: bodyHeight };
        } else {
            bodyRect = { x: rx + bodyHOffset, y: ry + treadWidth, w: bodyHeight, h: bodyWidth };
        }
        const bodyGrad = ctx.createLinearGradient(bodyRect.x, bodyRect.y, bodyRect.x + bodyRect.w, bodyRect.y + bodyRect.h);
        bodyGrad.addColorStop(0, colors.accent);
        bodyGrad.addColorStop(0.5, colors.main);
        bodyGrad.addColorStop(1, colors.accent);
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(bodyRect.x, bodyRect.y, bodyRect.w, bodyRect.h);
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bodyRect.x + 0.75, bodyRect.y + 0.75, bodyRect.w - 1.5, bodyRect.h - 1.5);

        const cannonWidth = size * 0.15;
        const cannonLength = size * 0.4;
        ctx.fillStyle = colors.accent;

        switch (direction) {
            case 'up':
                ctx.fillRect(bodyRect.x + bodyRect.w / 2 - cannonWidth / 2, bodyRect.y - cannonLength, cannonWidth, cannonLength);
                break;
            case 'down':
                ctx.fillRect(bodyRect.x + bodyRect.w / 2 - cannonWidth / 2, bodyRect.y + bodyRect.h, cannonWidth, cannonLength);
                break;
            case 'left':
                ctx.fillRect(bodyRect.x - cannonLength, bodyRect.y + bodyRect.h / 2 - cannonWidth / 2, cannonLength, cannonWidth);
                break;
            case 'right':
                ctx.fillRect(bodyRect.x + bodyRect.w, bodyRect.y + bodyRect.h / 2 - cannonWidth / 2, cannonLength, cannonWidth);
                break;
        }

        // 駕駛艙艙蓋：車身中央的霓虹光點細節
        ctx.fillStyle = colors.main;
        ctx.beginPath();
        ctx.arc(bodyRect.x + bodyRect.w / 2, bodyRect.y + bodyRect.h / 2, size * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    class Tank {
        constructor(x, y, color, direction = 'up') {
            this.x = x; this.y = y; this.width = TANK_SIZE; this.height = TANK_SIZE;
            this.collisionSize = TILE_SIZE * 0.78;
            this.color = color; this.speed = TANK_SPEED; this.direction = direction;
            this.shootCooldown = 0;
            // 平滑移動系統
            this.smoothX = x; this.smoothY = y;
            this.targetX = x; this.targetY = y;
            this.smoothSpeed = 0.2;
        }
        takeDamage(amount = 1) {
            this.health -= amount;
        }
        draw(ctx) {
            // 平滑移動更新
            if (VISUAL_EFFECTS.SMOOTH_MOVEMENT) {
                this.smoothX += (this.x - this.smoothX) * this.smoothSpeed;
                this.smoothY += (this.y - this.smoothY) * this.smoothSpeed;
            } else {
                this.smoothX = this.x;
                this.smoothY = this.y;
            }

            this.drawTankWithEffects(ctx, this.smoothX, this.smoothY, this.width, this.direction, this.color);
        }

        drawTankWithEffects(ctx, x, y, size, direction, colors) {
            const rx = Math.round(x);
            const ry = Math.round(y);

            // 霓虹發光效果
            if (colors.glow) {
                ctx.save();
                ctx.shadowColor = colors.glow;
                ctx.shadowBlur = 18;
                drawTankBody(ctx, rx, ry, size, direction, colors);
                ctx.restore();
            } else {
                drawTankBody(ctx, rx, ry, size, direction, colors);
            }
        }

        getHitbox(x = this.x, y = this.y) {
            const offset = (this.width - this.collisionSize) / 2;
            return { x: x + offset, y: y + offset, width: this.collisionSize, height: this.collisionSize };
        }

        getColliderAt(x = this.x, y = this.y) {
            const rect = this.getHitbox(x, y);

            // Check Base + Walls：改用 collisionGrid 做 O(1) 網格查詢（通常只需檢查 1~4 格），
            // 取代原本每次移動都要掃描整個 walls 陣列的 O(walls) 做法。
            const candidates = getWallCandidates(rect);
            if (candidates) {
                for (const obstacle of candidates) {
                    if (checkCollision(rect, obstacle)) return obstacle;
                }
            } else {
                // Fallback：collisionGrid 尚未建立時（例如遊戲剛啟動的極早期），退回原本線性掃描，確保行為不中斷
                if (base && !base.destroyed && checkCollision(rect, base)) return base;
                for (const wall of walls) {
                    if (checkCollision(rect, wall)) return wall;
                }
            }

            // Check Tanks：戰車數量通常很少（<10），直接掃描即可，
            // 改用手動迴圈取代 [player, ...enemies].filter(...)，避免每次呼叫都產生新陣列造成 GC 壓力
            if (player && player !== this && checkCollision(rect, player.getHitbox())) return player;
            for (let i = 0; i < enemies.length; i++) {
                const tank = enemies[i];
                if (tank !== this && checkCollision(rect, tank.getHitbox())) return tank;
            }

            return null;
        }

        getCollider() {
            return this.getColliderAt(this.x, this.y);
        }

        findCornerAlignment(desiredDir, step, collider, padding) {
            if (!collider || collider instanceof Tank) return null;
            const maxAssist = TILE_SIZE * 0.48;
            const probe = Math.max(step, 1);

            if (desiredDir === 'left' || desiredDir === 'right') {
                const signX = desiredDir === 'right' ? 1 : -1;
                const testX = Math.max(0, Math.min(GAME_WIDTH - this.width, this.x + signX * probe));
                const hb = this.getHitbox(testX, this.y);
                const overlapTop = (collider.y + collider.height) - hb.y;
                const overlapBottom = (hb.y + hb.height) - collider.y;
                const dirY = overlapTop < overlapBottom ? 1 : -1;
                const shiftMag = Math.min(overlapTop, overlapBottom);
                if (shiftMag <= 0 || shiftMag > maxAssist) return null;

                const neededShift = shiftMag + padding;
                const clearY = this.y + dirY * neededShift;
                if (clearY < 0 || clearY + this.height > GAME_HEIGHT) return null;
                if (this.getColliderAt(testX, clearY)) return null;

                return {
                    alignDir: dirY > 0 ? 'down' : 'up',
                    axis: 'y',
                    sign: dirY,
                    neededShift
                };
            }

            const signY = desiredDir === 'down' ? 1 : -1;
            const testY = Math.max(0, Math.min(GAME_HEIGHT - this.height, this.y + signY * probe));
            const hb = this.getHitbox(this.x, testY);
            const overlapLeft = (collider.x + collider.width) - hb.x;
            const overlapRight = (hb.x + hb.width) - collider.x;
            const dirX = overlapLeft < overlapRight ? 1 : -1;
            const shiftMag = Math.min(overlapLeft, overlapRight);
            if (shiftMag <= 0 || shiftMag > maxAssist) return null;

            const neededShift = shiftMag + padding;
            const clearX = this.x + dirX * neededShift;
            if (clearX < 0 || clearX + this.width > GAME_WIDTH) return null;
            if (this.getColliderAt(clearX, testY)) return null;

            return {
                alignDir: dirX > 0 ? 'right' : 'left',
                axis: 'x',
                sign: dirX,
                neededShift
            };
        }

        // 純四向履帶行駛＋預轉向軌道對齊：
        // 不變量：每幀位移嚴格平行於 this.direction（零斜角漂移、零螃蟹橫移），
        // 若轉向被牆角阻擋且鄰側有巷口，則先順著履帶對齊巷口再自動轉入（零堵牆角）。
        moveCardinal(desiredDir, step) {
            if (!desiredDir || step <= 0) return false;
            const padding = 0.01;
            const hitboxOffset = (this.width - this.collisionSize) / 2;

            const isHorizontal = desiredDir === 'left' || desiredDir === 'right';
            const sign = (desiredDir === 'right' || desiredDir === 'down') ? 1 : -1;
            const prevX = this.x;
            const prevY = this.y;

            const tryX = isHorizontal
                ? Math.max(0, Math.min(GAME_WIDTH - this.width, this.x + sign * step))
                : this.x;
            const tryY = !isHorizontal
                ? Math.max(0, Math.min(GAME_HEIGHT - this.height, this.y + sign * step))
                : this.y;

            const collider = this.getColliderAt(tryX, tryY);
            if (!collider) {
                this.direction = desiredDir;
                this.x = tryX;
                this.y = tryY;
                this.targetX = this.x;
                this.targetY = this.y;
                if (Math.random() < 0.1) {
                    createParticles(this.x + this.width / 2, this.y + this.height, 1, 'smoke');
                }
                return Math.abs(this.x - prevX) > 0.001 || Math.abs(this.y - prevY) > 0.001;
            }

            // 先確認是否有相鄰開放巷口可對齊（避免貼牆前被微幅位移影響判定）
            const align = this.findCornerAlignment(desiredDir, step, collider, padding);
            if (align) {
                const alignStep = Math.min(step, align.neededShift);
                const nextX = align.axis === 'x' ? this.x + align.sign * alignStep : this.x;
                const nextY = align.axis === 'y' ? this.y + align.sign * alignStep : this.y;
                if (
                    nextX >= 0 && nextX + this.width <= GAME_WIDTH &&
                    nextY >= 0 && nextY + this.height <= GAME_HEIGHT &&
                    !this.getColliderAt(nextX, nextY)
                ) {
                    // >1.5px 時讓車頭順向朝對齊方向行駛，徹底消除螃蟹橫移與斜角漂移；
                    // <=1.5px 的極微小誤差僅做純單軸微調，避免車身出現 1 幀閃爍旋轉。
                    if (align.neededShift > 1.5) {
                        this.direction = align.alignDir;
                    } else {
                        this.direction = desiredDir;
                    }
                    this.x = nextX;
                    this.y = nextY;
                    this.targetX = this.x;
                    this.targetY = this.y;
                    if (Math.random() < 0.1) {
                        createParticles(this.x + this.width / 2, this.y + this.height, 1, 'smoke');
                    }
                    return true;
                }
            }

            // 面對連續平面牆或無可繞行巷口：車頭轉向目標方向並貼齊障礙物邊緣停止
            this.direction = desiredDir;
            const colRect = collider.getHitbox ? collider.getHitbox() : collider;
            if (isHorizontal) {
                const clampedX = sign > 0
                    ? colRect.x - this.collisionSize - hitboxOffset - padding
                    : colRect.x + colRect.width - hitboxOffset + padding;
                const boundedX = Math.max(0, Math.min(GAME_WIDTH - this.width, clampedX));
                if (!this.getColliderAt(boundedX, this.y)) this.x = boundedX;
            } else {
                const clampedY = sign > 0
                    ? colRect.y - this.collisionSize - hitboxOffset - padding
                    : colRect.y + colRect.height - hitboxOffset + padding;
                const boundedY = Math.max(0, Math.min(GAME_HEIGHT - this.height, clampedY));
                if (!this.getColliderAt(this.x, boundedY)) this.y = boundedY;
            }
            this.targetX = this.x;
            this.targetY = this.y;
            return Math.abs(this.x - prevX) > 0.05 || Math.abs(this.y - prevY) > 0.05;
        }

        move(dx, dy) {
            const padding = 0.01; // Small buffer
            const hitboxOffset = (this.width - this.collisionSize) / 2;
            let moved = false;

            // --- X Axis ---
            if (dx !== 0) {
                const prevX = this.x;
                this.x += dx;
                if (this.x < 0) this.x = 0;
                else if (this.x + this.width > GAME_WIDTH) this.x = GAME_WIDTH - this.width;

                const collider = this.getCollider();
                if (collider) {
                    const colRect = collider.getHitbox ? collider.getHitbox() : collider;
                    if (dx > 0) this.x = colRect.x - this.collisionSize - hitboxOffset - padding;
                    else if (dx < 0) this.x = colRect.x + colRect.width - hitboxOffset + padding;
                    if (Math.abs(this.x - prevX) > 0.05) moved = true;
                } else {
                    moved = true;
                }
            }

            // --- Y Axis ---
            if (dy !== 0) {
                const prevY = this.y;
                this.y += dy;
                if (this.y < 0) this.y = 0;
                else if (this.y + this.height > GAME_HEIGHT) this.y = GAME_HEIGHT - this.height;

                const collider = this.getCollider();
                if (collider) {
                    const colRect = collider.getHitbox ? collider.getHitbox() : collider;
                    if (dy > 0) this.y = colRect.y - this.collisionSize - hitboxOffset - padding;
                    else if (dy < 0) this.y = colRect.y + colRect.height - hitboxOffset + padding;
                    if (Math.abs(this.y - prevY) > 0.05) moved = true;
                } else {
                    moved = true;
                }
            }

            this.targetX = this.x;
            this.targetY = this.y;

            if ((Math.abs(dx) > 0 || Math.abs(dy) > 0) && Math.random() < 0.1) {
                createParticles(this.x + this.width / 2, this.y + this.height, 1, 'smoke');
            }

            return moved;
        }

        // 檢查坦克是否被嵌入障礙物中
        isEmbedded() {
            const currentHitbox = this.getHitbox();

            // 檢查是否與牆壁重疊
            for (const wall of walls) {
                if (checkCollision(currentHitbox, wall)) {
                    return true;
                }
            }

            // 檢查是否與基地重疊
            if (base && !base.destroyed && checkCollision(currentHitbox, base)) {
                return true;
            }

            // 檢查邊界
            if (this.x < 0 || this.x + this.width > GAME_WIDTH ||
                this.y < 0 || this.y + this.height > GAME_HEIGHT) {
                return true;
            }

            return false;
        }

        // 將坦克移動到最近的有效位置
        unstickFromObstacles() {
            if (!this.isEmbedded()) return true;

            console.log(`Tank at (${this.x}, ${this.y}) is embedded, attempting to unstick...`);

            // 嘗試在附近找到有效位置
            const searchRadius = TILE_SIZE;
            const step = TANK_SPEED;

            // 搜索螺旋模式
            for (let radius = step; radius <= searchRadius; radius += step) {
                for (let angle = 0; angle < 360; angle += 45) {
                    const radians = (angle * Math.PI) / 180;
                    const testX = this.x + Math.cos(radians) * radius;
                    const testY = this.y + Math.sin(radians) * radius;

                    // 確保在邊界內
                    if (testX >= 0 && testX + this.width <= GAME_WIDTH &&
                        testY >= 0 && testY + this.height <= GAME_HEIGHT) {

                        const testHitbox = this.getHitbox(testX, testY);
                        let hasCollision = false;

                        // 檢查所有碰撞
                        for (const wall of walls) {
                            if (checkCollision(testHitbox, wall)) {
                                hasCollision = true;
                                break;
                            }
                        }

                        if (!hasCollision && base && !base.destroyed && checkCollision(testHitbox, base)) {
                            hasCollision = true;
                        }

                        if (!hasCollision) {
                            const otherTanks = [player, ...enemies].filter(t => t !== this && t);
                            for (const tank of otherTanks) {
                                if (checkCollision(testHitbox, tank.getHitbox())) {
                                    hasCollision = true;
                                    break;
                                }
                            }
                        }

                        if (!hasCollision) {
                            console.log(`Successfully unstuck tank to (${testX}, ${testY})`);
                            this.x = testX;
                            this.y = testY;
                            this.targetX = testX;
                            this.targetY = testY;
                            return true;
                        }
                    }
                }
            }

            // 如果螺旋搜索失敗，嘗試移動到預定義的安全位置
            const safePositions = [
                { x: TILE_SIZE * 2, y: TILE_SIZE * 2 },
                { x: GAME_WIDTH - TILE_SIZE * 3, y: TILE_SIZE * 2 },
                { x: TILE_SIZE * 2, y: GAME_HEIGHT - TILE_SIZE * 3 },
                { x: GAME_WIDTH - TILE_SIZE * 3, y: GAME_HEIGHT - TILE_SIZE * 3 },
                { x: GAME_WIDTH / 2, y: TILE_SIZE * 2 },
                { x: GAME_WIDTH / 2, y: GAME_HEIGHT - TILE_SIZE * 3 }
            ];

            for (const pos of safePositions) {
                const testHitbox = this.getHitbox(pos.x, pos.y);
                let hasCollision = false;

                for (const wall of walls) {
                    if (checkCollision(testHitbox, wall)) {
                        hasCollision = true;
                        break;
                    }
                }

                if (!hasCollision && base && !base.destroyed && checkCollision(testHitbox, base)) {
                    hasCollision = true;
                }

                if (!hasCollision) {
                    const otherTanks = [player, ...enemies].filter(t => t !== this && t);
                    for (const tank of otherTanks) {
                        if (checkCollision(testHitbox, tank.getHitbox())) {
                            hasCollision = true;
                            break;
                        }
                    }
                }

                if (!hasCollision) {
                    console.log(`Emergency unstick: moved tank to safe position (${pos.x}, ${pos.y})`);
                    this.x = pos.x;
                    this.y = pos.y;
                    this.targetX = pos.x;
                    this.targetY = pos.y;
                    return true;
                }
            }

            console.warn(`Failed to unstick tank at (${this.x}, ${this.y})`);
            return false;
        }

        // 驗證坦克位置並修正
        validateAndFixPosition() {
            if (this.isEmbedded()) {
                return this.unstickFromObstacles();
            }
            return true;
        }

        shoot() {
            let cooldownTime;
            if (this instanceof Player && this.rapidFire) {
                cooldownTime = 8; // 玩家快速射擊（更快）
            } else if (this instanceof Player) {
                cooldownTime = 15; // 玩家正常射擊（從60降勺15，允許連續射擊）
            } else if (this instanceof Enemy) {
                if (this.isElite) {
                    cooldownTime = this.eliteShootCooldown; // 精英敵人特殊冷卻
                } else {
                    cooldownTime = AI_CONFIG.ENEMY_SHOOT_COOLDOWN; // 普通敵人冷卻
                }
            } else {
                cooldownTime = 15; // 預設冷卻時間（減少）
            }

            if (this.shootCooldown <= 0) {
                let bulletX, bulletY, center_x = this.x + this.width / 2, center_y = this.y + this.height / 2;
                // Normal Shoot Logic moved to separate execution for overrides
                this.executeShoot();
                this.shootCooldown = cooldownTime;

                // 播放射擊音效
                playSound('SHOOT');
            }
        }

        executeShoot() {
            let bulletX, bulletY;
            const center_x = this.x + this.width / 2;
            const center_y = this.y + this.height / 2;

            switch (this.direction) {
                case 'up': bulletX = center_x - BULLET_SIZE / 2; bulletY = this.y - BULLET_SIZE; break;
                case 'down': bulletX = center_x - BULLET_SIZE / 2; bulletY = this.y + this.height; break;
                case 'left': bulletX = this.x - BULLET_SIZE; bulletY = center_y - BULLET_SIZE / 2; break;
                case 'right': bulletX = this.x + this.width; bulletY = center_y - BULLET_SIZE / 2; break;
            }
            const b = bulletPool ? bulletPool.get(bulletX, bulletY, this.direction, this) : new Bullet(bulletX, bulletY, this.direction, this);
            bullets.push(b);
            // 槍口火光效果
            createParticles(bulletX + BULLET_SIZE / 2, bulletY + BULLET_SIZE / 2, 3, 'spark');
        }
        update(timeScale = 1) { if (this.shootCooldown > 0) this.shootCooldown -= 1 * timeScale; }
    }

    class Player extends Tank {
        constructor(x, y) {
            super(x, y, COLORS.PLAYER, 'up');
            this.invincible = false;
            this.invincibilityTimer = 0;
            // 道具效果
            this.rapidFire = false;
            this.rapidFireTimer = 0;
            this.armor = false;
            this.armorTimer = 0;
            this.starInvincible = false;
            this.starInvincibleTimer = 0;
            this.weapon = 'normal'; // 'normal', 'shotgun', 'laser'
            this.weaponTimer = 0;
        }
        update(timeScale = 1) {
            super.update(timeScale);

            // 處理無敵時間
            if (this.invincible) {
                this.invincibilityTimer--;
                if (this.invincibilityTimer <= 0) {
                    this.invincible = false;
                }
            }

            // 處理道具效果計時器
            if (this.rapidFire) {
                this.rapidFireTimer--;
                if (this.rapidFireTimer <= 0) {
                    this.rapidFire = false;
                }
            }

            if (this.armor) {
                this.armorTimer--;
                if (this.armorTimer <= 0) {
                    this.armor = false;
                }
            }

            if (this.starInvincible) {
                this.starInvincibleTimer--;
                if (this.starInvincibleTimer <= 0) {
                    this.starInvincible = false;
                }
            }

            // 驗證位置，防止嵌入
            this.validateAndFixPosition();

            // WASD and Arrow Keys support
            // Normalize diagonal movement? For now, keep simple (one axis dominance or both)
            // 嚴格四向輸入：鍵盤採最新按鍵優先（directionStack），虛擬搖桿採四向遲滯映射，
            // 確保位移向量永遠與履帶朝向一致，徹底消除斜角漂移。
            let desiredDir = directionStack.length > 0 ? directionStack[directionStack.length - 1] : null;
            let speedScale = 1;

            if (!desiredDir) {
                if (keys['ArrowUp'] || keys['KeyW']) desiredDir = 'up';
                else if (keys['ArrowDown'] || keys['KeyS']) desiredDir = 'down';
                else if (keys['ArrowLeft'] || keys['KeyA']) desiredDir = 'left';
                else if (keys['ArrowRight'] || keys['KeyD']) desiredDir = 'right';
                else if (joystickInput.active && joystickInput.direction) {
                    desiredDir = joystickInput.direction;
                    speedScale = joystickInput.speedScale;
                }
            }

            if (desiredDir) {
                this.moveCardinal(desiredDir, this.speed * speedScale * timeScale);
            }

            if (keys['Space']) this.shoot();
        }

        executeShoot() {
            let bulletX, bulletY;
            if (this.weapon === 'shotgun') {
                const spread = ['up', 'down'].includes(this.direction) ? ['left', 'right'] : ['up', 'down'];
                // Main bullet
                super.executeShoot();
                
                const center_x = this.x + this.width / 2;
                const center_y = this.y + this.height / 2;
                let perpX = 0, perpY = 0;

                if (this.direction === 'up' || this.direction === 'down') { perpX = 15; }
                else { perpY = 15; }

                switch (this.direction) {
                    case 'up': bulletX = center_x - BULLET_SIZE / 2; bulletY = this.y - BULLET_SIZE; break;
                    case 'down': bulletX = center_x - BULLET_SIZE / 2; bulletY = this.y + this.height; break;
                    case 'left': bulletX = this.x - BULLET_SIZE; bulletY = center_y - BULLET_SIZE / 2; break;
                    case 'right': bulletX = this.x + this.width; bulletY = center_y - BULLET_SIZE / 2; break;
                }

                const b1 = bulletPool ? bulletPool.get(bulletX + perpX, bulletY + perpY, this.direction, this) : new Bullet(bulletX + perpX, bulletY + perpY, this.direction, this);
                const b2 = bulletPool ? bulletPool.get(bulletX - perpX, bulletY - perpY, this.direction, this) : new Bullet(bulletX - perpX, bulletY - perpY, this.direction, this);
                bullets.push(b1);
                bullets.push(b2);

            } else if (this.weapon === 'laser') {
                const center_x = this.x + this.width / 2;
                const center_y = this.y + this.height / 2;
                bulletX = center_x - BULLET_SIZE / 2; bulletY = center_y - BULLET_SIZE / 2;
                switch (this.direction) {
                    case 'up': bulletY = this.y - BULLET_SIZE; break;
                    case 'down': bulletY = this.y + this.height; break;
                    case 'left': bulletX = this.x - BULLET_SIZE; break;
                    case 'right': bulletX = this.x + this.width; break;
                }
                // Piercing bullet type
                const b = bulletPool ? bulletPool.get(bulletX, bulletY, this.direction, this, 'piercing') : new Bullet(bulletX, bulletY, this.direction, this, 'piercing');
                bullets.push(b);
                createParticles(bulletX + BULLET_SIZE / 2, bulletY + BULLET_SIZE / 2, 3, 'energy');
            } else {
                super.executeShoot();
            }
        }
        respawn() {
            this.x = playerSpawnPos.x;
            this.y = playerSpawnPos.y;
            this.direction = 'up';
            this.invincible = true;
            this.invincibilityTimer = INVINCIBILITY_TIME;

            // 確保重生位置安全
            if (!this.validateAndFixPosition()) {
                console.warn('Player respawn position was invalid, attempting to find safe position');
                // 如果預設重生位置不安全，嘗試在附近找到安全位置
                const safePositions = [
                    { x: playerSpawnPos.x, y: playerSpawnPos.y + TILE_SIZE },
                    { x: playerSpawnPos.x, y: playerSpawnPos.y - TILE_SIZE },
                    { x: playerSpawnPos.x + TILE_SIZE, y: playerSpawnPos.y },
                    { x: playerSpawnPos.x - TILE_SIZE, y: playerSpawnPos.y },
                    { x: TILE_SIZE * 2, y: GAME_HEIGHT - TILE_SIZE * 3 },
                    { x: TILE_SIZE * 4, y: GAME_HEIGHT - TILE_SIZE * 3 }
                ];

                for (const pos of safePositions) {
                    this.x = pos.x;
                    this.y = pos.y;
                    if (this.validateAndFixPosition()) {
                        console.log(`Player respawned at safe position (${pos.x}, ${pos.y})`);
                        break;
                    }
                }
            }
        }

        // 道具效果激活
        activatePowerUp(type) {
            switch (type) {
                case 'RAPID_FIRE':
                    this.rapidFire = true;
                    this.rapidFireTimer = POWERUP_TYPES.RAPID_FIRE.duration;
                    break;
                case 'ARMOR':
                    this.armor = true;
                    this.armorTimer = POWERUP_TYPES.ARMOR.duration;
                    break;
                case 'EXTRA_LIFE':
                    playerLives++;
                    break;
                case 'INVINCIBLE':
                    this.starInvincible = true;
                    this.starInvincibleTimer = POWERUP_TYPES.INVINCIBLE.duration;
                    break;
            }
        }

        draw(ctx) {
            // 無敵時間閃爍效果
            if (this.invincible && Math.floor(this.invincibilityTimer / BLINK_INTERVAL) % 2 === 0) {
                return; // 不繪製，產生閃爍效果
            }

            // 無敵星星效果
            if (this.starInvincible && Math.floor(this.starInvincibleTimer / 4) % 2 === 0) {
                return; // 更快的閃爍
            }

            super.draw(ctx);

            // 護甲效果顯示
            if (this.armor) {
                ctx.strokeStyle = '#4444ff';
                ctx.lineWidth = 3;
                ctx.strokeRect(this.x - 2, this.y - 2, this.width + 4, this.height + 4);
            }

            // 快速射擊效果顯示
            if (this.rapidFire) {
                ctx.fillStyle = '#ff4444';
                ctx.beginPath();
                ctx.arc(this.x + this.width - 8, this.y + 8, 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    class Enemy extends Tank {
        constructor(x, y, type) {
            super(x, y, type.colors, 'down');
            this.health = type.health;
            this.maxHealth = type.health; // 記錄原始血量用於計分
            this.speed = TANK_SPEED * type.speed;

            // 增強AI屬性（更高的攻擊性）
            this.personality = Math.random() < AI_CONFIG.COMBAT_AGGRESSION ? 'AGGRESSIVE' : (Math.random() < 0.8 ? 'STRATEGIC' : 'DEFENSIVE');
            this.aiState = 'SEEKING';
            this.behaviorPattern = this.chooseBehaviorPattern();
            this.groupId = Math.floor(Math.random() * 3); // 分組ID

            // 攻擊性坦克的特殊能力
            if (this.personality === 'AGGRESSIVE') {
                this.speed *= AI_CONFIG.AGGRESSIVE_BONUS_SPEED; // 攻擊性坦克速度加成
                this.aggressiveBehavior = true;
            }

            // 精英敵人的特殊能力
            if (this.maxHealth >= 4) { // 精英敵人標識
                this.isElite = true;
                this.speed *= 1.1; // 精英敵人额外速度加成
                this.eliteShootCooldown = 12; // 精英敵人更快的射擊冷卻（從25降勺12，極快連續射擊）
                this.smartTargeting = true; // 智能目標選擇
            }

            // AI計時器
            this.decisionTimer = 0;
            this.stuckTimer = 0;
            this.maneuverTimer = 0;
            this.coordinationTimer = 0;
            this.ambushTimer = 0;
            this.escapeTimer = 0; // 新增逃脫計時器

            // 路徑尋找
            this.pathTarget = null;
            this.lastPlayerPosition = null;
            this.patrolPoints = this.generatePatrolPoints();
            this.currentPatrolIndex = 0;
            this.escapeTarget = null; // 新增逃脫目標

            // 戰術狀態
            this.isRetreating = false;
            this.isAmbushing = false;
            this.isFlanking = false;
            this.teamRole = this.assignTeamRole();
        }

        update(timeScale = 1) {
            super.update(timeScale);

            // 動態難度調整
            if (AI_CONFIG.DYNAMIC_DIFFICULTY) {
                this.adjustDifficultyBasedOnLevel();
            }

            // 血量檢查與撤退機制
            this.checkRetreatCondition();

            // 群體協調
            this.updateGroupCoordination();

            // 驗證位置，防止嵌入
            if (!this.validateAndFixPosition()) {
                // 如果無法修正位置，強制重置到安全位置
                this.forceRepositionToSafeLocation();
            }

            // 主要AI更新
            switch (this.aiState) {
                case 'SEEKING': this.updateSeeking(); break;
                case 'MANEUVERING': this.updateManeuvering(); break;
                case 'RETREATING': this.updateRetreating(); break;
                case 'AMBUSHING': this.updateAmbushing(); break;
                case 'FLANKING': this.updateFlanking(); break;
                case 'COORDINATED_ATTACK': this.updateCoordinatedAttack(); break;
                case 'ESCAPING': this.updateEscaping(); break; // 新增逃脫狀態
            }

            // 射擊檢查（增強戰鬥行為）
            if (this.canSeeTarget() && !this.isRetreating) {
                // 攻擊性坦克更頻繁射擊
                if (this.personality === 'AGGRESSIVE' || Math.random() < 0.8) {
                    this.shoot();
                }
            }

            // 加強的戰鬥AI：主動尋找玩家
            if (this.personality === 'AGGRESSIVE' && this.aiState === 'SEEKING') {
                this.pursuePlayerAggressively();
            }
        }

        // 強制重置到安全位置
        forceRepositionToSafeLocation() {
            const safePositions = [
                { x: TILE_SIZE * 2, y: TILE_SIZE * 2 },
                { x: GAME_WIDTH - TILE_SIZE * 3, y: TILE_SIZE * 2 },
                { x: TILE_SIZE * 2, y: TILE_SIZE * 4 },
                { x: GAME_WIDTH - TILE_SIZE * 3, y: TILE_SIZE * 4 },
                { x: GAME_WIDTH / 2, y: TILE_SIZE * 2 }
            ];

            for (const pos of safePositions) {
                this.x = pos.x;
                this.y = pos.y;
                this.targetX = pos.x;
                this.targetY = pos.y;

                if (!this.isEmbedded()) {
                    console.log(`Enemy force repositioned to safe location (${pos.x}, ${pos.y})`);
                    // 重置後重新初始化AI狀態
                    this.aiState = 'SEEKING';
                    this.stuckTimer = 0;
                    this.escapeTimer = 0;
                    return;
                }
            }

            console.error('Failed to find safe position for enemy tank');
        }

        updateSeeking() {
            this.decisionTimer--;
            if (this.decisionTimer <= 0) {
                this.makeDecision();
            }

            const moveSuccess = this.attemptMove();
            if (!moveSuccess) {
                this.stuckTimer++;

                // 在複雜地形中更早觸發逃脫機制
                if (this.stuckTimer > 15 && this.isTrappedInEnclosure()) {
                    this.initiateEscapeSequence();
                } else if (this.stuckTimer > 30) {
                    this.switchToManeuvering();
                }
            } else {
                this.stuckTimer = 0;
            }
        }

        updateManeuvering() {
            this.maneuverTimer--;
            this.attemptMove();
            if (this.maneuverTimer <= 0) {
                this.aiState = 'SEEKING';
                this.decisionTimer = 0;
            }
        }

        switchToManeuvering() {
            this.aiState = 'MANEUVERING';
            this.stuckTimer = 0;
            this.maneuverTimer = 60;
            const currentDirection = this.direction;
            if (currentDirection === 'up' || currentDirection === 'down') {
                this.direction = Math.random() < 0.5 ? 'left' : 'right';
            } else {
                this.direction = Math.random() < 0.5 ? 'up' : 'down';
            }
        }

        // === 新增的AI方法 ===
        chooseBehaviorPattern() {
            const patterns = ['PATROL', 'HUNTER', 'GUARDIAN', 'FLANKER'];
            return patterns[Math.floor(Math.random() * patterns.length)];
        }

        assignTeamRole() {
            const roles = ['LEADER', 'SUPPORT', 'SCOUT'];
            return roles[this.groupId % roles.length];
        }

        generatePatrolPoints() {
            const points = [];
            for (let i = 0; i < 4; i++) {
                points.push({
                    x: Math.random() * (GAME_WIDTH - TANK_SIZE) + TANK_SIZE / 2,
                    y: Math.random() * (GAME_HEIGHT - TANK_SIZE) + TANK_SIZE / 2
                });
            }
            return points;
        }

        adjustDifficultyBasedOnLevel() {
            const levelMultiplier = 1 + (currentLevel * 0.1);
            const baseSpeed = TANK_SPEED * ENEMY_TYPES[this.maxHealth === 1 ? 'NORMAL' : 'TOUGH'].speed;
            this.speed = Math.min(baseSpeed * levelMultiplier, TANK_SPEED * 1.5);
        }

        checkRetreatCondition() {
            const healthRatio = this.health / this.maxHealth;
            if (healthRatio < AI_CONFIG.RETREAT_HEALTH_THRESHOLD && !this.isRetreating) {
                this.isRetreating = true;
                this.aiState = 'RETREATING';
                this.decisionTimer = 300; // 5秒撤退時間
            }
        }

        // 新增：攻擊性追擊行為
        pursuePlayerAggressively() {
            if (!player) return;

            const dx = player.x - this.x;
            const dy = player.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            // 攻擊性坦克更加直接的追擊
            if (distance > TILE_SIZE * 2) {
                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? 'right' : 'left';
                } else {
                    this.direction = dy > 0 ? 'down' : 'up';
                }
                this.attemptMove();
            }

            // 在適當距離內持續射擊
            if (distance <= TILE_SIZE * 6 && this.canSeeTarget()) {
                this.shoot();
            }
        }

        // 增強的群體協調
        updateGroupCoordination() {
            this.coordinationTimer--;
            if (this.coordinationTimer <= 0) {
                this.coordinationTimer = 40; // 更頻繁的協調檢查
                const nearbyAllies = this.getNearbyAllies();

                if (nearbyAllies.length >= AI_CONFIG.GROUP_ATTACK_THRESHOLD - 1) {
                    if (Math.random() < 0.5) { // 提高協調攻擊機率
                        this.aiState = 'COORDINATED_ATTACK';
                        this.decisionTimer = 180;

                        // 通知附近盟友一起攻擊
                        nearbyAllies.forEach(ally => {
                            if (ally.aiState === 'SEEKING') {
                                ally.aiState = 'COORDINATED_ATTACK';
                                ally.decisionTimer = 180;
                            }
                        });
                    }
                }
            }
        }

        getNearbyAllies() {
            return enemies.filter(enemy => {
                if (enemy === this) return false;
                const distance = Math.sqrt(
                    Math.pow(enemy.x - this.x, 2) + Math.pow(enemy.y - this.y, 2)
                );
                return distance < AI_CONFIG.COORDINATION_RANGE;
            });
        }

        attemptMove() {
            switch (this.direction) {
                case 'up': return this.move(0, -this.speed);
                case 'down': return this.move(0, this.speed);
                case 'left': return this.move(-this.speed, 0);
                case 'right': return this.move(this.speed, 0);
            }
            return false;
        }

        makeDecision() {
            this.decisionTimer = Math.random() * 60 + 30;

            // 智能目標選擇
            if (this.personality === 'STRATEGIC' && base && !base.destroyed) {
                this.target = base;
            } else {
                this.target = player;
            }

            // 檢查是否被困在封閉區域
            if (this.isTrappedInEnclosure()) {
                this.initiateEscapeSequence();
                return;
            }

            // 檢查是否應該執行特殊戰術
            if (this.shouldAttemptFlanking()) {
                this.initiateFlanking();
                return;
            }

            if (this.shouldAttemptAmbush()) {
                this.initiateAmbush();
                return;
            }

            // 標準追蹤行為
            if (this.target) {
                const targetCenterX = this.target.x + this.target.width / 2;
                const targetCenterY = this.target.y + this.target.height / 2;
                const selfCenterX = this.x + this.width / 2;
                const selfCenterY = this.y + this.height / 2;
                const dx = targetCenterX - selfCenterX;
                const dy = targetCenterY - selfCenterY;

                // 使用增強的智能路徑選擇
                if (AI_CONFIG.SMART_PATHFINDING && this.isPathBlocked(dx, dy)) {
                    this.findAlternatePath(dx, dy);
                } else {
                    // 直接追蹤
                    if (Math.abs(dx) > Math.abs(dy)) {
                        this.direction = dx > 0 ? 'right' : 'left';
                    } else {
                        this.direction = dy > 0 ? 'down' : 'up';
                    }
                }
            }
        }

        // === 新增的AI狀態更新方法 ===
        updateRetreating() {
            this.decisionTimer--;
            if (this.decisionTimer <= 0) {
                this.isRetreating = false;
                this.aiState = 'SEEKING';
                return;
            }

            // 遠離玩家
            if (player) {
                const dx = this.x - player.x;
                const dy = this.y - player.y;

                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? 'right' : 'left';
                } else {
                    this.direction = dy > 0 ? 'down' : 'up';
                }
            }

            this.attemptMove();
        }

        updateAmbushing() {
            this.ambushTimer++;

            // 等待玩家靠近
            if (player) {
                const distance = Math.sqrt(
                    Math.pow(player.x - this.x, 2) + Math.pow(player.y - this.y, 2)
                );

                if (distance < TILE_SIZE * 4 || this.ambushTimer > 300) {
                    this.isAmbushing = false;
                    this.aiState = 'SEEKING';
                    this.makeDecision();
                }
            }
        }

        updateFlanking() {
            this.decisionTimer--;
            if (this.decisionTimer <= 0) {
                this.isFlanking = false;
                this.aiState = 'SEEKING';
                return;
            }

            // 嘗圖繞到玩家側翸
            if (player) {
                const playerDirection = player.direction;
                let targetX, targetY;

                switch (playerDirection) {
                    case 'up':
                    case 'down':
                        targetX = player.x + (Math.random() < 0.5 ? -TILE_SIZE * 3 : TILE_SIZE * 3);
                        targetY = player.y;
                        break;
                    case 'left':
                    case 'right':
                        targetX = player.x;
                        targetY = player.y + (Math.random() < 0.5 ? -TILE_SIZE * 3 : TILE_SIZE * 3);
                        break;
                }

                const dx = targetX - this.x;
                const dy = targetY - this.y;

                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? 'right' : 'left';
                } else {
                    this.direction = dy > 0 ? 'down' : 'up';
                }
            }

            this.attemptMove();
        }

        updateCoordinatedAttack() {
            this.decisionTimer--;
            if (this.decisionTimer <= 0) {
                this.aiState = 'SEEKING';
                return;
            }

            // 協調攻擊：根據組別角色行動
            const nearbyAllies = this.getNearbyAllies();
            if (nearbyAllies.length > 0) {
                switch (this.teamRole) {
                    case 'LEADER':
                        this.target = player;
                        this.makeDirectAttack();
                        break;
                    case 'SUPPORT':
                        this.provideCoverFire();
                        break;
                    case 'SCOUT':
                        this.initiateFlanking();
                        break;
                }
            } else {
                this.aiState = 'SEEKING';
            }
        }

        // 新增逃脫狀態更新
        updateEscaping() {
            this.escapeTimer--;

            if (this.escapeTimer <= 0) {
                this.aiState = 'SEEKING';
                this.escapeTarget = null;
                console.log(`Enemy at (${Math.round(this.x)}, ${Math.round(this.y)}) finished escaping`);
                return;
            }

            // 如果有逃脫目標，向目標移動
            if (this.escapeTarget) {
                const dx = this.escapeTarget.x - this.x;
                const dy = this.escapeTarget.y - this.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                // 如果已經接近目標，結束逃脫
                if (distance < TILE_SIZE) {
                    this.aiState = 'SEEKING';
                    this.escapeTarget = null;
                    console.log(`Enemy reached escape target`);
                    return;
                }

                // 向逃脫目標移動
                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? 'right' : 'left';
                } else {
                    this.direction = dy > 0 ? 'down' : 'up';
                }
            } else {
                // 沒有逃脫目標，使用開放方向搜索
                const openDirection = this.findMostOpenDirection();
                if (openDirection) {
                    this.direction = openDirection;
                }
            }

            this.attemptMove();
        }

        canSeeTarget() {
            if (!this.target) return false;
            const targetCenterX = this.target.x + this.target.width / 2;
            const targetCenterY = this.target.y + this.target.height / 2;
            const selfCenterX = this.x + this.width / 2;
            const selfCenterY = this.y + this.height / 2;
            let isAligned = false;
            switch (this.direction) {
                case 'up': isAligned = targetCenterY < selfCenterY && Math.abs(targetCenterX - selfCenterX) < this.width; break;
                case 'down': isAligned = targetCenterY > selfCenterY && Math.abs(targetCenterX - selfCenterX) < this.width; break;
                case 'left': isAligned = targetCenterX < selfCenterX && Math.abs(targetCenterY - selfCenterY) < this.height; break;
                case 'right': isAligned = targetCenterX > selfCenterX && Math.abs(targetCenterY - selfCenterY) < this.height; break;
            }
            if (!isAligned) return false;
            return isPathClear({ x: selfCenterX, y: selfCenterY }, { x: targetCenterX, y: targetCenterY });
        }

        // === 新增的戰術方法 ===
        shouldAttemptFlanking() {
            if (this.isFlanking || !player) return false;
            return Math.random() < AI_CONFIG.FLANKING_PROBABILITY && this.personality === 'AGGRESSIVE';
        }

        shouldAttemptAmbush() {
            if (this.isAmbushing || !player) return false;
            return Math.random() < AI_CONFIG.AMBUSH_PROBABILITY && this.personality === 'STRATEGIC';
        }

        initiateFlanking() {
            this.isFlanking = true;
            this.aiState = 'FLANKING';
            this.decisionTimer = 240; // 4秒包夸時間
        }

        initiateAmbush() {
            this.isAmbushing = true;
            this.aiState = 'AMBUSHING';
            this.ambushTimer = 0;
        }

        isPathBlocked(dx, dy) {
            const steps = 3;
            for (let i = 1; i <= steps; i++) {
                const checkX = this.x + (dx / steps) * i;
                const checkY = this.y + (dy / steps) * i;

                for (const wall of walls) {
                    if (checkX >= wall.x && checkX <= wall.x + wall.width &&
                        checkY >= wall.y && checkY <= wall.y + wall.height) {
                        return true;
                    }
                }
            }
            return false;
        }

        findAlternatePath(dx, dy) {
            // 檢查是否被困在封閉區域
            if (this.isTrappedInEnclosure()) {
                this.initiateEscapeSequence();
                return;
            }

            // 使用A*算法尋找最佳路徑
            const bestDirection = this.findBestDirectionAStar();
            if (bestDirection) {
                this.direction = bestDirection;
                return;
            }

            // 如果A*失敗，使用壁面跟隨算法
            const wallFollowDirection = this.followWallToEscape();
            if (wallFollowDirection) {
                this.direction = wallFollowDirection;
                return;
            }

            // 最後備選：尋找最開闊的方向
            const openDirection = this.findMostOpenDirection();
            if (openDirection) {
                this.direction = openDirection;
            } else {
                // 完全沒有選擇時隨機移動
                const directions = ['up', 'down', 'left', 'right'];
                const availableDirections = directions.filter(dir => dir !== this.direction);
                this.direction = availableDirections[Math.floor(Math.random() * availableDirections.length)];
            }
        }

        // 檢查是否被困在封閉區域
        isTrappedInEnclosure() {
            const checkRadius = TILE_SIZE * 3;
            const centerX = this.x + this.width / 2;
            const centerY = this.y + this.height / 2;

            // 檢查周圍是否被牆壁包圍
            let blockedDirections = 0;
            const directions = [
                { dx: 0, dy: -checkRadius }, // up
                { dx: 0, dy: checkRadius },  // down
                { dx: -checkRadius, dy: 0 }, // left
                { dx: checkRadius, dy: 0 }   // right
            ];

            for (const dir of directions) {
                if (this.isPositionBlocked(centerX + dir.dx, centerY + dir.dy)) {
                    blockedDirections++;
                }
            }

            return blockedDirections >= 3; // 如果3個或以上方向被阻擋，認為被困
        }

        // 啟動逃脫序列
        initiateEscapeSequence() {
            this.aiState = 'ESCAPING';
            this.escapeTimer = 240; // 4秒逃脫時間

            // 尋找最近的開放空間
            const openSpace = this.findNearestOpenSpace();
            if (openSpace) {
                this.escapeTarget = openSpace;
                console.log(`Enemy at (${Math.round(this.x)}, ${Math.round(this.y)}) initiating escape to (${openSpace.x}, ${openSpace.y})`);
            }
        }

        // 使用A*算法尋找最佳方向
        findBestDirectionAStar() {
            if (!this.target) return null;

            const start = {
                x: Math.floor(this.x / TILE_SIZE),
                y: Math.floor(this.y / TILE_SIZE)
            };

            const goal = {
                x: Math.floor(this.target.x / TILE_SIZE),
                y: Math.floor(this.target.y / TILE_SIZE)
            };

            const path = this.aStar(start, goal);
            if (path && path.length > 1) {
                const nextStep = path[1];
                const dx = nextStep.x - start.x;
                const dy = nextStep.y - start.y;

                if (dx > 0) return 'right';
                if (dx < 0) return 'left';
                if (dy > 0) return 'down';
                if (dy < 0) return 'up';
            }

            return null;
        }

        // A*算法實現
        aStar(start, goal) {
            const openSet = [start];
            const closedSet = new Set();
            const gScore = {};
            const fScore = {};
            const cameFrom = {};

            const key = (node) => `${node.x},${node.y}`;

            gScore[key(start)] = 0;
            fScore[key(start)] = this.heuristic(start, goal);

            while (openSet.length > 0) {
                // 尋找fScore最低的節點，增加安全性檢查
                openSet.sort((a, b) => (fScore[key(a)] || Infinity) - (fScore[key(b)] || Infinity));
                const current = openSet.shift();

                if (current.x === goal.x && current.y === goal.y) {
                    // 重建路徑
                    const path = [current];
                    let temp = current;
                    let safetyCount = 0;
                    while (cameFrom[key(temp)] && safetyCount < 200) {
                        temp = cameFrom[key(temp)];
                        path.unshift(temp);
                        safetyCount++;
                    }
                    return path;
                }

                closedSet.add(key(current));

                // 檢查鄰居
                const neighbors = [
                    { x: current.x + 1, y: current.y },
                    { x: current.x - 1, y: current.y },
                    { x: current.x, y: current.y + 1 },
                    { x: current.x, y: current.y - 1 }
                ];

                for (const neighbor of neighbors) {
                    if (this.isGridPositionBlocked(neighbor.x, neighbor.y) ||
                        closedSet.has(key(neighbor))) {
                        continue;
                    }

                    const tentativeGScore = gScore[key(current)] + 1;

                    if (!openSet.some(node => node.x === neighbor.x && node.y === neighbor.y)) {
                        openSet.push(neighbor);
                    } else if (tentativeGScore >= gScore[key(neighbor)]) {
                        continue;
                    }

                    cameFrom[key(neighbor)] = current;
                    gScore[key(neighbor)] = tentativeGScore;
                    fScore[key(neighbor)] = gScore[key(neighbor)] + this.heuristic(neighbor, goal);
                }

                // 限制搜索深度以避免極端情況下的卡頓
                if (closedSet.size > 150) break;
            }

            return null; // 沒有找到路徑
        }

        // 啟發式函數（曼哈頓距離）
        heuristic(a, b) {
            return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        }

        // 檢查網格位置是否被阻擋
        isGridPositionBlocked(gridX, gridY) {
            // 檢查邊界
            if (gridX < 0 || gridY < 0 || gridX >= MAP_WIDTH_TILES || gridY >= MAP_HEIGHT_TILES) {
                return true;
            }

            // 使用快取的網格直接查詢，大幅提升 A* 性能 (從 O(walls) 降到 O(1))
            if (collisionGrid[gridY] && collisionGrid[gridY][gridX]) {
                return true;
            }

            // 基地碰撞 (雖然基地不常移動，但通常固定在網格上)
            if (base && !base.destroyed) {
                const bGridX = Math.floor(base.x / TILE_SIZE);
                const bGridY = Math.floor(base.y / TILE_SIZE);
                // 基地可能佔據多個或特定的格點，這裡做簡單近似
                if (gridX === bGridX && gridY === bGridY) return true;
            }

            return false;
        }

        // 同步碰撞網格，用於優化尋路
        // 注意：格子內直接存「物件參照」而非單純的 true/false。
        // isGridPositionBlocked() 只做真值判斷，物件參照一樣是 truthy，行為不變；
        // 同時 getWallCandidates()／isPathClear() 可以直接拿到牆壁/基地物件做精確碰撞判定，
        // 讓 A* 尋路、一般移動碰撞、視線判定三處共用同一份網格資料，不必各自維護一套邏輯。
        static syncCollisionGrid() {
            collisionGrid = Array(MAP_HEIGHT_TILES).fill().map(() => Array(MAP_WIDTH_TILES).fill(null));

            // 標記牆壁
            walls.forEach(w => {
                const r = Math.round(w.y / TILE_SIZE);
                const c = Math.round(w.x / TILE_SIZE);
                if (r >= 0 && r < MAP_HEIGHT_TILES && c >= 0 && c < MAP_WIDTH_TILES) {
                    collisionGrid[r][c] = w;
                }
            });

            // 標記基地
            if (base && !base.destroyed) {
                const startRow = Math.floor(base.y / TILE_SIZE);
                const endRow = Math.floor((base.y + base.height - 1) / TILE_SIZE);
                const startCol = Math.floor(base.x / TILE_SIZE);
                const endCol = Math.floor((base.x + base.width - 1) / TILE_SIZE);
                for (let r = startRow; r <= endRow; r++) {
                    for (let c = startCol; c <= endCol; c++) {
                        if (r >= 0 && r < MAP_HEIGHT_TILES && c >= 0 && c < MAP_WIDTH_TILES) {
                            collisionGrid[r][c] = base;
                        }
                    }
                }
            }
        }

        // 壁面跟隨算法
        followWallToEscape() {
            const directions = ['up', 'right', 'down', 'left'];
            const currentIndex = directions.indexOf(this.direction);

            // 右手法則：優先向右轉
            for (let i = 1; i <= 4; i++) {
                const newIndex = (currentIndex + i) % 4;
                const direction = directions[newIndex];

                if (this.canMoveInDirection(direction)) {
                    return direction;
                }
            }

            return null;
        }

        // 尋找最開闊的方向
        findMostOpenDirection() {
            const directions = ['up', 'down', 'left', 'right'];
            let bestDirection = null;
            let maxOpenness = -1;

            for (const direction of directions) {
                if (this.canMoveInDirection(direction)) {
                    const openness = this.calculateOpenness(direction);
                    if (openness > maxOpenness) {
                        maxOpenness = openness;
                        bestDirection = direction;
                    }
                }
            }

            return bestDirection;
        }

        // 計算某方向的開闊度
        calculateOpenness(direction) {
            const stepSize = TILE_SIZE;
            let openness = 0;
            let x = this.x;
            let y = this.y;

            for (let i = 0; i < 5; i++) {
                switch (direction) {
                    case 'up': y -= stepSize; break;
                    case 'down': y += stepSize; break;
                    case 'left': x -= stepSize; break;
                    case 'right': x += stepSize; break;
                }

                if (!this.isPositionBlocked(x, y)) {
                    openness++;
                } else {
                    break;
                }
            }

            return openness;
        }

        // 檢查是否能朝某方向移動
        canMoveInDirection(direction) {
            let nextX = this.x;
            let nextY = this.y;

            switch (direction) {
                case 'up': nextY -= this.speed; break;
                case 'down': nextY += this.speed; break;
                case 'left': nextX -= this.speed; break;
                case 'right': nextX += this.speed; break;
            }

            return !this.isPositionBlocked(nextX, nextY);
        }

        // 檢查位置是否被阻擋
        isPositionBlocked(x, y) {
            const hitbox = this.getHitbox(x, y);
            if (hitbox.x < 0 || hitbox.y < 0 || hitbox.x + hitbox.width > GAME_WIDTH || hitbox.y + hitbox.height > GAME_HEIGHT) {
                return true;
            }

            const testHitbox = hitbox;

            // 檢查牆壁碰撞
            for (const wall of walls) {
                if (checkCollision(testHitbox, wall)) {
                    return true;
                }
            }

            // 檢查基地碰撞
            if (base && !base.destroyed && checkCollision(testHitbox, base)) {
                return true;
            }

            // 檢查其他坦克碰撞
            const otherTanks = [player, ...enemies].filter(t => t !== this && t);
            for (const tank of otherTanks) {
                if (checkCollision(testHitbox, tank.getHitbox())) {
                    return true;
                }
            }

            return false;
        }

        // 尋找最近的開放空間
        findNearestOpenSpace() {
            const searchRadius = TILE_SIZE * 8;
            const centerX = this.x + this.width / 2;
            const centerY = this.y + this.height / 2;

            let bestSpace = null;
            let minDistance = Infinity;

            // 網格搜索開放空間
            for (let x = TILE_SIZE; x < GAME_WIDTH - TILE_SIZE; x += TILE_SIZE) {
                for (let y = TILE_SIZE; y < GAME_HEIGHT - TILE_SIZE; y += TILE_SIZE) {
                    if (!this.isPositionBlocked(x, y)) {
                        const distance = Math.sqrt(
                            Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2)
                        );

                        if (distance < minDistance && distance > TILE_SIZE * 2) {
                            // 確保這是一個真正開闊的區域
                            if (this.isAreaOpen(x, y, TILE_SIZE * 2)) {
                                minDistance = distance;
                                bestSpace = { x: x, y: y };
                            }
                        }
                    }
                }
            }

            return bestSpace;
        }

        // 檢查區域是否開闊
        isAreaOpen(centerX, centerY, radius) {
            const checkPoints = [
                { x: centerX - radius, y: centerY },
                { x: centerX + radius, y: centerY },
                { x: centerX, y: centerY - radius },
                { x: centerX, y: centerY + radius }
            ];

            for (const point of checkPoints) {
                if (this.isPositionBlocked(point.x, point.y)) {
                    return false;
                }
            }

            return true;
        }

        makeDirectAttack() {
            if (this.target) {
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;

                if (Math.abs(dx) > Math.abs(dy)) {
                    this.direction = dx > 0 ? 'right' : 'left';
                } else {
                    this.direction = dy > 0 ? 'down' : 'up';
                }
            }
            this.attemptMove();
        }

        provideCoverFire() {
            // 保持距離並提供火力支援
            if (player) {
                const distance = Math.sqrt(
                    Math.pow(player.x - this.x, 2) + Math.pow(player.y - this.y, 2)
                );

                if (distance < TILE_SIZE * 4) {
                    // 太近，後退
                    const dx = this.x - player.x;
                    const dy = this.y - player.y;

                    if (Math.abs(dx) > Math.abs(dy)) {
                        this.direction = dx > 0 ? 'right' : 'left';
                    } else {
                        this.direction = dy > 0 ? 'down' : 'up';
                    }
                } else if (distance > TILE_SIZE * 7) {
                    // 太遠，靠近
                    this.makeDirectAttack();
                }
                // 在適當距離內保持位置並射擊
            }
        }
        takeDamage() { this.health--; }

        draw(ctx) {
            super.draw(ctx);

            // AI狀態視覺指示器
            if (currentLevel > 0) { // 只在第二關以後顯示
                this.drawAIIndicators(ctx);
            }

            // 血量指示器
            if (this.health < this.maxHealth) {
                this.drawHealthBar(ctx);
            }
        }

        drawAIIndicators(ctx) {
            const indicatorSize = 8;
            let indicatorY = this.y - 15;

            // 狀態指示器
            let stateColor;
            switch (this.aiState) {
                case 'RETREATING': stateColor = '#ffff00'; break; // 黃色
                case 'AMBUSHING': stateColor = '#800080'; break;   // 紫色
                case 'FLANKING': stateColor = '#ffa500'; break;    // 橙色
                case 'COORDINATED_ATTACK': stateColor = '#ff0000'; break; // 紅色
                case 'ESCAPING': stateColor = '#00ffff'; break;    // 青色 - 新增逃脫狀態
                default: stateColor = '#ffffff'; break; // 白色
            }

            ctx.fillStyle = stateColor;
            ctx.beginPath();
            ctx.arc(this.x + this.width - indicatorSize, indicatorY, indicatorSize / 2, 0, Math.PI * 2);
            ctx.fill();

            // 性格指示器
            let personalityColor;
            switch (this.personality) {
                case 'AGGRESSIVE': personalityColor = '#ff4444'; break;
                case 'STRATEGIC': personalityColor = '#4444ff'; break;
                case 'DEFENSIVE': personalityColor = '#44ff44'; break;
            }

            ctx.fillStyle = personalityColor;
            ctx.fillRect(this.x, indicatorY - indicatorSize / 2, indicatorSize / 2, indicatorSize);
        }

        drawHealthBar(ctx) {
            const barWidth = this.width;
            const barHeight = 4;
            const barY = this.y - 8;

            // 背景
            ctx.fillStyle = '#333333';
            ctx.fillRect(this.x, barY, barWidth, barHeight);

            // 血量
            const healthRatio = this.health / this.maxHealth;
            ctx.fillStyle = healthRatio > 0.5 ? '#44ff44' : (healthRatio > 0.25 ? '#ffff44' : '#ff4444');
            ctx.fillRect(this.x, barY, barWidth * healthRatio, barHeight);
        }
    }

    class Bullet {
        constructor(x, y, direction, owner, type = 'normal') {
            this.reset(x, y, direction, owner, type);
        }
        reset(x, y, direction, owner, type = 'normal') {
            this.x = x; this.y = y; this.width = BULLET_SIZE; this.height = BULLET_SIZE;
            this.direction = direction; this.speed = BULLET_SPEED; this.owner = owner;
            this.type = type;
            this.markedForDeletion = false;
            this.hitList = []; // Initialize hitList for piercing bullets
        }

        update(timeScale = 1) {
            switch (this.direction) {
                case 'up': this.y -= this.speed * timeScale; break;
                case 'down': this.y += this.speed * timeScale; break;
                case 'left': this.x -= this.speed * timeScale; break;
                case 'right': this.x += this.speed * timeScale; break;
            }
        }
        draw(ctx) {
            const cx = this.x + this.width / 2, cy = this.y + this.height / 2;
            ctx.save();
            ctx.shadowColor = COLORS.BULLET;
            ctx.shadowBlur = 10;
            ctx.fillStyle = COLORS.BULLET;
            ctx.beginPath();
            ctx.arc(cx, cy, this.width / 2, 0, Math.PI * 2);
            ctx.fill();
            // 白熱核心
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, this.width / 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    class Wall {
        constructor(x, y, type) { this.x = x; this.y = y; this.width = TILE_SIZE; this.height = TILE_SIZE; this.type = type; }
        draw(ctx) {
            if (this.type === 'brick') {
                const brickW = this.width / 4, brickH = this.height / 2;
                for (let row = 0; row < 2; row++) {
                    for (let col = 0; col < 4; col++) {
                        const brickX = this.x + col * brickW, brickY = this.y + row * brickH;
                        ctx.fillStyle = COLORS.BRICK.shadow; ctx.fillRect(brickX, brickY, brickW, brickH);
                        ctx.fillStyle = COLORS.BRICK.main; ctx.fillRect(brickX + 1, brickY + 1, brickW - 2, brickH - 2);
                        ctx.fillStyle = COLORS.BRICK.highlight; ctx.fillRect(brickX + 1, brickY + 1, brickW - 4, 1);
                    }
                }
                // 霓虹電路邊框：靠亮色細線營造發光感，不用 shadowBlur（牆壁數量多，逐塊發光太耗效能）
                ctx.strokeStyle = COLORS.BRICK.highlight;
                ctx.lineWidth = 1;
                ctx.strokeRect(this.x + 0.5, this.y + 0.5, this.width - 1, this.height - 1);
            } else {
                const grad = ctx.createLinearGradient(this.x, this.y, this.x + this.width, this.y + this.height);
                grad.addColorStop(0, COLORS.STEEL.highlight); grad.addColorStop(0.5, COLORS.STEEL.main); grad.addColorStop(1, COLORS.STEEL.shadow);
                ctx.fillStyle = grad; ctx.fillRect(this.x, this.y, this.width, this.height);
                ctx.strokeStyle = COLORS.STEEL.rivet; ctx.lineWidth = 2; ctx.strokeRect(this.x + 1, this.y + 1, this.width - 2, this.height - 2);
                ctx.fillStyle = COLORS.STEEL.highlight; const rivetSize = 4;
                ctx.fillRect(this.x + 2, this.y + 2, rivetSize, rivetSize); ctx.fillRect(this.x + this.width - rivetSize - 2, this.y + 2, rivetSize, rivetSize);
                ctx.fillRect(this.x + 2, this.y + this.height - rivetSize - 2, rivetSize, rivetSize); ctx.fillRect(this.x + this.width - rivetSize - 2, this.y + this.height - rivetSize - 2, rivetSize, rivetSize);
            }
        }
    }

    // 批次繪製所有牆壁的霓虹發光外框：把同類型牆壁的邊框合併成單一 path，
    // 只需設定「一次」shadowBlur 就能讓所有磚牆/鋼板同時發光，
    // 避免每塊牆各自 ctx.save()/shadowBlur 造成的效能負擔（一個關卡可能有上百塊牆）。
    function drawWallGlowOverlay(ctx) {
        if (!walls.length) return;
        ctx.save();
        ctx.lineWidth = 1;
        ctx.shadowBlur = 8;

        ctx.shadowColor = COLORS.BRICK.main;
        ctx.strokeStyle = COLORS.BRICK.highlight;
        ctx.beginPath();
        for (const w of walls) {
            if (w.type !== 'steel') ctx.rect(w.x + 0.5, w.y + 0.5, w.width - 1, w.height - 1);
        }
        ctx.stroke();

        ctx.shadowColor = COLORS.STEEL.main;
        ctx.strokeStyle = COLORS.STEEL.highlight;
        ctx.beginPath();
        for (const w of walls) {
            if (w.type === 'steel') ctx.rect(w.x + 0.5, w.y + 0.5, w.width - 1, w.height - 1);
        }
        ctx.stroke();

        ctx.restore();
    }

    class Base {
        constructor(x, y) { this.x = x; this.y = y; this.width = TILE_SIZE * 2; this.height = TILE_SIZE; this.destroyed = false; }
        draw(ctx) {
            const w = TILE_SIZE, h = this.height, x = this.x + (this.width - TILE_SIZE) / 2, y = this.y;
            ctx.save();
            if (!this.destroyed) {
                ctx.shadowColor = COLORS.BASE.glow;
                ctx.shadowBlur = 16;
                ctx.fillStyle = COLORS.BASE.shadow; ctx.fillRect(x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.6); ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.4);
                ctx.fillStyle = COLORS.BASE.main; ctx.fillRect(x + w * 0.4, y + h * 0.1, w * 0.2, h * 0.8); ctx.fillRect(x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.6); ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.2);
                ctx.shadowBlur = 0;
                ctx.fillStyle = COLORS.BACKGROUND.main; ctx.fillRect(x + w * 0.45, y + h * 0.25, w * 0.1, h * 0.1);
            } else {
                ctx.fillStyle = COLORS.BASE.destroyed; ctx.fillRect(x + w * 0.4, y + h * 0.1, w * 0.2, h * 0.8); ctx.fillRect(x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.6); ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.2);
                ctx.strokeStyle = COLORS.ENEMY_NORMAL.main; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.2); ctx.lineTo(x + w * 0.8, y + h * 0.8); ctx.moveTo(x + w * 0.8, y + h * 0.2); ctx.lineTo(x + w * 0.2, y + h * 0.8); ctx.stroke();
            }
            ctx.restore();
        }
    }

    class Explosion {
        constructor(x, y, size, type = 'normal') {
            this.x = x;
            this.y = y;
            this.size = size;
            this.life = type === 'tank' ? 60 : (type === 'powerup' ? 30 : 40); // 道具爆炸持續較短
            this.maxLife = this.life;
            this.type = type;

            // 爆炸粒子
            this.particles = [];
            const particleCount = type === 'tank' ? 15 : (type === 'powerup' ? 5 : 8);
            for (let i = 0; i < particleCount; i++) {
                this.particles.push({
                    x: 0,
                    y: 0,
                    vx: (Math.random() - 0.5) * 6,
                    vy: (Math.random() - 0.5) * 6,
                    size: Math.random() * 4 + 2,
                    color: type === 'powerup' ? '#ffffff' : COLORS.EXPLOSION[Math.floor(Math.random() * COLORS.EXPLOSION.length)]
                });
            }
        }
        update(timeScale = 1) {
            this.life -= 1 * timeScale;
            // 更新粒子位置
            for (const particle of this.particles) {
                particle.x += particle.vx * timeScale;
                particle.y += particle.vy * timeScale;
                particle.vx *= Math.pow(0.98, timeScale); // 阻力
                particle.vy *= Math.pow(0.98, timeScale);
            }
        }

        draw(ctx) {
            const p = this.life / this.maxLife;

            // 主爆炸效果
            if (p > 0.7) {
                const intensity = (p - 0.7) * 3.33; // 0.7-1.0 映射到 0-1
                ctx.fillStyle = `rgba(255, 255, 255, ${intensity})`;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.size * 0.8 * intensity, 0, Math.PI * 2);
                ctx.fill();
            }

            // 火焰效果
            if (p > 0.3) {
                const fireProgress = (p - 0.3) / 0.7;
                const currentSize = this.size * (0.5 + fireProgress * 0.5);
                const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, currentSize);
                grad.addColorStop(0, `rgba(255, 255, 255, ${fireProgress * 0.8})`);
                grad.addColorStop(0.3, `rgba(255, 212, 79, ${fireProgress * 0.9})`);
                grad.addColorStop(0.7, `rgba(255, 112, 67, ${fireProgress * 0.7})`);
                grad.addColorStop(1, 'rgba(212, 67, 21, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(this.x, this.y, currentSize, 0, Math.PI * 2);
                ctx.fill();
            }

            // 粒子效果
            for (const particle of this.particles) {
                const particleAlpha = p * 0.8;
                if (particleAlpha > 0) {
                    let particleColor = particle.color;
                    if (typeof particleColor === 'string' && particleColor.includes('rgb')) {
                        particleColor = particleColor.replace(')', `, ${particleAlpha})`);
                    } else {
                        particleColor = `rgba(255, 235, 59, ${particleAlpha})`; // 後援顏色
                    }
                    ctx.fillStyle = particleColor;
                    ctx.beginPath();
                    ctx.arc(this.x + particle.x, this.y + particle.y, particle.size * p, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // 烟霧效果（爆炸末期）
            if (p < 0.5 && this.type === 'tank') {
                const smokeAlpha = (0.5 - p) * 0.4;
                ctx.fillStyle = `rgba(80, 80, 80, ${smokeAlpha})`;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.size * 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    class Bush {
        constructor(x, y) {
            this.x = x; this.y = y; this.width = TILE_SIZE; this.height = TILE_SIZE;
            this.leaves = [];
            for (let i = 0; i < 20; i++) {
                const leafX = Math.random() * this.width;
                const leafY = Math.random() * this.height;
                const leafSize = Math.random() * 8 + 4;
                const colorChance = Math.random();
                let color;
                if (colorChance < 0.3) color = COLORS.BUSH.dark;
                else if (colorChance < 0.6) color = COLORS.BUSH.light;
                else color = COLORS.BUSH.main;
                this.leaves.push({ x: leafX, y: leafY, size: leafSize, color: color });
            }
        }
        draw(ctx) {
            ctx.fillStyle = COLORS.BUSH.main;
            ctx.fillRect(this.x, this.y, this.width, this.height);
            for (const leaf of this.leaves) {
                ctx.fillStyle = leaf.color;
                ctx.beginPath();
                ctx.arc(this.x + leaf.x, this.y + leaf.y, leaf.size / 2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    class PowerUp {
        constructor(x, y, type) {
            this.x = x;
            this.y = y;
            this.width = POWERUP_SIZE;
            this.height = POWERUP_SIZE;
            this.type = type;
            this.config = POWERUP_TYPES[type];
            this.lifetime = POWERUP_LIFETIME;
            this.blinkTimer = 0;
        }

        update(timeScale = 1) {
            this.lifetime -= 1 * timeScale;
            this.blinkTimer += 1 * timeScale;
        }

        draw(ctx) {
            // 生命將盡時閃爍警告
            if (this.lifetime < 300 && Math.floor(this.blinkTimer / 15) % 2 === 0) {
                return;
            }

            const cx = this.x + this.width / 2, cy = this.y + this.height / 2;

            ctx.save();
            ctx.shadowColor = this.config.color;
            ctx.shadowBlur = 14;

            // 深空底板
            ctx.fillStyle = 'rgba(10, 1, 24, 0.85)';
            ctx.fillRect(this.x, this.y, this.width, this.height);

            // 霓虹邊框
            ctx.strokeStyle = this.config.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(this.x + 1, this.y + 1, this.width - 2, this.height - 2);

            // 道具符號
            ctx.shadowBlur = 6;
            ctx.fillStyle = this.config.color;
            ctx.font = `bold ${Math.round(this.width * 0.5)}px ${FONT_UI}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.config.symbol, cx, cy + 1);
            ctx.restore();
        }

        isExpired() {
            return this.lifetime <= 0;
        }
    }

    function createExplosion(x, y, size, type = 'normal') {
        explosions.push(new Explosion(x, y, size, type));
        // 增強視覺效果
        createParticles(x, y, size / 4, 'spark');
        createScreenShake(size / 10, 15);
    }
    function checkCollision(rect1, rect2) { if (!rect1 || !rect2) return false; return rect1.x < rect2.x + rect2.width && rect1.x + rect1.width > rect2.x && rect1.y < rect2.y + rect2.height && rect1.y + rect1.height > rect2.y; }

    // 依據矩形範圍，從 collisionGrid 取得可能碰撞的牆壁/基地物件
    // 牆壁與基地都是精確對齊 TILE_SIZE 的正方形，因此可以用網格座標直接查詢，
    // 取代原本「掃描整個 walls 陣列」的 O(walls) 做法，改成 O(涵蓋的格子數，最多約 4 格)。
    // 回傳 null 代表 collisionGrid 尚未就緒，呼叫端應退回原本的線性掃描。
    function getWallCandidates(rect) {
        if (!collisionGrid.length) return null;

        const startCol = Math.max(0, Math.floor(rect.x / TILE_SIZE));
        const endCol = Math.min(MAP_WIDTH_TILES - 1, Math.floor((rect.x + rect.width) / TILE_SIZE));
        const startRow = Math.max(0, Math.floor(rect.y / TILE_SIZE));
        const endRow = Math.min(MAP_HEIGHT_TILES - 1, Math.floor((rect.y + rect.height) / TILE_SIZE));

        const candidates = [];
        for (let r = startRow; r <= endRow; r++) {
            const gridRow = collisionGrid[r];
            if (!gridRow) continue;
            for (let c = startCol; c <= endCol; c++) {
                const obstacle = gridRow[c];
                if (obstacle) candidates.push(obstacle);
            }
        }
        return candidates;
    }

    // --- 計分系統函數 ---
    function addScore(points) {
        playerScore += points;
        if (playerScore > highScore) {
            highScore = playerScore;
            localStorage.setItem('tankGameHighScore', highScore.toString());
        }
    }

    // --- 粒子系統和視覺效果 ---
    class Particle {
        constructor(x, y, type = 'spark') {
            this.reset(x, y, type);
        }
        reset(x, y, type = 'spark') {
            this.x = x;
            this.y = y;
            this.vx = (Math.random() - 0.5) * 8;
            this.vy = (Math.random() - 0.5) * 8;
            this.life = 60;
            this.maxLife = 60;
            this.size = Math.random() * 4 + 1;
            this.type = type;
            this.color = COLORS.PARTICLE[type] || COLORS.PARTICLE.spark;
        }


        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.vx *= 0.98;
            this.vy *= 0.98;
            this.life--;
        }

        draw(ctx) {
            const alpha = this.life / this.maxLife;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size * alpha, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    function createParticles(x, y, count = 8, type = 'spark') {
        if (!VISUAL_EFFECTS.PARTICLE_EFFECTS) return;
        for (let i = 0; i < count; i++) {
            const p = particlePool ? particlePool.get(x, y, type) : new Particle(x, y, type);
            particles.push(p);
        }
    }

    function createScreenShake(intensity = 5, duration = 20) {
        if (!VISUAL_EFFECTS.SCREEN_SHAKE) return;
        screenShake.intensity = intensity;
        screenShake.duration = duration;
    }

    // --- 音效引擎：多層合成（雜訊＋低頻砲聲＋壓縮器＋殘響） ---
    let sfxBus = null;
    let noiseBuffer = null;
    let reverbNode = null;
    let distortionCurve = null;

    function initSfxEngine() {
        // 壓縮器讓爆炸與砲聲更有衝擊力，且多層疊加時不破音
        const compressor = audioContext.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 20;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.002;
        compressor.release.value = 0.18;
        compressor.connect(audioContext.destination);

        sfxBus = audioContext.createGain();
        sfxBus.gain.value = 0.9;
        sfxBus.connect(compressor);

        // 共用白雜訊，作為爆炸碎裂聲與隆隆聲的素材
        const length = Math.floor(audioContext.sampleRate * 1.5);
        noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        // 失真曲線：tanh，給隆隆聲加顆粒感
        distortionCurve = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
            const x = (i * 2) / 256 - 1;
            distortionCurve[i] = Math.tanh(3 * x);
        }

        // 以衰減雜訊當脈衝反應，做出殘響空間感
        const irLength = Math.floor(audioContext.sampleRate * 0.7);
        const impulse = audioContext.createBuffer(2, irLength, audioContext.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const irData = impulse.getChannelData(ch);
            for (let i = 0; i < irLength; i++) {
                irData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLength, 2.5);
            }
        }
        reverbNode = audioContext.createConvolver();
        reverbNode.buffer = impulse;
        const reverbGain = audioContext.createGain();
        reverbGain.gain.value = 0.35;
        reverbNode.connect(reverbGain);
        reverbGain.connect(sfxBus);
    }

    function vary(value, percent) {
        return value * (1 + (Math.random() * 2 - 1) * percent);
    }

    // 低頻砲聲／重擊：振盪器頻率快速下滑
    function playThump({ frequency, endFrequency, duration, volume, delay = 0, attack = 0.004, type = 'sine' }) {
        const start = audioContext.currentTime + delay;
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(endFrequency, 1), start + duration);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume, start + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(sfxBus);
        osc.start(start);
        osc.stop(start + duration + 0.05);
    }

    // 雜訊層：濾波掃頻做出碎裂聲與隆隆聲
    function playNoiseLayer({ duration, filterType = 'lowpass', fromFreq, toFreq, volume, distortion = 0, delay = 0, reverb = 0, attack = 0.004 }) {
        const start = audioContext.currentTime + delay;
        const source = audioContext.createBufferSource();
        source.buffer = noiseBuffer;
        source.loop = true;

        let head = source;
        if (distortion > 0) {
            const shaper = audioContext.createWaveShaper();
            shaper.curve = distortionCurve;
            source.connect(shaper);
            head = shaper;
        }

        const filter = audioContext.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(fromFreq, start);
        filter.frequency.exponentialRampToValueAtTime(Math.max(toFreq, 1), start + duration);

        const gain = audioContext.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume, start + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

        head.connect(filter);
        filter.connect(gain);
        gain.connect(sfxBus);
        if (reverb > 0) {
            const wet = audioContext.createGain();
            wet.gain.value = reverb;
            gain.connect(wet);
            wet.connect(reverbNode);
        }
        source.start(start, Math.random());
        source.stop(start + duration + 0.05);
    }

    // 金屬撞擊：非調和泛音疊加
    function playMetallic({ frequencies, duration, volume, delay = 0 }) {
        const start = audioContext.currentTime + delay;
        frequencies.forEach((freq, i) => {
            const osc = audioContext.createOscillator();
            const gain = audioContext.createGain();
            osc.type = i % 2 === 0 ? 'triangle' : 'square';
            osc.frequency.setValueAtTime(vary(freq, 0.04), start);
            gain.gain.setValueAtTime(volume / (i + 1), start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
            osc.connect(gain);
            gain.connect(sfxBus);
            osc.start(start);
            osc.stop(start + duration + 0.05);
        });
    }

    function playSound(soundType) {
        if (!audioInitialized || !audioContext || !sfxBus) return;

        try {
            switch (soundType) {
                case 'SHOOT': // 砲擊：砲口爆風＋兩層低頻砲聲
                    playNoiseLayer({ duration: 0.12, filterType: 'lowpass', fromFreq: vary(5200, 0.15), toFreq: 320, volume: 0.55 });
                    playThump({ frequency: vary(170, 0.1), endFrequency: 42, duration: 0.18, volume: 0.85 });
                    playThump({ frequency: vary(110, 0.12), endFrequency: 30, duration: 0.15, volume: 0.4, delay: 0.006 });
                    break;
                case 'EXPLOSION': // 爆炸：碎裂聲＋失真隆隆聲＋超低頻＋殘響
                    playNoiseLayer({ duration: 0.09, filterType: 'bandpass', fromFreq: 1200, toFreq: 2600, volume: 0.5, reverb: 0.3 });
                    playNoiseLayer({ duration: 0.85, filterType: 'lowpass', fromFreq: vary(2600, 0.15), toFreq: 60, volume: 0.85, distortion: 3, reverb: 0.5 });
                    playThump({ frequency: vary(90, 0.15), endFrequency: 22, duration: 0.7, volume: 1.0 });
                    playNoiseLayer({ duration: 0.3, filterType: 'lowpass', fromFreq: 400, toFreq: 50, volume: 0.4, delay: 0.08, reverb: 0.4 });
                    break;
                case 'ENEMY_DESTROY':
                    playNoiseLayer({ duration: 0.07, filterType: 'bandpass', fromFreq: 1600, toFreq: 3200, volume: 0.45, reverb: 0.25 });
                    playNoiseLayer({ duration: 0.6, filterType: 'lowpass', fromFreq: vary(3200, 0.15), toFreq: 90, volume: 0.75, distortion: 3, reverb: 0.45 });
                    playThump({ frequency: vary(120, 0.15), endFrequency: 30, duration: 0.5, volume: 0.9 });
                    break;
                case 'PLAYER_HIT': // 金屬撞擊：金屬泛音＋雜訊＋低頻
                    playMetallic({ frequencies: [523, 787, 1180], duration: 0.22, volume: 0.5 });
                    playNoiseLayer({ duration: 0.08, filterType: 'highpass', fromFreq: 1800, toFreq: 3600, volume: 0.4 });
                    playThump({ frequency: 100, endFrequency: 38, duration: 0.3, volume: 0.7 });
                    break;
                case 'POWERUP_COLLECT': // 道具：明亮雙音＋閃爍高頻
                    playThump({ frequency: 880, endFrequency: 880, duration: 0.12, volume: 0.35 });
                    playThump({ frequency: 1320, endFrequency: 1320, duration: 0.15, volume: 0.3, delay: 0.07 });
                    playMetallic({ frequencies: [1760, 2640], duration: 0.18, volume: 0.12, delay: 0.07 });
                    break;
                case 'LEVEL_COMPLETE': // 過關：上行琶音＋高頻火花
                    [523, 659, 784, 1046].forEach((freq, i) => {
                        playThump({ frequency: freq, endFrequency: freq, duration: 0.18, volume: 0.3, delay: i * 0.12 });
                    });
                    playMetallic({ frequencies: [2092], duration: 0.3, volume: 0.1, delay: 0.48 });
                    break;
                case 'GAME_OVER': // 失敗：下滑鋸齒波＋隆隆尾音
                    playNoiseLayer({ duration: 1.3, filterType: 'lowpass', fromFreq: 900, toFreq: 70, volume: 0.5, distortion: 2, reverb: 0.4 });
                    playThump({ frequency: 70, endFrequency: 24, duration: 1.0, volume: 0.8 });
                    playThump({ frequency: 220, endFrequency: 40, duration: 1.2, volume: 0.35, type: 'sawtooth', attack: 0.01 });
                    break;
            }
        } catch (e) {
            console.log('播放音效失敗:', e);
        }
    }

    function playMelody(notes, noteDuration = 0.2) {
        if (!audioInitialized || !audioContext) return;

        notes.forEach((frequency, index) => {
            if (frequency === 0) return; // 休止符

            const startTime = audioContext.currentTime + (index * noteDuration);
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(frequency, startTime);

            gainNode.gain.setValueAtTime(0.2, startTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + noteDuration * 0.8);

            oscillator.start(startTime);
            oscillator.stop(startTime + noteDuration);
        });
    }

    // 背景音樂系統
    function createBackgroundMusic() {
        if (!audioInitialized || !audioContext) return null;

        try {
            // 創建主旋律音轨
            const melody = audioContext.createOscillator();
            const melodyGain = audioContext.createGain();

            // 創建伴奏音轨
            const bass = audioContext.createOscillator();
            const bassGain = audioContext.createGain();

            // 創建節奏音轨
            const drum = audioContext.createOscillator();
            const drumGain = audioContext.createGain();

            // 音轉連接
            melody.connect(melodyGain);
            bass.connect(bassGain);
            drum.connect(drumGain);

            melodyGain.connect(audioContext.destination);
            bassGain.connect(audioContext.destination);
            drumGain.connect(audioContext.destination);

            // 設定音色和音量 (降低音量)
            melody.type = 'square'; // 改回方波，更像8位元遊戲
            bass.type = 'triangle'; // 保持三角波
            drum.type = 'square'; // 保持方波節奏

            melodyGain.gain.setValueAtTime(0.08, audioContext.currentTime); // 稍微提高音量以配合馬力歐風格
            bassGain.gain.setValueAtTime(0.04, audioContext.currentTime);   // 稍微提高低音
            drumGain.gain.setValueAtTime(0.02, audioContext.currentTime);   // 保持輕柔節奏

            // 完整的超級馬力歐兄弟主題音樂（原版長度）
            // 第一段主旋律 + 第二段變化 + 重複段落
            const melodyPattern = [
                // 開場經典旋律
                659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0,
                // 第二樂句
                523, 0, 0, 392, 0, 0, 330, 0, 0, 440, 0, 494, 0, 466, 440, 0,
                // 第三樂句
                392, 659, 784, 880, 0, 698, 784, 0, 659, 0, 523, 587, 523, 0, 0, 0,
                // 第四樂句
                523, 0, 0, 392, 0, 0, 330, 0, 0, 440, 0, 494, 0, 466, 440, 0,
                // 重複主題變化
                392, 659, 784, 880, 0, 698, 784, 0, 659, 0, 523, 587, 523, 0, 0, 0,
                // B段旋律
                784, 740, 698, 622, 0, 659, 0, 415, 440, 523, 0, 440, 523, 587, 0, 0,
                // B段繼續
                784, 740, 698, 622, 0, 659, 0, 1047, 0, 1047, 1047, 0, 0, 0, 0, 0,
                // 回到A段
                659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0
            ];

            const bassPattern = [
                // 對應主旋律的低音伴奏
                131, 131, 0, 131, 0, 131, 131, 0, 131, 0, 0, 0, 98, 0, 0, 0,
                131, 0, 0, 98, 0, 0, 82, 0, 0, 110, 0, 123, 0, 116, 110, 0,
                98, 131, 156, 175, 0, 147, 156, 0, 131, 0, 104, 117, 104, 0, 0, 0,
                131, 0, 0, 98, 0, 0, 82, 0, 0, 110, 0, 123, 0, 116, 110, 0,
                98, 131, 156, 175, 0, 147, 156, 0, 131, 0, 104, 117, 104, 0, 0, 0,
                156, 147, 139, 124, 0, 131, 0, 82, 87, 104, 0, 87, 104, 117, 0, 0,
                156, 147, 139, 124, 0, 131, 0, 208, 0, 208, 208, 0, 0, 0, 0, 0,
                131, 131, 0, 131, 0, 131, 131, 0, 131, 0, 0, 0, 98, 0, 0, 0
            ];

            const drumPattern = [
                // 對應的鼓點節奏
                100, 0, 80, 0, 100, 0, 120, 0, 100, 0, 0, 0, 80, 0, 0, 0,
                90, 0, 0, 70, 0, 0, 60, 0, 0, 85, 0, 95, 0, 90, 85, 0,
                70, 100, 120, 140, 0, 110, 120, 0, 100, 0, 80, 90, 80, 0, 0, 0,
                90, 0, 0, 70, 0, 0, 60, 0, 0, 85, 0, 95, 0, 90, 85, 0,
                70, 100, 120, 140, 0, 110, 120, 0, 100, 0, 80, 90, 80, 0, 0, 0,
                120, 115, 110, 95, 0, 100, 0, 75, 80, 80, 0, 80, 80, 90, 0, 0,
                120, 115, 110, 95, 0, 100, 0, 160, 0, 160, 160, 0, 0, 0, 0, 0,
                100, 0, 80, 0, 100, 0, 120, 0, 100, 0, 0, 0, 80, 0, 0, 0
            ];

            let noteIndex = 0;
            // 音樂節奏調整：更改這個數值來調整音樂快慢
            // 0.1 = 非常快 (快節奏)
            // 0.2 = 快 (快速馬力歐)
            // 0.3 = 中等 (當前設定)
            // 0.4 = 慢 (放鬆節奏)
            // 0.5 = 非常慢 (緩慢節奏)
            const noteLength = 0.1; // 馬力歐節奍：每個音符0.3秒（中等速度）

            function playNextNote() {
                if (!musicPlaying) return;

                const currentTime = audioContext.currentTime;

                // 設定各音軌頻率
                melody.frequency.setValueAtTime(melodyPattern[noteIndex], currentTime);
                bass.frequency.setValueAtTime(bassPattern[noteIndex], currentTime);
                drum.frequency.setValueAtTime(drumPattern[noteIndex], currentTime);

                // 8位元遊戲風格的音量變化
                const beatStrength = (noteIndex % 8 === 0) ? 1.3 : 1.0; // 更明顯的音量對比
                melodyGain.gain.setValueAtTime(0.08 * beatStrength, currentTime);
                bassGain.gain.setValueAtTime(0.04 * beatStrength, currentTime);

                noteIndex = (noteIndex + 1) % melodyPattern.length;

                // 安排下一個音符
                setTimeout(playNextNote, noteLength * 1000);
            }

            // 開始播放
            melody.start();
            bass.start();
            drum.start();

            playNextNote();

            return {
                melody: melody,
                bass: bass,
                drum: drum,
                melodyGain: melodyGain,
                bassGain: bassGain,
                drumGain: drumGain
            };
        } catch (error) {
            console.warn('無法創建背景音樂:', error);
            return null;
        }
    }

    function startBackgroundMusic() {
        if (!audioInitialized || musicPlaying || !audioContext) return;

        musicPlaying = true;
        backgroundMusic = createBackgroundMusic();

        if (backgroundMusic) {
            console.log('背景音樂開始播放');
        }
    }

    function stopBackgroundMusic() {
        if (!musicPlaying || !backgroundMusic) return;

        try {
            musicPlaying = false;

            if (backgroundMusic.melody) backgroundMusic.melody.stop();
            if (backgroundMusic.bass) backgroundMusic.bass.stop();
            if (backgroundMusic.drum) backgroundMusic.drum.stop();

            backgroundMusic = null;
            console.log('背景音樂停止播放');
        } catch (error) {
            console.warn('停止背景音樂時發生錯誤:', error);
        }
    }

    function pauseBackgroundMusic() {
        if (backgroundMusic && musicPlaying) {
            // 完全停止背景音樂
            stopBackgroundMusic();
            console.log('背景音樂已暫停（停止播放）');
        }
    }

    function resumeBackgroundMusic() {
        if (audioInitialized && !musicPlaying) {
            // 重新開始播放背景音樂
            startBackgroundMusic();
            console.log('背景音樂已恢復（重新開始播放）');
        }
    }
    function spawnPowerUp(x, y) {
        if (Math.random() < POWERUP_SPAWN_CHANCE) {
            const types = Object.keys(POWERUP_TYPES);
            const randomType = types[Math.floor(Math.random() * types.length)];

            // 確保道具不與物件重疊
            const powerUpX = x + (TILE_SIZE - POWERUP_SIZE) / 2;
            const powerUpY = y + (TILE_SIZE - POWERUP_SIZE) / 2;
            const newPowerUp = new PowerUp(powerUpX, powerUpY, randomType);

            let hasCollision = false;
            for (const wall of walls) {
                if (checkCollision(newPowerUp, wall)) {
                    hasCollision = true;
                    break;
                }
            }

            if (!hasCollision) {
                powerUps.push(newPowerUp);
            }
        }
    }

    function isPathClear(point1, point2) {
        const dx = point2.x - point1.x;
        const dy = point2.y - point1.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const stepSize = TILE_SIZE / 4;
        const steps = Math.floor(distance / stepSize);
        if (steps < 2) return true;

        // 牆壁精確對齊 TILE_SIZE 網格，所以「這個點落在哪個 wall 裡」等同於「這個點落在哪個網格格子」，
        // 可以直接用 collisionGrid 做 O(1) 查詢，取代原本每一步都要掃描整個 walls 陣列（O(steps × walls)）。
        // 敵人每幀都可能呼叫這個函式判斷是否能看到目標，這裡是熱路徑，優化效益最大。
        const gridReady = collisionGrid.length > 0;

        for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const px = point1.x + t * dx;
            const py = point1.y + t * dy;

            if (gridReady) {
                const col = Math.floor(px / TILE_SIZE);
                const row = Math.floor(py / TILE_SIZE);
                if (row >= 0 && row < MAP_HEIGHT_TILES && col >= 0 && col < MAP_WIDTH_TILES) {
                    const obstacle = collisionGrid[row][col];
                    // 保持原本行為：這裡只擋牆壁，不擋基地（原本的線性掃描只跑 walls 陣列，沒有檢查 base）
                    if (obstacle && obstacle !== base) {
                        return false;
                    }
                }
            } else {
                // Fallback：collisionGrid 尚未建立時退回原本線性掃描
                for (const wall of walls) {
                    if (px >= wall.x && px <= wall.x + wall.width && py >= wall.y && py <= wall.y + wall.height) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    let isInitializing = false;
    function init(levelIndex, resetScore = false, forceStart = false) {
        if (isInitializing) return;
        isInitializing = true;

        try {
            console.log(`正在初始化關卡 ${levelIndex + 1}... (resetScore: ${resetScore}, forceStart: ${forceStart})`);
            keys = {}; enemies = []; bullets = []; walls = []; explosions = []; bushes = []; powerUps = []; base = null;

            // 如果是強制開始或是正在過關中，切換到 PLAYING
            if (forceStart || gameState === 'LEVEL_CLEAR') {
                gameState = 'PLAYING';
            }
            // 否則如果是初次載入且目前不是遊戲中，保持在 MENU
            else if (resetScore && levelIndex === 0 && gameState !== 'PLAYING') {
                gameState = 'MENU';
            }
            else {
                gameState = 'PLAYING';
            }

            pauseBtn.textContent = '暫停遊戲';

            if (audioInitialized) {
                stopBackgroundMusic();
            }

            if (resetScore) {
                playerLives = PLAYER_START_LIVES;
                playerScore = 0;
            }

            let layout;
            if (levelIndex < levelLayouts.length) {
                layout = levelLayouts[levelIndex];
            } else {
                const baseLayoutIndex = (levelIndex - levelLayouts.length) % levelLayouts.length;
                layout = generateVariationLevel(levelLayouts[baseLayoutIndex], levelIndex);
            }

            if (!layout) {
                console.error('關卡佈局未找到');
                layout = levelLayouts[0];
            }

            playerSpawnPos = { x: GAME_WIDTH / 2 - TILE_SIZE * 4, y: GAME_HEIGHT - TILE_SIZE };
            player = new Player(playerSpawnPos.x, playerSpawnPos.y);

            for (let row = 0; row < MAP_HEIGHT_TILES; row++) {
                for (let col = 0; col < MAP_WIDTH_TILES; col++) {
                    const x = col * TILE_SIZE, y = row * TILE_SIZE;
                    const tileType = layout[row]?.[col];
                    if (tileType === 1) walls.push(new Wall(x, y, 'brick'));
                    else if (tileType === 2) walls.push(new Wall(x, y, 'steel'));
                    else if (tileType === 4) base = new Base(x, y);
                    else if (tileType === 5) bushes.push(new Bush(x, y));
                    else if (tileType === 3) { walls.push(new Wall(x, y, 'brick')); }
                }
            }

            // 重要：同步碰撞網格以供 AI 尋路使用
            if (typeof Enemy !== 'undefined' && Enemy.syncCollisionGrid) {
                Enemy.syncCollisionGrid();
            }

            spawnEnemies(levelIndex);
            console.log(`關卡 ${levelIndex + 1} 初始化成功`);
        } catch (error) {
            console.error('!!! 關卡初始化嚴重錯誤 !!!', error);
            gameState = 'MENU'; // 返回選單模式而不是遞迴重試
        } finally {
            isInitializing = false;
        }
    }

    // 程序化生成關卡變化
    function generateVariationLevel(baseLayout, levelIndex) {
        const variation = JSON.parse(JSON.stringify(baseLayout)); // 深度複製
        const variationFactor = (levelIndex - levelLayouts.length) + 1;

        for (let row = 1; row < MAP_HEIGHT_TILES - 3; row++) {
            for (let col = 1; col < MAP_WIDTH_TILES - 1; col++) {
                if (variation[row][col] === 0 && Math.random() < 0.1 * Math.min(variationFactor * 0.2, 0.4)) {
                    // 隨機添加障礙物
                    const obstacleType = Math.random() < 0.7 ? 1 : (Math.random() < 0.5 ? 2 : 5);
                    variation[row][col] = obstacleType;
                } else if ((variation[row][col] === 1 || variation[row][col] === 5) && Math.random() < 0.05) {
                    // 少量移除障礙物
                    variation[row][col] = 0;
                }
            }
        }

        return variation;
    }

    // =====================================================================
    // === spawnEnemies HAS BEEN REWRITTEN WITH CORRECTED DATA AND LOGIC ===
    // =====================================================================
    function spawnEnemies(levelIndex) {
        // 關卡敵人數量和難度調整
        const baseEnemyCount = 4;
        const enemyCount = Math.min(baseEnemyCount + Math.floor(levelIndex * 1.5), 12); // 最多12個敵人

        // 根據關卡調整強化敵人比例
        const toughEnemyRatio = Math.min(0.2 + (levelIndex * 0.15), 0.7); // 從20%遞增到最多70%
        const eliteEnemyRatio = Math.max(0, Math.min((levelIndex - 2) * 0.1, 0.3)); // 從第3關開始，最多30%

        // --- CORRECTED DATA: Spawn points are now in guaranteed open spaces ---
        const spawnPoints = [
            { x: 1.5 * TILE_SIZE, y: 1.5 * TILE_SIZE },  // Top-left
            { x: 9.5 * TILE_SIZE, y: 1.5 * TILE_SIZE },  // Top-center
            { x: 17.5 * TILE_SIZE, y: 1.5 * TILE_SIZE }, // Top-right
            { x: 1.5 * TILE_SIZE, y: 3.5 * TILE_SIZE },  // 增加更多生成點
            { x: 17.5 * TILE_SIZE, y: 3.5 * TILE_SIZE }  // 增加更多生成點
        ];
        let spawnAttempts = 0;
        let collisionFailures = 0;

        // Level 10 Boss Spawn
        if (levelIndex === 9) { // Level 10 (0-indexed 9)
            // Clean area for Boss
            const bossX = GAME_WIDTH / 2 - TILE_SIZE;
            const bossY = TILE_SIZE * 2;
            enemies.push(new BossTank(bossX, bossY));
            return; // Only spawn boss? Or boss + minions? Let's spawn just Boss and some minions.
        }

        while (enemies.length < enemyCount && spawnAttempts < 300) {
            // --- CORRECTED LOGIC: Rotate through spawn points on every ATTEMPT, not every SUCCESS ---
            const spawnPoint = spawnPoints[spawnAttempts % spawnPoints.length];
            // 減少隨機偏移以確保更安全的生成位置
            const jitterRange = TILE_SIZE / 4; // 減少隨機範圍
            const x = spawnPoint.x + (Math.random() - 0.5) * jitterRange;
            const y = spawnPoint.y + (Math.random() - 0.5) * jitterRange;

            // 確保在邊界內
            const clampedX = Math.max(0, Math.min(x, GAME_WIDTH - TANK_SIZE));
            const clampedY = Math.max(0, Math.min(y, GAME_HEIGHT - TANK_SIZE));

            // 智能敵人類型選擇（三種類型）
            let enemyType;
            const rand = Math.random();
            if (rand < eliteEnemyRatio) {
                enemyType = ENEMY_TYPES.ELITE; // 精英敵人
            } else if (rand < eliteEnemyRatio + toughEnemyRatio) {
                enemyType = ENEMY_TYPES.TOUGH; // 強化敵人
            } else {
                enemyType = ENEMY_TYPES.NORMAL; // 普通敵人
            }
            const newEnemy = new Enemy(clampedX, clampedY, enemyType);

            let hasCollision = false;
            const newEnemyHitbox = newEnemy.getHitbox();
            const allObstacles = [player, ...enemies, ...walls, base];
            for (const obstacle of allObstacles) {
                if (obstacle && checkCollision(newEnemyHitbox, obstacle instanceof Tank ? obstacle.getHitbox() : obstacle)) {
                    hasCollision = true;
                    collisionFailures++;
                    break;
                }
            }

            if (!hasCollision) {
                // 雙重驗證：確保新坦克沒有被嵌入
                if (!newEnemy.isEmbedded()) {
                    enemies.push(newEnemy);
                    console.log(`Successfully spawned enemy at (${clampedX}, ${clampedY})`);
                } else {
                    console.warn(`Enemy would be embedded at (${clampedX}, ${clampedY}), trying another position`);
                    collisionFailures++;
                }
            }

            spawnAttempts++;
        }

        console.log(`關卡 ${levelIndex + 1}: 生成 ${enemies.length} 個敵人 (強化敵人比例: ${Math.round(toughEnemyRatio * 100)}%, 精英敵人比例: ${Math.round(eliteEnemyRatio * 100)}%)`);

        // 緊急備用方案
        if (enemies.length === 0) {
            console.warn('沒有成功生成敵人，啟動緊急備用方案');
            const emergencySpawn = { x: TILE_SIZE * 2, y: TILE_SIZE * 2 };
            const emergencyEnemy = new Enemy(emergencySpawn.x, emergencySpawn.y, ENEMY_TYPES.NORMAL);
            enemies.push(emergencyEnemy);
            console.log('緊急生成了一個敵人');
        }
    }



    class BossTank extends Enemy {
        constructor(x, y) {
            super(x, y, ENEMY_TYPES.ELITE);
            this.maxHealth = 30; this.health = 30;
            this.width = TANK_SIZE * 2; this.height = TANK_SIZE * 2;
            this.speed = TANK_SPEED * 0.4;
            this.color = { main: '#4a148c', accent: '#7c43bd', glow: 'rgba(123, 31, 162, 0.8)' };
        }
        draw(ctx) {
            super.draw(ctx);
            // Health bar
            ctx.fillStyle = 'red';
            ctx.fillRect(this.x, this.y - 12, this.width, 6);
            ctx.fillStyle = 'green';
            ctx.fillRect(this.x, this.y - 12, this.width * (this.health / this.maxHealth), 6);
        }
        shoot() {
            if (this.shootCooldown > 0) return;
            const cx = this.x + this.width / 2, cy = this.y + this.height / 2;
            let bx = cx - BULLET_SIZE / 2, by = cy - BULLET_SIZE / 2;
            switch (this.direction) {
                case 'up': by -= this.height / 2 + BULLET_SIZE; break;
                case 'down': by += this.height / 2; break;
                case 'left': bx -= this.width / 2 + BULLET_SIZE; break;
                case 'right': bx += this.width / 2; break;
            }
            const b = bulletPool ? bulletPool.get(bx, by, this.direction, this) : new Bullet(bx, by, this.direction, this);
            bullets.push(b);
            this.shootCooldown = 40;
            playSound('SHOOT');
        }
    }

    function handleCollisions() {
        for (let i = bullets.length - 1; i >= 0; i--) {
            const bullet = bullets[i];
            let bulletRemoved = false;

            if (bullet.x < 0 || bullet.x > GAME_WIDTH || bullet.y < 0 || bullet.y > GAME_HEIGHT) {
                bulletRemoved = true;
            } else {
                // Optimization: Use Spatial Grid if available
                let candidates;
                if (spatialGrid) {
                    candidates = spatialGrid.retrieve(bullet);
                } else {
                    candidates = [];
                    if (base) candidates.push(base);
                    candidates.push(...walls);
                    candidates.push(...enemies);
                    if (player) candidates.push(player);
                }

                const hitBase = candidates.find(c => c instanceof Base);
                const hitWalls = candidates.filter(c => c instanceof Wall);
                const hitEnemies = candidates.filter(c => c instanceof Enemy);
                const hitPlayer = candidates.find(c => c instanceof Player);

                if (hitBase && !hitBase.destroyed && checkCollision(bullet, hitBase)) {
                    hitBase.destroyed = true; gameState = 'GAME_OVER';
                    createExplosion(hitBase.x + hitBase.width / 2, hitBase.y + hitBase.height / 2, TILE_SIZE * 2, 'tank');
                    bulletRemoved = true;
                    stopBackgroundMusic();
                    playSound('GAME_OVER');
                } else {
                    // Check Walls
                    for (const wall of hitWalls) {
                        if (checkCollision(bullet, wall)) {
                            if (wall.type === 'brick' || (wall.type === 'steel' && bullet.damage >= 2)) { 
                                const index = walls.indexOf(wall);
                                if (index > -1) {
                                    walls.splice(index, 1);
                                    Enemy.syncCollisionGrid(); 
                                    if (bullet.owner instanceof Player) addScore(POINTS.BRICK_DESTROY);
                                    playSound('EXPLOSION');
                                }
                            } else if (wall.type === 'steel') {
                                playSound('EXPLOSION'); 
                            }
                            bulletRemoved = true;
                            break; 
                        }
                    }

                    if (!bulletRemoved && bullet.owner instanceof Player) {
                        for (const enemy of hitEnemies) {
                            if (bullet.type === 'piercing' && bullet.hitList.includes(enemy)) continue;

                            if (checkCollision(bullet, enemy.getHitbox())) {
                                createExplosion(enemy.x + TANK_SIZE / 2, enemy.y + TANK_SIZE / 2, TANK_SIZE, 'tank');
                                enemy.takeDamage(bullet.damage);

                                if (bullet.type === 'piercing') {
                                    if (!bullet.hitList) bullet.hitList = [];
                                    bullet.hitList.push(enemy); 
                                } else {
                                    bulletRemoved = true;
                                }

                                if (enemy.health <= 0) {
                                    let points = (enemy.maxHealth === 1) ? POINTS.ENEMY_NORMAL : POINTS.ENEMY_TOUGH;
                                    if (enemy instanceof BossTank) points = 5000; 
                                    addScore(points);
                                    spawnPowerUp(enemy.x, enemy.y);
                                    playSound('ENEMY_DESTROY');
                                    const idx = enemies.indexOf(enemy);
                                    if (idx > -1) enemies.splice(idx, 1);
                                } else {
                                    playSound('EXPLOSION');
                                }

                                if (bulletRemoved) break; 
                            }
                        }
                    } else if (!bulletRemoved && bullet.owner instanceof Enemy) {
                        if (hitPlayer && checkCollision(bullet, hitPlayer.getHitbox()) && !player.invincible && !player.starInvincible) {
                            if (player.armor) {
                                player.armor = false;
                                player.armorTimer = 0;
                                createExplosion(player.x + TANK_SIZE / 2, player.y + TANK_SIZE / 2, TANK_SIZE / 2, 'armor');
                                bulletRemoved = true;
                                playSound('EXPLOSION');
                            } else {
                                createExplosion(player.x + TANK_SIZE / 2, player.y + TANK_SIZE / 2, TANK_SIZE, 'tank');
                                playerLives--;
                                if (playerLives > 0) {
                                    player.respawn();
                                    playSound('PLAYER_HIT');
                                } else {
                                    gameState = 'GAME_OVER';
                                    stopBackgroundMusic();
                                    playSound('GAME_OVER');
                                }
                                bulletRemoved = true;
                            }
                        }
                    }
                }
            }

            if (bulletRemoved) {
                if (bulletPool) bulletPool.release(bullets[i]);
                bullets.splice(i, 1);
            }
        }

        // 道具收集碰撞檢測 (Moved outside Bullet loop)
        for (let j = powerUps.length - 1; j >= 0; j--) {
            const powerUp = powerUps[j];
            if (player && checkCollision(player, powerUp)) {
                player.activatePowerUp(powerUp.type);
                addScore(powerUp.config.points);
                createExplosion(powerUp.x + powerUp.width / 2, powerUp.y + powerUp.height / 2, POWERUP_SIZE / 2, 'powerup');
                powerUps.splice(j, 1);
                playSound('POWERUP_COLLECT');
            } else if (powerUp.isExpired()) {
                powerUps.splice(j, 1);
            }
        }
    }

    function update(timeScale = 1) {
        if (gameState !== 'PLAYING') return;

        gameFrame++; // 增加幀數計數器

        if (player) player.update(timeScale);
        enemies.forEach(e => e.update(timeScale));
        bullets.forEach(b => b.update(timeScale));
        powerUps.forEach(p => p.update(timeScale));
        
        for (let i = explosions.length - 1; i >= 0; i--) {
            explosions[i].update(timeScale);
            if (explosions[i].life <= 0) explosions.splice(i, 1);
        }

        for (let i = particles.length - 1; i >= 0; i--) {
            particles[i].update(timeScale);
            if (particles[i].life <= 0) {
                if (particlePool) particlePool.release(particles[i]);
                particles.splice(i, 1);
            }
        }

        if (spatialGrid) {
            spatialGrid.clear();
            if (base && !base.destroyed) spatialGrid.insert(base);
            walls.forEach(w => spatialGrid.insert(w));
            enemies.forEach(e => spatialGrid.insert(e));
            if (player) spatialGrid.insert(player);
        }
        handleCollisions(); // Collision handling is instantaneous, usually fine without timeScale unless complex physics

        // 全域防嵌入檢查（每30幀執行一次 -> Use generic counter or time）
        // Keep using gameFrame for simplicity as "periodic check"
        if (gameFrame % 30 === 0) {
            performGlobalEmbeddingCheck();
        }

        if (enemies.length === 0 && gameState === 'PLAYING') {
            // 關卡完成獎勵
            addScore(POINTS.LEVEL_COMPLETE + (currentLevel * 500));
            gameState = 'LEVEL_CLEAR';
            // 播放關卡完成音效
            playMelody([523, 659, 784, 1047], 0.3); // C-E-G-C 和弦
        }
    }

    // 全域防嵌入檢查系統
    function performGlobalEmbeddingCheck() {
        const allTanks = [player, ...enemies].filter(tank => tank !== null && tank !== undefined);

        for (const tank of allTanks) {
            if (tank.isEmbedded()) {
                console.warn(`Global check: Tank at (${tank.x}, ${tank.y}) is embedded, attempting to fix...`);
                if (!tank.unstickFromObstacles()) {
                    console.error(`Failed to unstick tank globally, may need manual intervention`);
                    // 為敵人坦克嘗試強制重置
                    if (tank instanceof Enemy) {
                        tank.forceRepositionToSafeLocation();
                    }
                }
            }
        }
    }

    function draw(deltaTime = 1000 / 60) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(hudScale, 0, 0, hudScale, hudOffsetX, hudOffsetY);

        const shaking = screenShake.duration > 0;
        if (shaking) {
            screenShake.x = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.y = (Math.random() - 0.5) * screenShake.intensity;
            screenShake.duration -= Math.max(1, deltaTime / (1000 / 60));
        }

        if (renderer3d) {
            try {
                renderer3d.render({
                    player,
                    enemies,
                    walls,
                    base,
                    bushes,
                    bullets,
                    powerUps,
                    explosions,
                    particles,
                    gameState,
                    currentLevel,
                    screenShake
                }, deltaTime);
            } catch (error) {
                console.error('3D 渲染失敗，切換到 2D 相容模式:', error);
                renderer3d = null;
            }
        }

        if (!renderer3d) {
            drawAnimatedBackground(ctx);
            if (shaking) {
                ctx.save();
                ctx.translate(screenShake.x, screenShake.y);
            }
            if (base) base.draw(ctx);
            walls.forEach(w => w.draw(ctx));
            drawWallGlowOverlay(ctx);
            powerUps.forEach(p => p.draw(ctx));
            if (player) player.draw(ctx);
            enemies.forEach(e => e.draw(ctx));
            explosions.forEach(e => e.draw(ctx));
            bushes.forEach(b => b.draw(ctx));
            bullets.forEach(b => b.draw(ctx));
            particles.forEach(p => p.draw(ctx));
            if (shaking) ctx.restore();
        }

        drawUI(ctx);
        ctx.setTransform(hudScale, 0, 0, hudScale, hudOffsetX, hudOffsetY);

        if (gameState === 'LEVEL_CLEAR') { drawMessageScreen('LEVEL CLEAR', 'PRESS ENTER OR CLICK TO CONTINUE', COLORS.UI.success); }
        else if (gameState === 'GAME_OVER') { drawMessageScreen('GAME OVER', 'PRESS ENTER OR CLICK TO RESTART', COLORS.ENEMY_NORMAL.main, 70); }
        else if (gameState === 'PAUSED') { drawMessageScreen('PAUSED', 'PRESS PAUSE TO CONTINUE', COLORS.PLAYER.main); }
        else if (gameState === 'MENU') { drawMessageScreen('TANK BATTLE', 'CLICK "START GAME" TO BEGIN', COLORS.UI.accent, 60); }
    }

    function drawAnimatedBackground(ctx) {
        if (!VISUAL_EFFECTS.BACKGROUND_ANIMATION) {
            ctx.fillStyle = COLORS.BACKGROUND.main;
            ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
            return;
        }

        // 深空霓虹漸層背景（戰場中央微亮，邊緣沉入虛空）— 只建立一次並快取，不必每幀重建
        if (!bgGradientCache) {
            bgGradientCache = ctx.createRadialGradient(
                GAME_WIDTH / 2, GAME_HEIGHT / 2, 0,
                GAME_WIDTH / 2, GAME_HEIGHT / 2, Math.max(GAME_WIDTH, GAME_HEIGHT) * 0.75
            );
            bgGradientCache.addColorStop(0, COLORS.BACKGROUND.accent);
            bgGradientCache.addColorStop(0.55, COLORS.BACKGROUND.main);
            bgGradientCache.addColorStop(1, '#000000');
        }
        ctx.fillStyle = bgGradientCache;
        ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

        // 霓虹格線地板（Tron 風格）：所有線條合併成單一 path 只呼叫一次 stroke()，
        // 比原本「每條線各自 beginPath/stroke」快非常多，發光效果也只需套用一次。
        backgroundOffset += 0.5;
        const gridSize = TILE_SIZE;
        const offset = backgroundOffset % gridSize;

        ctx.save();
        ctx.strokeStyle = COLORS.BACKGROUND.grid;
        ctx.lineWidth = 1;
        ctx.shadowColor = COLORS.PLAYER.glow;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        for (let x = -gridSize + offset; x < GAME_WIDTH; x += gridSize) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, GAME_HEIGHT);
        }
        for (let y = -gridSize + offset; y < GAME_HEIGHT; y += gridSize) {
            ctx.moveTo(0, y);
            ctx.lineTo(GAME_WIDTH, y);
        }
        ctx.stroke();
        ctx.restore();
    }

    // 自動縮小字級直到文字寬度不超過 maxWidth，避免像素字體在不同標題長度下爆版
    function fitFontSize(ctx, text, maxWidth, startSize, fontFamily) {
        let size = startSize;
        ctx.font = `${size}px ${fontFamily}`;
        while (ctx.measureText(text).width > maxWidth && size > 8) {
            size -= 2;
            ctx.font = `${size}px ${fontFamily}`;
        }
        return size;
    }

    function isCompactUi() {
        return window.matchMedia('(max-width: 1024px), (pointer: coarse)').matches;
    }

    function drawCompactMessageScreen(title, subtitle, color) {
        const width = window.innerWidth;
        const height = window.innerHeight;
        if (!width || !height) return;
        const dpr = canvas.width / width;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(7, 11, 17, 0.82)';
        ctx.fillRect(0, 0, width, height);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.min(48, Math.max(28, width * 0.085))}px ${FONT_UI}`;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillText(title, width / 2, height / 2 - 16, width - 32);
        if (subtitle) {
            ctx.font = `500 14px ${FONT_UI}`;
            ctx.fillStyle = COLORS.UI.main;
            ctx.shadowBlur = 6;
            ctx.fillText(subtitle, width / 2, height / 2 + 32, width - 32);
        }
        ctx.restore();
    }

    function drawMessageScreen(title, subtitle, color, titleSize = 50) {
        if (isCompactUi()) {
            drawCompactMessageScreen(title, subtitle, color);
            return;
        }
        ctx.save();
        ctx.fillStyle = 'rgba(7, 11, 17, 0.78)';
        ctx.fillRect(-hudOffsetX / hudScale, -hudOffsetY / hudScale, canvas.width / hudScale, canvas.height / hudScale);
        ctx.textAlign = 'center';

        const fittedSize = fitFontSize(ctx, title, GAME_WIDTH - 60, Math.round(titleSize * 0.55), FONT_DISPLAY);
        ctx.font = `${fittedSize}px ${FONT_DISPLAY}`;
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        ctx.fillText(title, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);
        ctx.shadowBlur = 35; // 疊加第二層更寬的光暈，加強霓虹招牌感
        ctx.fillText(title, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);

        if (subtitle) {
            const subSize = fitFontSize(ctx, subtitle, GAME_WIDTH - 80, 16, FONT_UI);
            ctx.font = `${subSize}px ${FONT_UI}`;
            ctx.fillStyle = COLORS.UI.main;
            ctx.shadowColor = COLORS.UI.main;
            ctx.shadowBlur = 6;
            ctx.fillText(subtitle, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40);
        }
        ctx.restore();
    }

    // HUD 面板背景：半透明深空底 + 霓虹描邊，取代原本毫無底板、容易被戰場蓋過的純文字
    function drawHUDPanel(ctx, x, y, w, h, glowColor) {
        ctx.save();
        ctx.fillStyle = 'rgba(10, 1, 24, 0.55)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 1;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 6;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        ctx.restore();
    }

    // 共用的霓虹發光文字繪製，統一 HUD 文字風格，避免每處各自重複 font/shadow 設定
    function drawNeonText(ctx, text, x, y, options = {}) {
        const { font = `16px ${FONT_UI}`, color = COLORS.UI.main, align = 'left', glow = null, glowBlur = 8 } = options;
        ctx.save();
        ctx.font = font;
        ctx.textAlign = align;
        ctx.fillStyle = color;
        ctx.shadowColor = glow || color;
        ctx.shadowBlur = glowBlur;
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    function drawCompactUI(ctx) {
        const width = window.innerWidth;
        const height = window.innerHeight;
        if (!width || !height) return;
        const dpr = canvas.width / width;
        const top = 8;
        const leftX = 10;
        const rightReserve = 64; // Reserve space for 44x44 top-right menu toggle button
        const barWidth = Math.max(200, width - leftX - rightReserve);
        const barHeight = 38;
        const isNarrow = width < 440;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Single sleek top status strip to maximize battlefield visibility
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(leftX, top, barWidth, barHeight, 10);
        ctx.fill();
        ctx.stroke();

        const centerY = top + barHeight / 2;
        const fontSize = 14;
        ctx.font = `600 ${fontSize}px ${FONT_UI}`;
        ctx.textBaseline = 'middle';

        const colW = barWidth / 4;
        const drawItem = (label, colIdx, color, align = 'center') => {
            ctx.textAlign = align;
            ctx.fillStyle = color;
            const x = align === 'left'
                ? leftX + 12
                : align === 'right'
                    ? leftX + barWidth - 12
                    : leftX + colW * (colIdx + 0.5);
            ctx.fillText(label, x, centerY, colW - 6);
        };

        drawItem((isNarrow ? '♥' : '生命 ') + playerLives, 0, COLORS.UI.main, 'left');
        drawItem((isNarrow ? '' : '分 ') + playerScore.toLocaleString(), 1, COLORS.PLAYER.main, 'center');
        drawItem((isNarrow ? 'L' : '關卡 ') + (currentLevel + 1), 2, COLORS.UI.main, 'center');
        drawItem((isNarrow ? '敵' : '敵人 ') + enemies.length, 3, COLORS.ENEMY_NORMAL.main, 'right');

        const effects = [];
        if (player?.invincible) effects.push('無敵 ' + Math.ceil(player.invincibilityTimer / 60) + 's');
        if (player?.rapidFire) effects.push('快速 ' + Math.ceil(player.rapidFireTimer / 60) + 's');
        if (player?.armor) effects.push('護甲 ' + Math.ceil(player.armorTimer / 60) + 's');
        if (player?.starInvincible) effects.push('星盾 ' + Math.ceil(player.starInvincibleTimer / 60) + 's');
        if (effects.length) {
            ctx.textAlign = 'left';
            ctx.fillStyle = COLORS.UI.accent;
            ctx.fillText(effects.join(' · '), leftX + 4, top + barHeight + 14, barWidth);
        }
        ctx.restore();
    }

    function drawUI(ctx) {
        if (isCompactUi()) {
            drawCompactUI(ctx);
            return;
        }
        // 左上：生命 / 分數 面板
        drawHUDPanel(ctx, 10, 10, 190, 88, COLORS.PLAYER.main);
        drawTankBody(ctx, 22, 20, TANK_SIZE * 0.55, 'up', COLORS.PLAYER);
        drawNeonText(ctx, 'x' + playerLives, 62, 40, { font: `18px ${FONT_UI}`, color: COLORS.UI.main, glow: COLORS.PLAYER.main });
        drawNeonText(ctx, 'SCORE ' + playerScore.toLocaleString(), 20, 68, { font: `13px ${FONT_UI}`, color: COLORS.UI.main, glow: COLORS.PLAYER.main, glowBlur: 4 });
        drawNeonText(ctx, 'HI ' + highScore.toLocaleString(), 20, 86, { font: `12px ${FONT_UI}`, color: COLORS.UI.warning, glow: COLORS.UI.warning, glowBlur: 4 });

        // 狀態效果剩餘時間（無敵/道具）
        let yOffset = 112;
        if (player && player.invincible) {
            const timeLeft = Math.ceil(player.invincibilityTimer / 60);
            drawNeonText(ctx, '重生無敵 ' + timeLeft + 's', 15, yOffset, { font: `13px ${FONT_UI}`, color: COLORS.UI.accent, glow: COLORS.UI.accent, glowBlur: 5 });
            yOffset += 20;
        }
        if (player) {
            if (player.rapidFire) {
                const timeLeft = Math.ceil(player.rapidFireTimer / 60);
                drawNeonText(ctx, '快速射擊 ' + timeLeft + 's', 15, yOffset, { font: `13px ${FONT_UI}`, color: COLORS.UI.danger, glow: COLORS.UI.danger, glowBlur: 5 });
                yOffset += 20;
            }
            if (player.armor) {
                const timeLeft = Math.ceil(player.armorTimer / 60);
                drawNeonText(ctx, '護甲 ' + timeLeft + 's', 15, yOffset, { font: `13px ${FONT_UI}`, color: COLORS.UI.accent, glow: COLORS.UI.accent, glowBlur: 5 });
                yOffset += 20;
            }
            if (player.starInvincible) {
                const timeLeft = Math.ceil(player.starInvincibleTimer / 60);
                drawNeonText(ctx, '無敵星星 ' + timeLeft + 's', 15, yOffset, { font: `13px ${FONT_UI}`, color: COLORS.UI.warning, glow: COLORS.UI.warning, glowBlur: 5 });
                yOffset += 20;
            }
        }

        // 右上：關卡 / 敵人 面板
        const panelW = 160;
        const panelX = GAME_WIDTH - 10 - panelW;
        drawHUDPanel(ctx, panelX, 10, panelW, 58, COLORS.ENEMY_NORMAL.main);
        drawNeonText(ctx, '關卡 ' + (currentLevel + 1), GAME_WIDTH - 20, 32, { font: `15px ${FONT_UI}`, color: COLORS.UI.main, align: 'right', glow: COLORS.UI.main, glowBlur: 4 });
        drawNeonText(ctx, '敵人 ' + enemies.length, GAME_WIDTH - 20, 56, { font: `14px ${FONT_UI}`, color: COLORS.ENEMY_NORMAL.main, align: 'right', glow: COLORS.ENEMY_NORMAL.main, glowBlur: 5 });

        // 統計不同類型敵人數量
        const enemyTypes = { normal: 0, tough: 0, elite: 0 };
        enemies.forEach(enemy => {
            if (enemy.maxHealth === 2) enemyTypes.normal++;
            else if (enemy.maxHealth === 3) enemyTypes.tough++;
            else if (enemy.maxHealth >= 4) enemyTypes.elite++;
        });

        // 顯示敵人類型分佈（只在有多種類型時顯示）
        let typeCount = 0;
        if (enemyTypes.normal > 0) typeCount++;
        if (enemyTypes.tough > 0) typeCount++;
        if (enemyTypes.elite > 0) typeCount++;

        if (typeCount > 1) {
            let yPos = 90;

            if (enemyTypes.normal > 0) {
                drawNeonText(ctx, '普通 ' + enemyTypes.normal, GAME_WIDTH - 20, yPos, { font: `11px ${FONT_UI}`, color: COLORS.ENEMY_NORMAL.main, align: 'right', glowBlur: 3 });
                drawTankBody(ctx, GAME_WIDTH - 40, yPos - 12, TANK_SIZE * 0.3, 'down', COLORS.ENEMY_NORMAL);
                yPos += 18;
            }

            if (enemyTypes.tough > 0) {
                drawNeonText(ctx, '強化 ' + enemyTypes.tough, GAME_WIDTH - 20, yPos, { font: `11px ${FONT_UI}`, color: COLORS.ENEMY_TOUGH.main, align: 'right', glowBlur: 3 });
                drawTankBody(ctx, GAME_WIDTH - 40, yPos - 12, TANK_SIZE * 0.3, 'down', COLORS.ENEMY_TOUGH);
                yPos += 18;
            }

            if (enemyTypes.elite > 0) {
                drawNeonText(ctx, '精英 ' + enemyTypes.elite, GAME_WIDTH - 20, yPos, { font: `11px ${FONT_UI}`, color: ENEMY_TYPES.ELITE.colors.main, align: 'right', glowBlur: 3 });
                drawTankBody(ctx, GAME_WIDTH - 40, yPos - 12, TANK_SIZE * 0.3, 'down', ENEMY_TYPES.ELITE.colors);
            }
        } else if (enemies.length > 0) {
            // 只有一種類型敵人時，顯示對應的圖示
            if (enemyTypes.normal > 0) {
                drawTankBody(ctx, GAME_WIDTH - 45, 78, TANK_SIZE * 0.5, 'down', COLORS.ENEMY_NORMAL);
            } else if (enemyTypes.tough > 0) {
                drawTankBody(ctx, GAME_WIDTH - 45, 78, TANK_SIZE * 0.5, 'down', COLORS.ENEMY_TOUGH);
            } else if (enemyTypes.elite > 0) {
                drawTankBody(ctx, GAME_WIDTH - 45, 78, TANK_SIZE * 0.5, 'down', ENEMY_TYPES.ELITE.colors);
            }
        }

        // AI狀態面板（只在有敵人時且開啟顯示時顯示）
        if (enemies.length > 0 && currentLevel > 0 && showAIStats) {
            drawAIStatsPanel(ctx);
        }
    }


    function drawAIStatsPanel(ctx) {
        const panelX = 10; // 移到左上角
        const panelY = 200; // 移到更低的位置，避免擋住生命和分數顯示
        const panelWidth = 130; // 縮小寬度
        const panelHeight = 80; // 縮小高度

        drawHUDPanel(ctx, panelX, panelY, panelWidth, panelHeight, COLORS.UI.accent);

        // 標題
        drawNeonText(ctx, 'AI狀態', panelX + 6, panelY + 15, { font: `11px ${FONT_UI}`, color: COLORS.UI.accent, glowBlur: 4 });

        // 統計敵人狀態
        const states = {};
        enemies.forEach(enemy => {
            states[enemy.aiState] = (states[enemy.aiState] || 0) + 1;
        });

        let yOffset = panelY + 30;

        // 只顯示主要狀態，使用簡短標籤
        Object.entries(states).forEach(([state, count]) => {
            let stateText;
            let color = COLORS.UI.main;

            switch (state) {
                case 'SEEKING': stateText = '尋找'; break;
                case 'RETREATING': stateText = '撤退'; color = COLORS.UI.warning; break;
                case 'AMBUSHING': stateText = '埋伏'; color = ENEMY_TYPES.ELITE.colors.main; break;
                case 'FLANKING': stateText = '包抄'; color = COLORS.ENEMY_TOUGH.main; break;
                case 'COORDINATED_ATTACK': stateText = '協攻'; color = COLORS.ENEMY_NORMAL.main; break;
                case 'ESCAPING': stateText = '逃脫'; color = COLORS.PLAYER.main; break;
                case 'MANEUVERING': stateText = '機動'; break;
                default: stateText = state.substring(0, 4); // 截斷長狀態名
            }

            drawNeonText(ctx, `${stateText}:${count}`, panelX + 6, yOffset, { font: `10px ${FONT_UI}`, color, glowBlur: 3 });
            yOffset += 13;
        });
    }

    let lastTime = 0;
    function gameLoop(timestamp) {
        if (!lastTime) lastTime = timestamp;
        const deltaTime = timestamp - lastTime;
        lastTime = timestamp;

        // Cap deltaTime to prevent huge jumps (e.g. tab switching)
        // 60FPS target = 16.6ms
        // If dt > 100ms, cap it.
        const safeDt = Math.min(deltaTime, 100);

        // Calculate TimeScale (1.0 at 60FPS)
        const timeScale = safeDt / (1000 / 60);

        try {
            update(timeScale);
            draw(safeDt);
        } catch (error) {
            console.error('遊戲主循環出錯:', error);
            // 嘗試在出錯時依然進入下一幀，或者停止循環
        }

        requestAnimationFrame(gameLoop);
    }

    // 初始化音效系統（第一次使用者互動時）
    gameContainer.addEventListener('click', function () {
        try {
            if (!audioInitialized) {
                initAudio(); // 初始化音效
            }

            if (gameState === 'MENU') {
                currentLevel = 0;
                init(currentLevel, true, true);
                setMobileMenuOpen(false);
            }
            else if (gameState === 'LEVEL_CLEAR') {
                console.log(`進入下一關: ${currentLevel} -> ${currentLevel + 1}`);
                currentLevel++;
                init(currentLevel, false, true); // 強制開始下一關
            }
            else if (gameState === 'GAME_OVER') {
                console.log('重新開始遊戲');
                currentLevel = 0;
                init(currentLevel, true, true); // 強制開始新遊戲
            }
        } catch (error) {
            console.error('點擊事件錯誤:', error);
        }
    });

    if (menuToggleBtn) {
        menuToggleBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.target.blur();
            setMobileMenuOpen(!document.body.classList.contains('mobile-menu-open'));
        });
    }
    if (menuCloseBtn) {
        menuCloseBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.target.blur();
            setMobileMenuOpen(false);
        });
    }
    if (menuBackdrop) {
        menuBackdrop.addEventListener('click', function () {
            setMobileMenuOpen(false);
        });
    }

    startBtn.addEventListener('click', function (e) {
        e.target.blur();
        if (!audioInitialized) { initAudio(); }
        if (!document.fullscreenElement) toggleFullscreen();

        pausedByMenu = false;
        if (gameState === 'MENU' || gameState === 'GAME_OVER' || gameState === 'LEVEL_CLEAR') {
            if (gameState === 'LEVEL_CLEAR') {
                currentLevel++;
                init(currentLevel, false, true);
            } else {
                currentLevel = 0;
                init(currentLevel, true, true);
            }
        } else if (gameState === 'PAUSED') {
            gameState = 'PLAYING';
            pauseBtn.textContent = '暫停遊戲';
            resumeBackgroundMusic();
        }
        setMobileMenuOpen(false);
    });

    pauseBtn.addEventListener('click', function (e) {
        e.target.blur();
        if (!audioInitialized) { initAudio(); }
        pausedByMenu = false;
        if (gameState === 'PLAYING') {
            gameState = 'PAUSED';
            pauseBtn.textContent = '繼續遊戲';
            pauseBackgroundMusic();
        }
        else if (gameState === 'PAUSED') {
            gameState = 'PLAYING';
            pauseBtn.textContent = '暫停遊戲';
            resumeBackgroundMusic();
            setMobileMenuOpen(false);
        }
    });

    endBtn.addEventListener('click', function (e) {
        e.target.blur();
        pausedByMenu = false;
        gameState = 'GAME_OVER';
        pauseBtn.textContent = '暫停遊戲';
        stopBackgroundMusic();
        setMobileMenuOpen(false);
    });

    if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', function (e) {
            e.target.blur();
            toggleFullscreen();
            if (isCompactUi()) setMobileMenuOpen(false);
        });
    }
    if (viewBtn) {
        viewBtn.addEventListener('click', function (e) {
            e.target.blur();
            toggleViewMode();
            if (isCompactUi()) setMobileMenuOpen(false);
        });
    }

    if (window.Tank3DRenderer) {
        try {
            renderer3d = new window.Tank3DRenderer({
                canvas: document.getElementById('game3dCanvas'),
                logicalWidth: GAME_WIDTH,
                logicalHeight: GAME_HEIGHT,
                tileSize: TILE_SIZE
            });
        } catch (error) {
            console.warn('3D 渲染初始化失敗，切換到 2D 相容模式:', error);
            renderer3d = null;
        }
    } else {
        console.warn('3D 模組尚未載入，切換到 2D 相容模式');
    }

    if (loadingOverlay) loadingOverlay.classList.add('hidden');
    updateFullscreenButton();
    new InputHandler();

    // 嘗試自動初始化音效
    try {
        initAudio();
    } catch (error) {
        console.log('等待使用者互動來啟動音效');
    }

    console.log('Game Script Loaded and Initialized');
    init(currentLevel, true);
    requestAnimationFrame(gameLoop);
});
