# DEV_LOG - TankBattleGame

## 2026-12-01: 3D 全戰場視角與移動漂移修正

### 問題根因

- 近距離跟隨鏡頭只能覆蓋玩家周邊，玩家後方敵人可能落在視野外。
- 戰車網格使用位置與轉向插值，畫面落後邏輯位置，轉彎時產生側滑與路徑漂移。
- 震屏偏移直接累加到鏡頭位置，結束後可能留下永久偏移。

### 執行的變更

- 在 `src/game3d.js` 建立固定全戰場鏡頭，移除玩家跟隨與選單環繞。
- 新增 `fitCameraToArena()`，以戰場角點投影二分搜尋調整鏡頭距離，並依視窗比例重新取景。
- 擴大鏡頭遠平面，依鏡頭距離動態調整霧濃度。
- 戰車網格直接同步邏輯座標與方向，移除位置和轉向插值。
- 震屏改由固定基準位置加上單帧偏移，避免偏移累積。

### 驗證結果

- 375×812、390×844、768×1024、3840×2160 皆可見全部 2 個初始敵人。
- 世界軸投影恢復水平／垂直；位置誤差與轉向誤差皆為 0。
- 震屏結束後殘留鏡頭偏移為 0。
- 4K 暖機渲染／更新量測約 5.8–10.2 ms。
- JavaScript 語法檢查、差異檢查與最終重新載入測試通過，控制台 0 錯誤。
- 建立 `handoff.md` 記錄目前架構、驗證結果與接手注意事項。

## 2026-07-12: 專案優化與清理

### 執行的變更

#### 1. 程式碼清理
- **移除重複函數**：刪除 `game.js` 第215行未使用的 `drawTankBody` 獨立函數（已被 `Tank.drawTankBody` 方法取代）
- **移除重複定義**：刪除 `game.js` 中重複的 `initAudio` 函數定義（保留第一處）
- **修復音效引用**：將 `game.js` 第2723行不存在的 `'MetalHit'` 音效改為 `'EXPLOSION'`
- **修正錯字**：修正三處「降勺」→「降至」（`game.js` 第80、520、801行）

#### 2. 檔案結構優化
- **簡化 .gitignore**：移除不相關的壓縮格式（`.rpm`, `.deb`, `.Z` 等）和 markdown code block 包圍
- 保留必要項目：node_modules, dist/, build/, Python cache, .env, IDE files, OS files, coverage

#### 3. 檔案結構（MECE）
```
TankBattleGame/
├── index.html          # 遊戲入口文件
├── README.md           # 專案說明
├── benchmark.js        # 效能測試腳本
├── .gitignore          # Git 忽略規則
├── css/
│   └── style.css       # 遊戲樣式表
├── src/
│   ├── game.js         # 遊戲主引擎與邏輯
│   ├── levels.js       # 關卡數據與佈局
│   └── optimization_classes.js  # 物件池、空間網格、快取管理器
├── assets/             # 遊戲資源（预留擴充）
└── .github/
    └── workflows/
        └── deploy.yml  # GitHub Actions 自動部署
```

### 待辦事項
- [ ] 減少冗餘 console.log（保留 error/warn）
- [ ] 新增單元測試
- [ ] 優化大檔案分割（game.js 超過3000行）
