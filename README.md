# Pinball Line（夜市彈珠台）

極簡懷舊夜市彈珠台小遊戲（極簡懷舊小遊戲系列 `#16`）。

## 特色
- 右側彈簧蓄力軌道（支援空白鍵 / 向下鍵 / 觸控長按蓄力）＋ 7 排幾何釘陣物理碰撞
- 10 顆彈珠回合制、7 個槽位（50–500 分）與相鄰三燈賓果 `+500` 獎勵
- GEO（極簡幾何）與 LCD（單色掌機）雙主題一鍵切換
- Web Audio 合成撞釘、落槽與賓果音效（可靜音、`pagehide` 自動釋放）
- 支援 18 種語言、PWA 安裝、與單檔離線 `offline.html` 下載

## 本機開發與驗證
```bash
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/state-test.mjs
node tools/verify.mjs
```

## 授權
MIT License © 2026 TaiOne
