// --- 效能優化類別 ---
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
}
