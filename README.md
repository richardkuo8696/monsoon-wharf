# 季風碼頭

以十九世紀馬尼拉灣為舞台的原創 3D 港口航運遊戲。搶船位、買股票、對付海盜，看誰最會做買賣。

**[馬上玩](https://richardkuo8696.github.io/monsoon-wharf/)**

![遊戲畫面](docs/screenshot.jpg)

## 特色

- 2 到 6 人，可以連線、同機輪流或跟電腦玩，連線時可以語音聊天。
- 六支貨物股票，各有漲跌和股息個性，船進港就漲、沒趕上就跌。
- 海盜會在海灣移動，被攔下時選擇付保護費或迎戰。
- 合股、產業、借錢、夜潮和商會委託，讓你在穩賺和冒險之間選擇。
- 新手提示、軍師建議，以及不含投資的「入門」玩法。
- 小百科介紹馬尼拉的地點、船隻、貨物和點心，資料來源在 [docs/sources.md](docs/sources.md)。

## 連線方式

房主開房間後，把網址或 5 碼房號傳給朋友。遊戲用 PeerJS 直接連線，由房主的瀏覽器當裁判，房主要保持網頁開著。邀請網址是 `https://richardkuo8696.github.io/monsoon-wharf/#房號`。

## 開發

```sh
npm start   # http://localhost:8080
npm test
```

不需要建置步驟，推送到 `main` 就會更新 GitHub Pages。

| 檔案 | 內容 |
| --- | --- |
| `js/data.js` | 船、貨物、天氣、產業等所有數值 |
| `js/engine.js` | 規則 |
| `js/bot.js` | 電腦對手與軍師建議 |
| `js/room.js`、`js/session.js` | 房間與連線 |
| `js/scene.js` | 3D 海灣 |
| `js/main.js` | 畫面與操作 |

程式以 MIT 授權。
