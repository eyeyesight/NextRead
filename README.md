# NextRead

**[直接使用網頁版](https://eyeyesight.github.io/NextRead/)** · **[GROBID 本機版](#grobid-local)** · **[計分方式](#scoring-methodology)** · **[操作 Demo](DEMO.md)**

NextRead 在同一個 repository 提供兩種使用方式：

| 版本 | 適合情境 | 安裝需求 |
| --- | --- | --- |
| **[網頁版](https://eyeyesight.github.io/NextRead/)** | DOI／標題查詢、基本 PDF 文字解析、閱讀排序與匯出 | 直接開網址，免登入、免安裝；自行輸入個人 API Key |
| **GROBID 本機版** | 希望從 PDF 盡量抽取完整參考文獻，處理較複雜的排版 | 安裝 Python、專案套件與 Docker；執行 GROBID 容器及本機介面 |

網頁版採 React＋GitHub Pages，沒有分析伺服器。PDF 與自行載入的 SJR CSV 留在瀏覽器；書目查詢直接傳給資料服務。API Key 只保存在目前頁面的記憶體，不寫入 GitHub、網址、瀏覽器儲存空間或匯出檔，重新整理後須重填。完成的分析結果會在目前分頁暫存，重新整理後仍可查看；PDF 與 SJR 檔案須重新選擇。外部 API 仍有授權與額度限制。版本差異與發布方式見 [網頁版說明](docs/online-deployment.md)。

輸入論文 DOI 或標題後，NextRead 會從 Crossref 取得出版者提交的參考文獻清單，補上學術指標，並建議閱讀順序。也可以選擇 PDF，抽取參考文獻或局部比對清單。**一般使用從網頁版開始，只有使用 GROBID 才需要 Docker。** 基本解析與 GROBID 的結果都須與原文核對。本機版保留原有的免 GROBID 流程。

Reading Priority 回答一個具體問題：

> 在目前這篇論文引用的文獻中，接下來應該先讀哪一篇？

分數只用來比較同一次分析的文獻，不代表跨領域、跨清單通用的學術品質。

## 功能

- 從 Crossref 取得原始論文及出版者提交的參考文獻清單；清單可能缺漏，不能視為與 PDF 完全一致
- 選擇性上傳 PDF，從文字中辨識原始論文 DOI，或局部比對參考文獻 DOI；也可在進階設定中選用 GROBID
- 從 OpenAlex 取得經領域校正的影響力、作者、發表來源與主題資料
- 根據清單內文獻彼此的引用關係，計算 Local PageRank、Local In-Degree 和 Local Connectivity
- 使用 Semantic Scholar SPECTER2 embeddings 計算語意相似度
- 使用 Semantic Scholar 判斷原始論文對每篇參考文獻的引用是否具有影響力
- 根據可取得的證據，計算 0–100 的 Reading Priority 和 Evidence Coverage
- 提供欄位篩選、文獻細節、CSV 與 JSON 匯出
- 本機版將 API 回應快取於 SQLite；網頁版只在單次分析中於記憶體去除重複查詢

## 專案定位與平台支援

網頁版可直接用現代瀏覽器使用，不需下載 repository。以下平台說明適用於 GROBID 本機版：目前須從原始碼執行，尚未提供安裝程式或單一執行檔，需要 Python 與專案依賴套件；選用 GROBID 解析 PDF 時需要 Docker。

| 平台 | 支援狀態 |
|---|---|
| Windows 10/11 | 主要開發與測試環境。完成初次安裝後，可用 `start-nextread.cmd` 啟動 |
| macOS | 預期可手動啟動核心程式；Windows 啟動器不適用，尚未正式測試 |
| Linux | 預期可手動啟動核心程式；Windows 啟動器不適用，尚未正式測試 |

macOS 與 Linux 僅提供 best-effort 支援，尚未承諾持續維護各平台差異。如遇到平台特有問題，歡迎提出 issue 或 pull request。

<a id="grobid-local"></a>

## GROBID 本機版：Windows 安裝與啟動

若只需一般閱讀建議，先使用[網頁版](https://eyeyesight.github.io/NextRead/)。以下安裝步驟適用於需要 GROBID 的使用者。Docker 執行的是 GROBID 解析服務；NextRead 的 Streamlit 介面仍由 Python 啟動，並非只裝 Docker 就能執行整套工具。

需要先安裝：

- [Git](https://git-scm.com/download/win)
- Python 3.11 以上
- Docker Desktop 與 Docker Compose（僅選用 GROBID 時需要）

### 1. 下載專案

```powershell
git clone https://github.com/eyeyesight/NextRead.git
cd NextRead
```

### 2. 建立 Python 環境

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### 3. 建立本機設定

```powershell
Copy-Item .env.example .env
notepad .env
```

API Key 都是選填；未設定時，系統會嘗試使用各服務的公開額度。`.env` 不會上傳 GitHub，換電腦後須重新建立，不能把私人 Key 寫進 `.env.example`。申請方式與欄位用途請見「API 與本機設定」。

### 4. 檢查新電腦的設定與連線

安裝依賴套件並建立 `.env` 後，可從檔案總管雙擊 `check-nextread.cmd` 查看檢查結果，或在專案資料夾執行：

```powershell
.\.venv\Scripts\python.exe -m scripts.check_setup
```

檢查會顯示 OpenAlex、Semantic Scholar 的 Key 是否載入、SJR 資料是否安裝，以及執行 NextRead 的 Python 能否連上三個 API，不會印出 Key 值。Key「已載入」只代表已讀到設定，請再看連線結果：

| 檢查結果 | 接下來怎麼做 |
| --- | --- |
| 可連線 | 可啟動 NextRead；實際分析仍可能遇到個別文獻缺漏或 API 節流 |
| Windows 拒絕連線／`WinError 10013` | 依下方說明檢查執行環境與 Python 網路權限，增加 Key 無法解除這項限制 |
| HTTP 401／403 | 檢查 Key、服務授權及網路代理的存取政策 |
| HTTP 429 | 已達額度或遭節流，稍後再試；有 Key 也可能遇到 |
| 連線失敗／逾時 | 檢查網路、DNS、代理伺服器及服務狀態 |

SJR CSV 也不隨 GitHub 專案下載，檢查顯示「未安裝」時，請依[「SJR 資料」](#sjr-資料)下載並匯入。缺少 Key 或 SJR 檔案不會阻止介面啟動，但相關指標可能無法取得；外部 API 不可用時也無法保證完整分析。

#### Windows 首次使用與連線權限

一般個人電腦不需要預先新增防火牆規則，也不需要以系統管理員身分執行 NextRead。[Windows 防火牆預設允許對外連線](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/configure)，但組織政策、安全軟體或受限執行環境可能另有限制。

首次使用請從檔案總管雙擊 `check-nextread.cmd`，確認服務可連線後，再雙擊 `start-nextread.cmd`。若原本由自動化工具或受限終端機啟動，也請用這個方式重新啟動；只重新整理瀏覽器不會改變後端 Python 程序的權限。

若從檔案總管執行仍出現 `10013`，請把檢查結果及其中的 Python 路徑提供給電腦管理者，確認該程序能依組織政策對以下服務發出 HTTPS 請求（一般為 TCP 443）：

- `api.crossref.org`
- `api.openalex.org`
- `api.semanticscholar.org`

安全軟體可能依程式路徑套用規則，搬移專案或重建 `.venv` 後應重新確認實際路徑。本機使用無須為了查詢 API 對外開放 8501 或 8070 的入站連線，也不要關閉整台電腦的防火牆。

公司或學校若要求使用代理伺服器，請依管理者提供的值設定 `HTTPS_PROXY`，並將 `localhost,127.0.0.1,::1` 加入 `NO_PROXY`，讓本機網站與 GROBID 直接連線。若代理使用組織憑證，可依管理者指示設定 `REQUESTS_CA_BUNDLE`；不要關閉 TLS 憑證驗證。這些設定可放在本機 `.env`，儲存後重新啟動 NextRead，詳細格式見 [Requests 代理設定文件](https://requests.readthedocs.io/en/stable/user/advanced/#proxies)。沒有代理需求時不必填寫。

開發期間曾在同一台 Windows 電腦重現：相同 Python 與 Key 在受限執行環境收到 `10013`，經授權改在可連網的環境執行後，三個服務均可連線。該次處理沒有修改 Windows 防火牆規則，也沒有額外執行 Semantic Scholar 授權流程，因此不能把所有 `10013` 都判定成缺少 Key 或防火牆設定錯誤。

NextRead 無法自行解除作業系統的限制。遇到 `10013` 時，本次分析會停止向該服務發送新的請求，保留可用快取，下一次分析會重新嘗試連線。

### 5. 啟動 NextRead

完成初次安裝後，執行 `start-nextread.cmd` 即可啟動 NextRead，並在預設瀏覽器開啟 <http://localhost:8501>。啟動器不會開啟 Docker。若要使用 GROBID，請自行開啟 Docker Desktop，並在專案資料夾執行 `docker compose up -d grobid`。勾選介面中的「使用 GROBID 解析 PDF」時，NextRead 只會檢查 Docker、GROBID 容器和 API 是否就緒；若尚未就緒，處理畫面提示的問題後，可按「重新檢查 GROBID」。Docker Compose 專案名稱固定為 `nextread`（Compose 不接受大寫），容器通常名為 `nextread-grobid-1`，不再隨資料夾名稱變動。

啟動器重新啟動網站前，會核對程序的啟動參數、專案位置與建立時間，不會結束同一 Python 環境中的其他腳本。更新後第一次啟動，若舊版網站仍占用 8501 連接埠，可能需要依提示的 PID 自行關閉舊網站，再開啟 `start-nextread.cmd`；不必停止 Docker 或 GROBID。

選用 GROBID 時須同時上傳 PDF，參考文獻會以 PDF 抽取結果為主。全文解析沒有抽出文獻時，NextRead 會再用 GROBID 的參考文獻專用接口嘗試一次；若仍為空或解析失敗，畫面會顯示錯誤，不會以 Crossref 的空清單宣告分析完成。

同時填寫標題或 DOI 時，NextRead 會先用 GROBID 解析 PDF，再向 Crossref 核對原始論文資料。若 Crossref 查詢失敗，仍保留 PDF 的抽取結果並提示未完成核對；若已確認標題或 DOI 與 PDF 不符，則會停止分析，避免混用不同論文。

標題查詢沒有清單時，可以在同一頁上傳 PDF、勾選 GROBID，再按「開始分析」，不必重新整理網頁。變更輸入或分析設定後，畫面會移除舊結果並提示重新分析，避免將上一次的空清單誤認為新的結果。

#### 已安裝舊版 GROBID 的使用者

先前從 `AcademicReferences` 資料夾啟動的容器，通常屬於 `academicreferences` 專案。更新程式碼不會自動改名、停止或刪除舊容器；只要它仍在執行，NextRead 就能辨識並使用。若想改用新名稱，先用 `docker compose ls` 確認舊專案名稱，再到本專案資料夾執行：

```powershell
docker compose -p academicreferences stop grobid
docker compose up -d grobid
```

這兩個指令會停止舊 GROBID 容器，再以 `nextread` 專案啟動新容器；不會執行 `down`，也不會刪除舊容器。如果舊專案名稱不是 `academicreferences`，請把第一行換成 `docker compose ls` 顯示的名稱。舊容器仍占用 8070 埠時，請勿直接啟動新容器。

也可以在 PowerShell 中手動執行：

```powershell
.\.venv\Scripts\streamlit.exe run app.py
```

如果自行設定了 `GROBID_URL`，也須自行啟動對應服務；NextRead 只檢查其 API，不會啟動 Docker 或容器。

## macOS 與 Linux 手動啟動

macOS 與 Linux 可以使用下列流程；只有 GROBID 需要 Docker 與 Compose：

```bash
git clone https://github.com/eyeyesight/NextRead.git
cd NextRead
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
nano .env
python -m scripts.check_setup
streamlit run app.py
```

接著開啟 <http://localhost:8501>。若特定平台的 Docker image、Python wheel 或檔案權限發生問題，請留意：這些平台尚未完成相容性驗證。

## 分析流程

```text
DOI or title → Crossref publisher-deposited references ─┐
PDF → Local extraction or optional GROBID ─────────────┤
                                                      ↓
                                  Source metadata and reference list
    ↓
OpenAlex bibliometrics and local citation graph
    ↓
Semantic Scholar enrichment (enabled by default)
    ↓
Capability-aware ranking
    ↓
Reading Priority and Evidence Coverage
```

Crossref 找不到原始論文時，若有上傳 PDF，仍會嘗試抽取參考文獻。本機解析器目前支援編號式參考文獻，不支援的格式可改用 GROBID；原始論文身分尚未確認時會顯示提示，不會把未核對的 DOI 當成 PDF 的 DOI。

只有整段文字的參考文獻，會以候選標題、年份與第一作者核對，資料不足或多筆候選同樣符合時保留為未確認。標題搜尋與快取保留中文等非拉丁文字，更新後會重新建立搜尋快取，原有 DOI 資料仍可使用。

啟用 Semantic Scholar 時，若缺少原始論文 DOI，會用標題、作者與可用年份尋找唯一符合的正式發表紀錄，並提示尚未核對 PDF 版本。預印本、歧義或資訊衝突的紀錄不會直接套用，無法確認原始論文或缺少語意向量時也會說明哪些指標無法計算。

## 分析設定

預設啟用 Crossref、OpenAlex 和 Semantic Scholar，直接按「開始分析」即可。若不需要某項服務，可在「進階設定」取消勾選；GROBID 仍為選用功能，SJR 則在已安裝本機資料時自動比對。

Crossref 選項只控制參考文獻的逐筆書目辨識，輸入 DOI 或標題時仍會用 Crossref 查找原始論文。取消 OpenAlex 或 Semantic Scholar 後，對應的指標不會查詢或計分。

Scite 尚未接入，目前建議保留為未來選用的引用脈絡資訊，不納入閱讀分數；用途、公開 API 與授權限制整理在 [Scite 整合評估](docs/scite-integration-assessment.md)。

即使個別資料服務查詢失敗，已取得的結果仍會保留。系統會排除缺少資料的計分維度，並顯示警告。

## Scoring methodology

Reading Priority 包含六個計分維度：

$$
Score = 30I + 25N + 25S + 10H + 6A + 4V
$$

各維度分數會先轉換到 $[0,1]$。

| Component | Default weight | Evidence status | 計算原則 |
|---|---:|---|---|
| Field-normalized impact | 30% | Project baseline | 優先採用 OpenAlex citation-normalized percentile；若缺少資料，改用清單內的 FWCI percentile，最後才用 citation count percentile |
| Local citation network | 25% | Project baseline | 結合 Local In-Degree、Local PageRank 和 Local Connectivity |
| Semantic relevance | 25% | Project baseline | 計算原始論文與參考文獻的 SPECTER2 cosine similarity |
| Influential citation relationship | 10% | Project baseline | 使用 focal-paper → reference citation edge 的 `isInfluential` |
| Author influence | 6% | Project-derived | 使用所有已取得作者的 median 和 maximum h-index |
| Venue influence | 4% | Project-derived | 結合 source h-index 與 2-year mean citedness，以低權重反映發表來源的背景 |

`30 / 25 / 25 / 10 / 6 / 4` 是參考文獻訂出的專案基準權重。相關研究支持這些訊號及部分子權重的選擇，但六個維度的完整比例尚未經本專案的人工標記資料集驗證。

### Field-normalized impact

如果 OpenAlex 提供已校正領域、年份與文獻類型的 citation-normalized percentile，系統會直接使用該 $[0,1]$ 值。若缺少這項資料，則在目前的參考文獻清單中，將 FWCI 轉為百分位；最後才以 Citation Count 補足。

這個順序有助於降低領域引用密度、出版時間和極端引用次數對排序的影響。

### Influential citation relationship

Influential Citation 判斷的是一條有方向的引用關係：

```text
Seed paper → Reference
```

`true` 表示 Semantic Scholar 判定這條引用關係具有實質影響；`false` 表示已取得明確的否定結果；`unknown` 表示資料不足。

Semantic Scholar 的 paper-level `influentialCitationCount` 是這篇參考文獻在整體學術網路中收到的具影響力引用次數，不能代替目前這條引用關係的判定。

### Author influence

系統取得一篇文章所有已知作者的 h-index，算出中位數與最大值，再分別按目前的參考文獻清單標準化。

```math
\mathrm{AuthorScore}
= 0.6097 \times \mathrm{MedianH}_{\mathrm{norm}}
+ 0.3903 \times \mathrm{MaxH}_{\mathrm{norm}}
```

Jinadu et al. (2026) 給 median h-index 的權重為 `0.2918`，maximum h-index 為 `0.1868`。只在這兩項作者指標之間重新正規化，便得到本專案使用的 `0.6097 / 0.3903`。

Author Influence 不計入作者順位。介面另有 Author Metadata Coverage，可查看作者資料缺漏的程度。

### Missing metadata

缺少的資料標為 `unknown`，不計作零。

若可用維度集合為 $\mathcal{K}$，分數計算方式為：

$$
Score_{available} =
100 \times
\frac{\sum_{k\in\mathcal{K}} w_kx_k}
{\sum_{k\in\mathcal{K}} w_k}
$$

Evidence Coverage 是可用維度的權重占全部設定權重的比例。涵蓋率越低，代表分數依據的證據類型越少。

## 指標解讀

介面右上角的「指標說明」依 What、Principle、Why 和 How 介紹各欄位。主要指標包括：

- Local PageRank 與 Local In-Degree
- Semantic Similarity
- Influential Citation
- FWCI 與 Citation Count
- SJR Quartile 與 SJR Score
- Median Author h-index、Maximum Author h-index 與 Author Metadata Coverage
- Source h-index

## SJR 資料

Q1–Q4 取自 SCImago Journal Rank 官方匯出檔，不會由 Citation Count 或 Reading Priority 推算。

1. 前往 [SCImago journal ranking](https://www.scimagojr.com/journalrank.php) 下載 CSV
2. 在應用程式展開「進階設定」
3. 使用「手動更新 SJR 資料」驗證並安裝檔案

系統會先用 ISSN 配對，再比對正規化後的期刊名稱。預設檔案位置是 `data/sjr/scimagojr 2024.csv`，可用 `SJR_DATA_PATH` 更改。

若採用預設路徑，資料夾結構應為：

```text
NextRead/
└── data/
    └── sjr/
        └── scimagojr 2024.csv
```

請勿把 CSV 放在專案根目錄或上傳至 GitHub。每位使用者須自行下載，再透過「進階設定 → 手動更新 SJR 資料」安裝，或放到上述路徑。若檔名、年份或路徑不同，請在 `.env` 設定 `SJR_DATA_PATH`。

SJR 更新成功後，舊分析結果會失效，請重新分析以取得新分區；同年度的內容更新也會重新辨識。檔案未通過檢查時，原資料與分析結果會保留。

## API 與本機設定

計分權重寫在 `config/settings.yaml`；API 與檔案路徑則設定在 `.env`。

專案提供兩種用途不同的環境設定檔：

- `.env.example` 是上傳至 GitHub 的公開範本，只列出支援的設定名稱，請勿填入真實密鑰
- `.env` 存放個人的本機設定，可能包含 API Key，因此已由 `.gitignore` 排除

首次安裝時建立 `.env`：

```powershell
Copy-Item .env.example .env
notepad .env
```

可用設定如下：

| 設定 | 如何取得 | 是否必要 |
|---|---|---|
| `CROSSREF_MAILTO` | 不需申請，填入自己的聯絡 Email 即可，Crossref 建議提供，以使用 polite pool | 選填但建議 |
| `OPENALEX_API_KEY` | 建立免費 [OpenAlex 帳號](https://openalex.org)，再前往 [Settings → API key](https://openalex.org/settings/api) 複製 Key | 選填，免費 Key 可提高使用額度 |
| `SEMANTIC_SCHOLAR_API_KEY` | 前往 [Semantic Scholar API](https://www.semanticscholar.org/product/api) 填寫 API Key 申請表，Key 會透過 Email 提供 | 選填，可降低匿名額度不穩定的影響 |
| `SJR_DATA_PATH` | SCImago CSV 的本機路徑，預設為 `data/sjr/scimagojr 2024.csv` | 使用 SJR 時必要 |
| `GROBID_URL` | GROBID 服務網址，使用本專案 Docker Compose 時維持預設值 | 保留預設值 |

```dotenv
CROSSREF_MAILTO=your-email@example.com
OPENALEX_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
SJR_DATA_PATH=data/sjr/scimagojr 2024.csv
GROBID_URL=http://localhost:8070
```

儲存 `.env` 後重新啟動 NextRead，不要將 `.env`、API Key 或其他憑證提交到 Git。

API 回應預設快取 30 天，內容保存在 `data/cache.db`。「重新查詢外部 API（不使用快取）」只影響這次分析：略過現有的 Crossref、OpenAlex 和 Semantic Scholar 快取，重新查詢已啟用的服務並更新快取。查詢可能較慢，也會消耗 API 額度；原有快取不會整批清除。畫面會顯示 OpenAlex 與 Semantic Scholar 是否啟用，以及各自的 API Key 是否載入，但不會顯示 Key 值。顯示「API Key 已載入」不代表 Key 已驗證有效；服務未啟用或結果命中快取時，也不會使用該 Key 發出新請求。Semantic Scholar 使用 `x-api-key` HTTP 標頭，不需額外執行授權流程；金鑰只存在各電腦自己的 `.env` 中，不會隨 GitHub 複製。

強制更新時，同次分析遇到相同 OpenAlex 作者或期刊只查詢一次，下一次分析仍會重新取得資料。API 錯誤訊息、日誌與匯出資料會遮蔽密鑰；更新程式不會改寫先前已產生的日誌或匯出檔。

## 開發與驗證

```powershell
pytest -q
python -m compileall app.py core parsers providers resolvers graph storage
```

執行紀錄寫入 `logs/app.log`。

## Evidence status

目前 scoring model 的數值來源分成兩類：

| Value | Status |
|---:|---|
| `0.3531` venue prestige | Published value, Jinadu et al. (2026), Table 1 |
| `0.2918` median author h-index | Published value, Jinadu et al. (2026), Table 1 |
| `0.1868` maximum author h-index | Published value, Jinadu et al. (2026), Table 1 |
| `0.6097 / 0.3903` author subscore | Project-derived from the published author weights |
| `6% / 4%` author and venue split | Project-derived allocation within a project-defined 10% metadata block |
| `30 / 25 / 25 / 10 / 6 / 4` | Literature-informed project baseline |

綜合型書目計量指標容易受到權重、指標之間的相關性和標準化方法影響。未來可建立人工標記的參考文獻重要性資料集，再用 nDCG、MAP 和 MRR 校準權重。

## References

- Forthmann, B., Doebler, P., & Mutz, R. (2024). Why summing up bibliometric indicators does not justify a composite indicator. *Scientometrics, 129*(12), 7475–7499. https://doi.org/10.1007/s11192-024-05194-x
- Hagen, N. T. (2010). Harmonic publication and citation counting: Sharing authorship credit equitably—not equally, geometrically or arithmetically. *Scientometrics, 84*(3), 785–793. https://doi.org/10.1007/s11192-009-0129-4
- Jinadu, U., Ghazvinian, P., Budathoki, A., Ampel, B. M., Sunderraman, R., & Ding, Y. (2026). *Authority bias in conversational search engines for academic paper recommendation* [Preprint]. arXiv. https://arxiv.org/abs/2609.00248
- OpenAlex. (2026, August 8). *Citations*. https://help.openalex.org/data/works/citations/
- Semantic Scholar. (n.d.). *Academic Graph API*. Retrieved September 18, 2026, from https://api.semanticscholar.org/api-docs/
- Zhang, Y., Wang, M., Gottwalt, F., Saberi, M., & Chang, E. (2019). Ranking scientific articles based on bibliometric networks with a weighting scheme. *Journal of Informetrics, 13*(2), 616–634. https://doi.org/10.1016/j.joi.2019.03.013
- Zhang, Y., Wang, M., Saberi, M., & Chang, E. (2020). Towards expert preference on academic article recommendation using bibliometric networks. In W. Lu & K. Q. Zhu (Eds.), *Trends and applications in knowledge discovery and data mining* (pp. 11–19). Springer. https://doi.org/10.1007/978-3-030-60470-7_2

## License

NextRead 採用 [MIT License](LICENSE)。
