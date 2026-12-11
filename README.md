# 匯率計算機

匯率計算機是以新臺幣為主的匯率換算工具，可以把新臺幣換算成人民幣、美元、日圓與歐元，也能反過來把外幣換回新臺幣。網頁版與 Android App 共用同一份程式碼，沒有廣告、不追蹤、不收集任何個人資料，以 MIT 授權開放原始碼。

- 網頁版：<https://ivantw829.github.io/exchange-rate-calculator/>
- 專案介紹：<https://ivantw829.github.io/exchange-rate-calculator/about/>
- Android APK 下載：[GitHub Releases](https://github.com/ivantw829/exchange-rate-calculator/releases/latest)

<p>
  <img src="docs/screenshots/light.png" width="260" alt="淺色模式主畫面，輸入 1,000 新臺幣，下方列出美元、日圓、人民幣、歐元的換算結果與計算鍵盤">
  <img src="docs/screenshots/dark.png" width="260" alt="深色模式主畫面">
  <img src="docs/screenshots/detail.png" width="260" alt="美元詳情面板，顯示單位匯率與近 30 日走勢圖">
</p>

## 功能

- 雙向換算：點任何一種貨幣，就改用該貨幣輸入，新臺幣與其他外幣會即時重算，「對調」按鈕可以在新臺幣與上次使用的外幣之間切換。
- 內建計算鍵盤，可以直接輸入算式，例如 `1200×3`，也支援實體鍵盤與貼上金額。
- 常用金額一鍵帶入，貨幣順序可以自訂，App 會記住上次輸入的金額與幣別。
- 每種貨幣都有詳情面板，顯示單位匯率、近 30 日走勢圖與每日數據表，換算結果可以一鍵複製。
- 離線時會顯示上次取得的匯率並標示資料時間，網頁版也能安裝成 PWA。
- 淺色、深色兩種主題，預設跟隨系統設定；色系可以在石墨灰（預設）、藍、紫、玫瑰、琥珀之間切換。
- Android 版開啟時會到 GitHub 檢查新版本，有新版時在畫面上方提醒並提供 APK 下載連結，也可以在設定裡手動檢查或關閉這項功能。

## 無障礙設計

介面以 WCAG 2.2 AA 為目標設計，每次修改都會用 axe-core 自動檢測淺色、深色主題、每一種色系與各個面板。

- 螢幕閱讀器（TalkBack、VoiceOver）會念出完整的換算結果，計算鍵盤的運算子念成「加、減、乘、除」，輸入停頓後才播報結果，不會每按一鍵就打斷。
- 所有功能都能只用鍵盤操作，焦點框清楚，面板可以用 Esc 關閉，關閉後焦點會回到原本的位置。
- 文字對比至少 4.5:1，漲跌除了顏色之外也用 ▲▼ 與文字標示，觸控目標至少 48 dp。
- App 跟隨 Android 系統的字型大小設定，網頁放大到 200% 也不需要水平捲動。
- 可以關閉動畫，也支援系統的「減少動態效果」設定與 Windows 高對比模式。
- 設定中可以改用手機內建的數字鍵盤，隱藏計算鍵盤。

## 匯率資料來源

換算使用國際中間價，主要來源是 [ExchangeRate-API](https://www.exchangerate-api.com/) 的免金鑰端點（open.er-api.com），連不上時改用 [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api)，近 30 日走勢也來自後者。這兩個來源大約每天更新一次，畫面上會標示資料時間。

中間價是銀行買入價與賣出價的中間值，實際到銀行換匯時會有價差，金額請以銀行牌告為準。臺灣銀行的牌告網頁有防機器人驗證，官方開放資料也沒有提供即時牌告，所以 App 不直接抓取臺銀資料，改在畫面上提供[臺灣銀行牌告匯率](https://rate.bot.com.tw/xrt?Lang=zh-TW)的連結。

## 隱私

App 沒有任何廣告、分析或追蹤程式，設定與快取只儲存在你的裝置上，只會連線到上述兩個匯率來源。Android 版另外會連到 GitHub API（api.github.com）檢查新版本，最多每 12 小時一次，不會傳送任何個人資料，可以在設定中關閉。Android 版只要求網路與震動（按鍵回饋）兩項權限，兩者都不需要另外授權。

## 開發

需要 Node.js 24 以上。

```bash
npm install
npm run dev        # 開發伺服器
npm test           # 單元測試
npm run test:e2e   # 端對端與無障礙測試（Playwright + axe-core）
npm run build      # 建置網頁版到 dist/
```

### 打包 Android APK

需要 JDK 21 與 Android SDK。

```bash
npm run android:sync                     # 建置網頁並同步到 android/
cd android && ./gradlew assembleRelease  # 產生 android/app/build/outputs/apk/release/app-release.apk
```

發行版簽章優先讀取 `android/keystore.properties`，找不到時改讀環境變數。`keystore.properties` 的格式如下，這個檔案與金鑰檔都已列在 `.gitignore`，不會被提交：

```properties
storeFile=/絕對路徑/release.jks
storePassword=...
keyAlias=release
keyPassword=...
```

沒有設定簽章時，`assembleRelease` 會產生未簽章的 APK，開發測試可以改用 `./gradlew assembleDebug`。

### 自動化流程

- `ci.yml`：每次推送與 Pull Request 都會跑型別檢查、單元測試、端對端與無障礙測試。
- `deploy-pages.yml`：推送到 `main` 時部署網頁版到 GitHub Pages。
- `android-release.yml`：推送 `v*` 標籤（例如 `v1.0.1`）時建置已簽章的 APK，並附加到 GitHub Release。需要在倉庫的 Secrets 設定 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS` 與 `ANDROID_KEY_PASSWORD`。

發新版時，先修改 `package.json` 的 `version`，Android 的 versionName 與 versionCode 會自動跟著更新。推送對應的 `v*` 標籤後，已安裝的 App 會在下次開啟時偵測到 GitHub Release 上的新版本並提醒使用者更新。

## 贊助

這個 App 免費、沒有廣告。如果它幫上了你的忙，歡迎[贊助作者](https://me.asdtw.org/sponsor)，支持持續維護。

## 授權

[MIT](LICENSE)
