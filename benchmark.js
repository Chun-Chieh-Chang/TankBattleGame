// --- 性能測試腳本 ---
// 用於在 git push 之前測試優化效果

// --- 效能優化類別 (從 src/optimization_classes.js 複製) ---
class ObjectPool {
    constructor(createFn, maxSize = 100) {
        this.createFn = createFn;
        this.pool = [];
        this.maxSize = maxSize;
        this._inUse = new Set();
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
        this._keyCache = new Map();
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
        const seen = new Set();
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

class CacheManager {
    constructor(maxSize = 1000) {
        this.cache = new Map();
        this.maxSize = maxSize;
        this.accessOrder = [];
    }
    get(key) {
        const item = this.cache.get(key);
        if (item !== undefined) {
            const idx = this.accessOrder.indexOf(key);
            if (idx > -1) {
                this.accessOrder.splice(idx, 1);
                this.accessOrder.push(key);
            }
            return item;
        }
        return null;
    }
    set(key, value) {
        if (this.cache.has(key)) {
            this.cache.set(key, value);
            const idx = this.accessOrder.indexOf(key);
            if (idx > -1) {
                this.accessOrder.splice(idx, 1);
                this.accessOrder.push(key);
            }
        } else {
            if (this.cache.size >= this.maxSize) {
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

// --- 性能測試類 ---
class PerformanceTest {
    constructor() {
        this.results = [];
        this.passed = true;
    }

    log(message, type = 'info') {
        const prefix = type === 'pass' ? '✓' : type === 'fail' ? '✗' : '•';
        console.log(`${prefix} ${message}`);
    }

    assert(condition, message) {
        if (condition) {
            this.log(message, 'pass');
        } else {
            this.log(message, 'fail');
            this.passed = false;
        }
    }

    // 測試 ObjectPool
    testObjectPool() {
        this.log('=== 測試 ObjectPool ===');
        
        let createCount = 0;
        const pool = new ObjectPool(() => {
            createCount++;
            return { 
                id: createCount, 
                reset: function(val) { this.value = val; },
                value: 0 
            };
        }, 5);

        // 測試物件獲取
        const obj1 = pool.get(10);
        const obj2 = pool.get(20);
        this.assert(obj1.value === 10, 'obj1 正確初始化');
        this.assert(obj2.value === 20, 'obj2 正確初始化');
        this.assert(createCount === 2, '初始創建 2 個物件');

        // 測試物件重用
        pool.release(obj1);
        const obj3 = pool.get(30);
        this.assert(obj3 === obj1, '物件被重用');
        this.assert(obj3.value === 30, '重用的物件正確重置');
        this.assert(createCount === 2, '沒有創建新物件');

        // 測試 activeCount 和 poolCount
        this.assert(pool.activeCount === 2, 'activeCount 正確');
        this.assert(pool.poolCount === 0, 'poolCount 正確 (初始為 0)');

        // 測試 releaseAll
        pool.releaseAll();
        this.assert(pool.activeCount === 0, 'releaseAll 後 activeCount 為 0');
        
        this.log('ObjectPool 測試完成\n');
    }

    // 測試 SpatialGrid
    testSpatialGrid() {
        this.log('=== 測試 SpatialGrid ===');
        
        const grid = new SpatialGrid(800, 600, 50);
        
        // 插入測試物件
        const objects = [
            { x: 100, y: 100, width: 20, height: 20, id: 1 },
            { x: 110, y: 100, width: 20, height: 20, id: 2 },
            { x: 500, y: 400, width: 20, height: 20, id: 3 },
        ];
        
        objects.forEach(obj => grid.insert(obj));
        
        // 測試 retrieve
        const candidates = grid.retrieve(objects[0]);
        this.assert(candidates.length >= 1, 'retrieve 返回鄰近物件');
        this.assert(candidates.some(o => o.id === 2), '找到相鄰的物件 2');
        this.assert(!candidates.some(o => o.id === 3), '未找到遠處的物件 3');
        
        // 測試 queryRect
        const rectResults = grid.queryRect(90, 90, 50, 50);
        this.assert(rectResults.length >= 2, 'queryRect 返回區域內物件');
        
        // 測試邊界檢查
        const edgeObj = { x: -100, y: -100, width: 20, height: 20, id: 4 };
        try {
            grid.insert(edgeObj);
            this.log('邊界檢查正常處理', 'pass');
        } catch (e) {
            this.log(`邊界檢查失敗：${e.message}`, 'fail');
        }
        
        this.log('SpatialGrid 測試完成\n');
    }

    // 測試 CacheManager
    testCacheManager() {
        this.log('=== 測試 CacheManager ===');
        
        const cache = new CacheManager(3);
        
        // 測試基本功能
        cache.set('a', 1);
        cache.set('b', 2);
        cache.set('c', 3);
        
        this.assert(cache.get('a') === 1, '取得值 a');
        this.assert(cache.get('b') === 2, '取得值 b');
        
        // 測試 LRU 淘汰
        cache.get('a'); // 訪問 a，讓它變成最近使用
        cache.set('d', 4); // 應該淘汰 'b' (最久未使用)
        this.assert(cache.get('a') === 1, 'a 仍然存在 (因為有訪問過)');
        this.assert(cache.get('b') === null, 'b 被淘汰');
        this.assert(cache.get('d') === 4, 'd 存在');
        
        // 測試訪問順序更新
        cache.get('c'); // 訪問 c (因為 b 已被淘汰，現在最舊的是 c)
        cache.set('e', 5); // 應該淘汰 'a' (現在最久未使用)
        this.assert(cache.get('a') === null, 'a 被淘汰');
        this.assert(cache.get('c') === 3, 'c 仍然存在');
        
        this.log('CacheManager 測試完成\n');
    }

    // 測試 PerformanceMonitor
    testPerformanceMonitor() {
        this.log('=== 測試 PerformanceMonitor ===');
        
        const monitor = new PerformanceMonitor();
        
        // 模擬一幀
        monitor.beginFrame();
        monitor.markUpdate();
        // 模擬 update 工作
        for (let i = 0; i < 1000; i++) {}
        monitor.markDraw();
        // 模擬 draw 工作
        for (let i = 0; i < 1000; i++) {}
        monitor.recordCollision();
        monitor.recordCollision();
        monitor.endFrame();
        
        this.assert(monitor.metrics.updateTime >= 0, 'updateTime 記錄正確');
        this.assert(monitor.metrics.drawTime >= 0, 'drawTime 記錄正確');
        this.assert(monitor.metrics.collisionChecks === 2, 'collisionChecks 記錄正確');
        
        this.log('PerformanceMonitor 測試完成\n');
    }

    // 性能基準測試
    runBenchmark() {
        this.log('=== 性能基準測試 ===');
        
        // ObjectPool 性能
        const pool = new ObjectPool(() => ({ x: 0, y: 0 }), 1000);
        const startPool = performance.now();
        for (let i = 0; i < 10000; i++) {
            const obj = pool.get();
            pool.release(obj);
        }
        const poolTime = performance.now() - startPool;
        this.log(`ObjectPool 10000 次操作：${poolTime.toFixed(2)}ms`);
        this.assert(poolTime < 100, `ObjectPool 性能良好 (${poolTime.toFixed(2)}ms < 100ms)`);
        
        // SpatialGrid 性能
        const grid = new SpatialGrid(2000, 2000, 50);
        const objects = [];
        for (let i = 0; i < 500; i++) {
            objects.push({
                x: Math.random() * 1900,
                y: Math.random() * 1900,
                width: 30,
                height: 30
            });
            grid.insert(objects[i]);
        }
        
        const startGrid = performance.now();
        for (let i = 0; i < 1000; i++) {
            grid.retrieve(objects[Math.floor(Math.random() * objects.length)]);
        }
        const gridTime = performance.now() - startGrid;
        this.log(`SpatialGrid 1000 次查詢：${gridTime.toFixed(2)}ms`);
        this.assert(gridTime < 200, `SpatialGrid 性能良好 (${gridTime.toFixed(2)}ms < 200ms)`);
        
        // CacheManager 性能
        const cache = new CacheManager(1000);
        const startCache = performance.now();
        for (let i = 0; i < 10000; i++) {
            cache.set(`key${i % 500}`, i);
            cache.get(`key${i % 500}`);
        }
        const cacheTime = performance.now() - startCache;
        this.log(`CacheManager 10000 次操作：${cacheTime.toFixed(2)}ms`);
        this.assert(cacheTime < 100, `CacheManager 性能良好 (${cacheTime.toFixed(2)}ms < 100ms)`);
        
        this.log('性能基準測試完成\n');
    }

    runAll() {
        console.log('\n========================================');
        console.log('開始運行性能測試');
        console.log('========================================\n');
        
        this.testObjectPool();
        this.testSpatialGrid();
        this.testCacheManager();
        this.testPerformanceMonitor();
        this.runBenchmark();
        
        console.log('========================================');
        if (this.passed) {
            console.log('✓ 所有測試通過！可以安全推送');
        } else {
            console.log('✗ 部分測試失敗，請檢查代碼');
        }
        console.log('========================================\n');
        
        return this.passed;
    }
}

// 執行測試
const test = new PerformanceTest();
const allPassed = test.runAll();

// 如果測試失敗，退出時返回錯誤代碼
if (!allPassed && typeof process !== 'undefined') {
    process.exit(1);
}
