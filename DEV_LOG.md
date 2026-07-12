# DEV_LOG - TankBattleGame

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
