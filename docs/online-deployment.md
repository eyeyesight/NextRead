# NextRead 線上試用版

線上入口為 `online.py`；本機入口仍為 `app.py`。兩者共用分析與排序程式。

## 從 GitHub 部署到 Streamlit Community Cloud

1. 登入 <https://share.streamlit.io/>，授權存取 `eyeyesight/NextRead`。
2. 建立 app，選擇此 repository，以及含有線上版程式的 branch。
3. Main file path 填入 `online.py`，Python 選擇 **3.11**。
4. 如有 API Key，在 Advanced settings → Secrets 填入 `.streamlit/secrets.toml.example` 的欄位與自己的值。不填也可啟動，但外部服務的額度與授權可能限制分析。
5. 按 Deploy，等 app 啟動後，確認 DOI／標題查詢與 CSV／JSON 匯出。公開分享前，在平台確認 app 的存取權限。

GitHub 保存原始碼；Streamlit 執行 Python 後端。GitHub Pages 無法直接執行此 app。推送到部署所選的 branch 後，平台會更新 app。

## 線上版行為

- 保留 DOI／標題查詢、基本 PDF 解析、資料服務選擇、排序與匯出。
- 不提供 GROBID、本機 Docker 檢查、訪客更新 SJR、訪客略過快取。
- PDF 最多 20 MB、150 頁；拒絕加密、空白或無效 PDF。基本解析器不支援所有參考文獻格式，也不提供 OCR。
- 每份清單最多 300 筆參考文獻。超過時顯示提示，不截斷清單後產生可能誤導的排序。
- 每個伺服器程序同時只允許一份分析；忙碌時請稍後重試。同一瀏覽器工作階段的分析開始時間至少相隔 30 秒。這是試用版的負載限制，不是跨程序排程或防濫用機制。
- 外部 HTTP 請求沿用現有逾時與重試機制；尚無整份分析的強制取消或總執行時間上限。適合小規模試用；大量公開流量須另設工作佇列與服務層額度控制。
- 結果保存在各使用者的 Streamlit session；API 回應快取由伺服器共用，不會將其他人的結果列在介面上。
- PDF 會上傳到伺服器。分析所建立的磁碟暫存檔在成功或失敗後刪除；Streamlit 上傳元件會在 session 中保留檔案。請用元件的移除按鈕清除不再需要的 PDF。
- 查詢書目內容會送至啟用的外部服務。API 回應可寫入 SQLite；伺服器日誌可能記錄原始論文 DOI／標題及錯誤。

## 設定、資料與維運

`online.py` 強制啟用 `NEXTREAD_HOSTED=1`，避免部署時忘記關閉管理功能。若自行架設，也可設定此環境變數後執行 `app.py`。

`NEXTREAD_CACHE_PATH` 可指定快取路徑，預設 `data/cache.db`。Community Cloud 的本機檔案不可作為永久儲存保證；重建後快取遺失只會增加後續 API 查詢，不會影響程式啟動。多副本部署須改用共用資料庫及跨程序工作限制。

SJR CSV 不隨 GitHub 發布。預設線上版缺少 SJR 時會排除相關分數並說明。若需提供，由管理者在有適當使用權限的部署環境供應檔案，再以 `SJR_DATA_PATH` 指定路徑；不要把私人或未確認可公開散布的資料直接提交到公開 repo。

API Key 僅設定在平台 Secrets，不提交 `.env` 或 `.streamlit/secrets.toml`。在 repo 建立連線並不代表已自動轉移本機 Key。

## 本機驗證線上介面

```powershell
.\.venv\Scripts\streamlit.exe run online.py
```

```powershell
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
```

平台文件：[部署 app](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app)、[Secrets](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app/secrets-management)。
