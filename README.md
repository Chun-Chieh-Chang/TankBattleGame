# 坦克大戰 3D (Tank Battle Game)

一個基於 Three.js 3D 渲染、HTML5 Canvas HUD 與 Web Audio 多層合成音效開發的響應式坦克大戰遊戲。

## 專案結構 (MECE)

* **`index.html`**：遊戲入口頁面與 Three.js import map
* **`css/style.css`**：響應式介面、行動端可收合選單與虛擬搖桿樣式
* **`src/`**：核心邏輯、3D 渲染與關卡資料
  * `src/game.js`：遊戲主循環、四向履帶運動學、AI、道具與多層合成音效引擎
  * `src/game3d.js`：Three.js 3D 戰場、PMREM 環境光照、法線貼圖、Bloom 後處理與第一／鳥瞰視角切換
  * `src/levels.js`：10 個關卡地圖配置
  * `src/optimization_classes.js`：物件池（`ObjectPool`）與空間網格（`SpatialGrid`）
* **`.github/workflows/deploy.yml`**：GitHub Actions 自動部署至 GitHub Pages
* **`DEV_LOG.md`**：開發日誌、根因分析（RCA）與驗證紀錄

## 操作方式

### 電腦版 (Desktop)
* **移動**：`WASD` 或 `方向鍵`（最新按鍵優先，純四向履帶行駛＋順向預轉向對齊）
* **射擊**：`空白鍵 (Space)`
* **切換第一視角／鳥瞰視角**：`V`
* **切換全螢幕**：`F`
* **AI 狀態面板開關**：`I`
* **進入下一關／重新開始**：`Enter`

### 手機版 (Mobile / Touch)
* **左下角虛擬搖桿**：360° 拇指滑動映射四向履帶控制，支援與射擊鍵多點觸控並用
* **右下角射擊鍵**：按住可連續開火
* **右上角 `☰` 選單鈕**：開啟／關閉控制選單（開始、暫停、結束、全螢幕、第一視角），遊戲中預設隱藏以最大化戰場視野

## 本地執行

本專案使用 ES Modules 與 import map，需透過本地 HTTP 伺服器開啟：

```bash
python -m http.server 4173
```

開啟 `http://127.0.0.1:4173` 即可遊玩。
