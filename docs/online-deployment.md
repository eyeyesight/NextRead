# NextRead：網頁版與 GROBID 本機版

同一個 repository 維護兩個入口。一般使用開啟 [GitHub Pages 網頁版](https://eyeyesight.github.io/NextRead/)；需要較完整的 PDF 參考文獻抽取時，使用 [GROBID 本機版安裝指引](../README.md#grobid-local)。

| 項目 | 網頁版（`web/`） | 本機版（`app.py`） |
| --- | --- | --- |
| 介面 | React，瀏覽器直接使用 | Streamlit，本機啟動 |
| 部署 | GitHub Pages 靜態檔案 | Python 環境；GROBID 另用 Docker |
| 登入 | 無 | 無 |
| API Key | 使用者自行輸入，只留在頁面記憶體 | 使用者設定本機 `.env` |
| DOI／標題 | Crossref；歧義時要求 DOI | Crossref |
| PDF | PDF.js，基本編號式參考文獻解析 | 基本文字解析或 GROBID |
| GROBID | 無；提供本機版連結 | Docker 容器或自訂 GROBID URL |
| API 快取 | 單次分析記憶體，不跨使用者或重新整理保存 | SQLite，有有效期限 |
| SJR | 可選擇自己的官方 CSV，在瀏覽器比對 | 管理本機 CSV |
| 匯出 | CSV、JSON 完整清單 | CSV、JSON |
| 語言 | 繁體中文介面 | 繁體中文／英文 |

## 網頁版資料處理

- 不需要 Streamlit Community Cloud 帳號，也沒有分析後端、代理伺服器或跨使用者共用 Key。
- OpenAlex 與 Semantic Scholar Key 由使用者輸入。預設可以嘗試公開額度，但不保證服務成功或資料完整。Key 只用於該使用者的請求。
- Key 不寫入 GitHub、建置環境變數、網址、Cookie、localStorage、sessionStorage、IndexedDB、匯出檔或程式日誌；重新整理會清除。瀏覽器與其外掛仍能看到使用者自己輸入的內容。
- OpenAlex 使用 `Authorization: Bearer`，Semantic Scholar 使用 `x-api-key`。兩者只傳至各自固定的 API 網域；不接受自訂 API URL，不跟隨 API 轉址。Crossref 請求不帶這些 Key。
- PDF 與 SJR CSV 在瀏覽器處理，不上傳。DOI、標題、抽出的書目資訊會傳給已啟用的資料服務；Crossref 原始論文查詢不受逐筆辨識選項控制。
- 完成的分析結果暫存在目前分頁的 sessionStorage，重新整理後會恢復；Key、PDF／SJR 檔案選擇與原始 API 快取會清除。只保存書目、分數、來源狀態與結果統計，不保存表單、Key 或檔案內容。
- 「清除結果」可移除畫面與暫存清單。下一次分析成功時取代舊結果；修改輸入、分析失敗或取消均保留上次完成的清單。一般關閉分頁後暫存結束，但瀏覽器的還原分頁功能可能一併還原 sessionStorage。若瀏覽器禁止儲存或容量不足，會提示先下載結果。
- 沒有分析追蹤或第三方 CDN 腳本。正式建置加入雜湊 CSP 與腳本完整性檢查；API 外連限於三個服務網域。GitHub Pages 無法由此 repo 自訂 HTTP 回應標頭，因此無法提供需要回應標頭的 `frame-ancestors` 等政策；目前未啟用 Trusted Types，以保留 PDF.js Worker 相容性。

## 功能範圍與差異

網頁版上限為 20 MB／150 頁 PDF，以及每次 300 筆參考文獻。提供進度與取消。PDF.js 只在使用 PDF 時載入；不提供 OCR。基本解析需要能辨識的英文 References 類標題與至少 10 筆連續編號參考文獻；雙欄、特殊排版與非編號清單可能失敗，應改用 GROBID。

原始論文 PDF 的 DOI 候選須經 Crossref 標題核對。網頁版的 PDF 標題核對採較保守的標準化文字包含比對，可能拒絕本機版模糊比對可接受的文件。未確認 PDF 身分時，不會把其文獻與另一篇論文混在一起。Crossref 清單與 PDF DOI 比對只是局部線索，不代表清單完整一致。

六個閱讀計分維度、權重、缺值處理與 Local PageRank 對齊 Python 版；`scripts/generate_web_fixtures.py` 由 Python 產生固定回歸資料，網頁測試核對數值與排序。這證明計分一致，**不代表不同 PDF 引擎及查詢方式會取得完全相同的輸入資料**。

Semantic Scholar 網頁版使用逐筆 GET，避免批次 POST 的瀏覽器 CORS 限制。原始論文以已核對的 DOI 查詢；缺少 DOI 時不做本機版的作者／標題候選比對。缺少原始論文向量或引用邊時，相關維度排除計分；保留其他服務已取得資料。401／403／持續 429 或連線失敗會停止該服務本次後續查詢，避免反覆消耗額度。

## 開發與測試

網頁視覺規範見 [`web/DESIGN.md`](../web/DESIGN.md)。介面採本機版的白底、灰色表面與紅色操作重點，單頁版面不設側欄；本機版安裝指引位於上方操作列，支援手機版、深淺色切換、可展開的資料服務設定，以及每頁 25 筆的文獻清單；匯出仍包含全部結果。主題只影響目前頁面，不另存 API Key。

PDF 使用 PDF.js 的相容版本，避免依賴尚未普遍支援的陣列編碼 API。解析器與 Worker 都只在選擇 PDF 時載入。`web/tests/pdf.test.js` 使用專門製作的虛構 PDF 驗證實際文字抽取、編號書目切分、檔案限制與取消。

需要 Node.js 22.13 以上（建議 24）；網站使用者不需要 Node.js。

```powershell
cd web
npm ci
npm run dev
```

預覽正式建置：

```powershell
npm test
npm run build
npm run preview
```

建置路徑為 `/NextRead/`。若 fork 到其他名稱的 repository，須同步修改 `web/vite.config.js`、`web/scripts/secure-build.mjs` 的 base 路徑及介面中的 repository 連結。

在 repository 根目錄執行 Python 驗證：

```powershell
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
.\.venv\Scripts\python.exe -m scripts.generate_web_fixtures --check
```

計分規則改動時，先執行 `python -m scripts.generate_web_fixtures` 更新基準，再調整 JS 實作並核對差異；不要只為了讓測試通過而更改預期結果。

## GitHub Pages 發布

1. Repository → Settings → Pages → Source 選 **GitHub Actions**。
2. `.github/workflows/pages.yml` 在 PR 執行測試與建置，只有 main 推送或手動執行才發布。
3. 工作流程先執行 Python 測試、計分基準檢查、網頁測試與正式建置，再發布 **僅 `web/dist/`**。
4. 部署不需要任何學術 API Key 或 GitHub repository secret。請勿將本機 `.env`、PDF、SJR CSV、資料庫或 `local-only/` 加入 artifact。
5. 發布後，以實際網站核對搜尋、取消、PDF、重新整理保留結果／清除 Key 與檔案選擇，以及匯出。API 的 CORS／額度可能改變，應保留清楚的失敗提示。

## 查證紀錄

2026-12-09 以無私人 Key 請求檢查：Crossref 與 OpenAlex GET 回應允許跨來源；Semantic Scholar paper GET 預檢允許 `x-api-key`，batch 預檢只列出 GET／OPTIONS，因此網頁版不用 batch POST。這是當次服務回應，不是永久保證。

參考：[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)、[OpenAlex 認證與使用者自備 Key](https://help.openalex.org/api/authentication/)、[Semantic Scholar API](https://api.semanticscholar.org/api-docs/)、[PDF.js](https://mozilla.github.io/pdf.js/)。
