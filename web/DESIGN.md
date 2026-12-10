---
name: NextRead 研究閱讀工作區
description: 本機版配色的單頁研究工作區。
colors:
  light:
    canvas: "#ffffff"
    surface: "#ffffff"
    ink: "#31333f"
    muted: "#626773"
    accent: "#b8323d"
    accent-soft: "#f0f2f6"
    coral: "#b8323d"
    border: "#dfe1e6"
    control-border: "#8c919c"
  dark:
    canvas: "#0e1117"
    surface: "#161b22"
    ink: "#fafafa"
    muted: "#b5bac5"
    accent: "#ff8c93"
    accent-soft: "#262730"
  primary: accent
  brand: "#2563eb"
typography:
  body:
    fontFamily: Segoe UI, Noto Sans TC, Microsoft JhengHei, system-ui, sans-serif
    fontSize: 1rem
    lineHeight: 1.65
  heading:
    fontSize: 3.75rem
    fontWeight: 800
    letterSpacing: -0.065em
  label:
    fontFamily: SFMono-Regular, Consolas, Liberation Mono, monospace
    fontSize: 0.75rem
    letterSpacing: 0.075em
rounded:
  control: 6px
  panel: 16px
  hero: 24px
spacing:
  small: 8px
  medium: 16px
  section: 24px
  desktop-gutter: 48px
motion:
  feedback:
    duration: 160ms
    timingFunction: ease-out
---

## 設計方向

參考使用者的 [PX Route Workspace](https://eyeyesight.github.io/GoogleMaps_RouteOptimization_PX/) 與指定的 UI Design Reference Directory 流程，保留字級層次、留白與可組合元件。依最新要求改用原本 Streamlit 本機版的白底、灰色表面與紅色重點，頁首與分頁圖示共用 `assets/nextread-icon.svg` 的藍色雙書本識別；單頁網站不設側欄或分頁切換。主要任務是輸入論文、檢查證據、取得閱讀清單。

## 色彩

`src/styles.css` 的語意變數對應以上值。紅色小字採較深的 #b8323d，主要按鈕與 checkbox 共用 accent 色，淺色模式搭配白字、深色模式搭配深色字，維持可讀對比。深淺色分別指定文字、表面、表單邊界與焦點顏色；不得直接反轉整頁顏色。資料服務、警告及推薦依據均使用文字說明，不單靠顏色。

## 字體

中文使用作業系統字體，避免外部字體服務及額外網路請求。英文小標採等寬字體；數值使用等寬數字。標題以 `clamp()` 結合 rem 與視窗單位，最大字級不超過最小值的 2.5 倍。正文以 1rem 為基準，次要說明可縮小但保持對比。

## 版面

桌面採置中的單頁內容區，上方操作列放置本機版安裝指引、主題切換與 GitHub。720px 以下表單與說明成為單欄，480px 以下操作列分行。保持 DOM 與閱讀順序一致；長表格在獨立區域水平捲動，整頁不得溢位。閱讀清單每頁 25 筆，匯出仍包含完整資料。

首頁圖示解釋實際處理流程，明確標註為示意，不使用虛構文獻、分數或成功狀態。API Key 與 SJR 採漸進揭露；移除重複的三步驟深色區塊與工作階段說明。

## 層次與形狀

主要工作區使用細邊框與輕微陰影；數值摘要以分隔線排列。避免每個數字都包一張卡片、漸層文字、玻璃擬態與無關裝飾。圖示統一為 20px 線性 SVG，裝飾性圖示不進入輔助技術讀取順序。

## 動作回饋

按鈕回饋只轉換顏色與邊界，160ms ease-out；不做持續裝飾動畫。尊重減少動態效果偏好。分析有進度與取消；結果完成及發生錯誤時移動焦點至對應區域。深淺色初始跟隨系統，手動切換只影響本頁。

## 元件

參考 [shadcn/ui](https://ui.shadcn.com/docs/components/native-select) 的可組合原生控制項做法，採本專案持有的 `src/ui.jsx` 與 CSS 變數，保留原生 button、input、select、details 語意，未為簡單表單加入整套 Tailwind 或彈窗框架。所有欄位有標籤，Key 顯示切換使用眼睛／斜線眼睛圖示並保留可讀名稱；服務未勾選時，輸入與切換按鈕停用，欄位反灰；重新啟用時預設遮蔽 Key。Key 說明隨可用寬度自然換行，不限制字元寬度；輸入錯誤顯示在主要表單內。

## 內容與檢查

繁體中文直接說明用途與下一步。保留 API Key 僅留在記憶體、PDF 不上傳、API 額度與解析限制的必要資訊。已完成的分析結果以明確欄位清單寫入目前分頁的 sessionStorage；Key、PDF／SJR 檔案與表單不寫入。重新整理恢復結果，「清除結果」移除暫存；儲存失敗時提示下載。

依 [Emil 的介面建議](https://github.com/emilkowalski/skills/blob/main/ui-cheatsheet.md) 檢查字級、數值及短動效；使用 [Impeccable](https://github.com/pbakaus/impeccable) 原始碼檢查，並以 Web Design Guidelines 檢查標籤、鍵盤焦點、長文字、分頁、深色控制項與響應式版面。這些檢查不等同正式 WCAG 認證。
