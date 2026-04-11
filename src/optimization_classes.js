    // --- 效能優化類別 ---
    class ObjectPool {
        constructor(createFn, maxSize = 100) {
            this.createFn = createFn;
            this.pool = [];
            this.maxSize = maxSize;
            this._inUse = new Set(); // 追蹤使用中的物件
        }
        get(...args) {
            const obj = this.pool.length > 0 ? this.pool.pop() : this.createFn();
            if (obj.reset) obj.reset(...args);
            this._inUse.add(obj);
            return obj;
        }
        release(obj) {
            if (this._inUse.has(obj)) {
                this._inUse.delete(obj);
                if (this.pool.length < this.maxSize) this.pool.push(obj);
            }
        }
        releaseAll() {
            for (const obj of this._inUse) {
                if (this.pool.length < this.maxSize) this.pool.push(obj);
            }
            this._inUse.clear();
        }
        get activeCount() { return this._inUse.size; }
        get poolCount() { return this.pool.length; }
    }

    class SpatialGrid {
        constructor(width, height, cellSize) {
            this.cellSize = cellSize;
            this.cols = Math.ceil(width / cellSize);
            this.rows = Math.ceil(height / cellSize);
            this.grid = new Map();
            this._keyCache = new Map(); // 快取鍵值生成
        }
        clear() { 
            this.grid.clear();
            this._keyCache.clear();
        }
        getKey(c, r) {
            const cacheKey = c * 10000 + r;
            if (this._keyCache.has(cacheKey)) return this._keyCache.get(cacheKey);
            const key = `${c},${r}`;
            this._keyCache.set(cacheKey, key);
            return key;
        }
        insert(obj) {
            const startCol = Math.max(0, Math.min(this.cols - 1, Math.floor(obj.x / this.cellSize)));
            const endCol = Math.max(0, Math.min(this.cols - 1, Math.floor((obj.x + obj.width) / this.cellSize)));
            const startRow = Math.max(0, Math.min(this.rows - 1, Math.floor(obj.y / this.cellSize)));
            const endRow = Math.max(0, Math.min(this.rows - 1, Math.floor((obj.y + obj.height) / this.cellSize)));
            for (let c = startCol; c <= endCol; c++) {
                for (let r = startRow; r <= endRow; r++) {
                    const key = this.getKey(c, r);
                    let cell = this.grid.get(key);
                    if (!cell) {
                        cell = [];
                        this.grid.set(key, cell);
                    }
                    cell.push(obj);
                }
            }
        }
        retrieve(obj) {
            const startCol = Math.max(0, Math.min(this.cols - 1, Math.floor(obj.x / this.cellSize)));
            const endCol = Math.max(0, Math.min(this.cols - 1, Math.floor((obj.x + obj.width) / this.cellSize)));
            const startRow = Math.max(0, Math.min(this.rows - 1, Math.floor(obj.y / this.cellSize)));
            const endRow = Math.max(0, Math.min(this.rows - 1, Math.floor((obj.y + obj.height) / this.cellSize)));
            const candidates = [];
            const seen = new Set(); // 使用 Set 避免重複
            for (let c = startCol; c <= endCol; c++) {
                for (let r = startRow; r <= endRow; r++) {
                    const key = this.getKey(c, r);
                    const cellObjects = this.grid.get(key);
                    if (cellObjects) {
                        for (const neighbor of cellObjects) {
                            if (neighbor !== obj && !seen.has(neighbor)) {
                                seen.add(neighbor);
                                candidates.push(neighbor);
                            }
                        }
                    }
                }
            }
            return candidates;
        }
        queryRect(x, y, width, height) {
            const startCol = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cellSize)));
            const endCol = Math.max(0, Math.min(this.cols - 1, Math.floor((x + width) / this.cellSize)));
            const startRow = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cellSize)));
            const endRow = Math.max(0, Math.min(this.rows - 1, Math.floor((y + height) / this.cellSize)));
            const results = [];
            const seen = new Set();
            for (let c = startCol; c <= endCol; c++) {
                for (let r = startRow; r <= endRow; r++) {
                    const key = this.getKey(c, r);
                    const cellObjects = this.grid.get(key);
                    if (cellObjects) {
                        for (const obj of cellObjects) {
                            if (!seen.has(obj)) {
                                seen.add(obj);
                                results.push(obj);
                            }
                        }
                    }
                }
            }
            return results;
        }
    }

    // --- 快取管理器 ---
    class CacheManager {
        constructor(maxSize = 1000) {
            this.cache = new Map();
            this.maxSize = maxSize;
            this.accessOrder = [];
        }
        get(key) {
            const item = this.cache.get(key);
            if (item) {
                // 更新訪問順序
                const idx = this.accessOrder.indexOf(key);
                if (idx > -1) {
                    this.accessOrder.splice(idx, 1);
                    this.accessOrder.push(key);
                }
                return item.value;
            }
            return null;
        }
        set(key, value) {
            if (this.cache.has(key)) {
                this.cache.get(key).value = value;
                const idx = this.accessOrder.indexOf(key);
                if (idx > -1) {
                    this.accessOrder.splice(idx, 1);
                    this.accessOrder.push(key);
                }
            } else {
                if (this.cache.size >= this.maxSize) {
                    // LRU 淘汰
                    const oldestKey = this.accessOrder.shift();
                    if (oldestKey) this.cache.delete(oldestKey);
                }
                this.cache.set(key, value);
                this.accessOrder.push(key);
            }
        }
        clear() {
            this.cache.clear();
            this.accessOrder = [];
        }
    }

    // --- 效能監控器 ---
    class PerformanceMonitor {
        constructor() {
            this.frames = [];
            this.lastTime = performance.now();
            this.frameCount = 0;
            this.metrics = {
                fps: 0,
                frameTime: 0,
                updateTime: 0,
                drawTime: 0,
                collisionChecks: 0,
                objectCount: 0
            };
        }
        beginFrame() {
            this.frameStart = performance.now();
        }
        markUpdate() {
            this.updateStart = performance.now();
        }
        markDraw() {
            this.drawStart = performance.now();
            this.metrics.updateTime = this.drawStart - this.updateStart;
        }
        endFrame() {
            const now = performance.now();
            this.metrics.drawTime = now - this.drawStart;
            this.metrics.frameTime = now - this.frameStart;
            
            this.frameCount++;
            if (now - this.lastTime >= 1000) {
                this.metrics.fps = Math.round(this.frameCount * 1000 / (now - this.lastTime));
                this.frameCount = 0;
                this.lastTime = now;
            }
        }
        recordCollision() {
            this.metrics.collisionChecks++;
        }
        resetCollisionCounter() {
            this.metrics.collisionChecks = 0;
        }
        setObjectCount(count) {
            this.metrics.objectCount = count;
        }
    }
