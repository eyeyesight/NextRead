import React, { useRef, useState } from 'react';
import { analyze } from './analysis.js';
import { parseSjr } from './sjr.js';
import { csv, download, safeLink } from './export.js';
import logo from '../../assets/nextread-icon.svg';

const REPO = 'https://github.com/eyeyesight/NextRead';
const LOCAL_GUIDE = `${REPO}#grobid-local`;
const number = (value, digits = 1) => value == null ? '—' : Number(value).toLocaleString('zh-TW', {maximumFractionDigits:digits});
const DIMENSIONS = [
  ['field_impact_score','領域影響力',30], ['local_network_score','清單內引用網路',25],
  ['semantic_relevance_score','語意相關性',25], ['influential_citation_score','具影響力引用',10],
  ['author_impact_score','作者指標',6], ['source_impact_score','發表來源指標',4],
];

function KeyInput({ service, label, value, onChange, help }) {
  const [visible,setVisible] = useState(false);
  return <div className="key-input">
    <label htmlFor={`${service}-key`}>{label} API Key <span className="optional">選填</span></label>
    <div className="input-action">
      <input id={`${service}-key`} type={visible ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={value} onChange={e => onChange(e.target.value)} placeholder="貼上你自己的 Key" maxLength={500} />
      <button type="button" className="text-button" aria-label={`${visible ? '隱藏' : '顯示'} ${label} Key`} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? '隱藏' : '顯示'}</button>
    </div>
    <a href={help} target="_blank" rel="noreferrer">取得 {label} Key ↗</a>
  </div>;
}

function PaperDetail({ paper }) {
  const link = safeLink(paper.open_access_url);
  return <div className="paper-detail">
    <p>{paper.authors?.join('、') || '作者資料未提供'}</p>
    <dl>
      <div><dt>引用次數</dt><dd>{number(paper.citation_count,0)}</dd></div>
      <div><dt>FWCI</dt><dd>{number(paper.fwci,2)}</dd></div>
      <div><dt>Local PageRank</dt><dd>{number(paper.local_pagerank,5)}</dd></div>
      <div><dt>清單內被引次數</dt><dd>{number(paper.local_in_degree,0)}</dd></div>
      <div><dt>語意相似度</dt><dd>{number(paper.semantic_similarity,3)}</dd></div>
      <div><dt>具影響力引用</dt><dd>{paper.is_influential_citation == null ? '未取得' : paper.is_influential_citation ? '是' : '否'}</dd></div>
      <div><dt>作者 h-index 中位數</dt><dd>{number(paper.author_h_index_median)}</dd></div>
      <div><dt>作者 h-index 最高值</dt><dd>{number(paper.author_h_index_max,0)}</dd></div>
    </dl>
    <div className="dimensions">{DIMENSIONS.map(([field,label,weight]) => <div key={field}><span>{label} · {weight}%</span><strong>{paper[field] == null ? '缺少資料' : number(paper[field] * 100)}</strong></div>)}</div>
    {paper.raw_reference && <p className="raw-reference">原始書目：{paper.raw_reference}</p>}
    <p className="small">辨識：{({exact_doi:'DOI',high_confidence:'高信心書目比對',medium_confidence:'中信心書目比對',unresolved:'尚未確認'})[paper.resolution_status] || '尚未確認'}{paper.primary_topic ? ` · 主題：${paper.primary_topic}` : ''}</p>
    {paper.is_retracted && <p className="error">此文獻被標示為已撤稿，閱讀與引用前請核對。</p>}
    <div className="paper-links">{paper.doi && <a href={`https://doi.org/${encodeURIComponent(paper.doi)}`} target="_blank" rel="noreferrer">開啟 DOI ↗</a>}{link && <a href={link} target="_blank" rel="noreferrer">開放取用全文 ↗</a>}</div>
  </div>;
}

function Results({result}) {
  const [search,setSearch] = useState('');
  const [minimum,setMinimum] = useState(0);
  const [sort,setSort] = useState('priority_score');
  const papers = result.references.filter(p => `${p.title || ''} ${p.raw_reference || ''} ${p.doi || ''} ${(p.authors || []).join(' ')}`.toLowerCase().includes(search.toLowerCase()) && (p.evidence_coverage || 0) >= minimum)
    .sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const scored = result.references.filter(p => p.priority_score != null);
  return <section className="results" aria-labelledby="results-heading">
    <div className="section-heading"><div><span className="eyebrow">YOUR READING LIST</span><h2 id="results-heading">{scored.length ? '參考文獻閱讀順序' : '參考文獻清單'}</h2></div><div className="exports">
      <button className="secondary" onClick={() => download(csv(result.references),'nextread.csv','text/csv;charset=utf-8')}>下載 CSV</button>
      <button className="secondary" onClick={() => download(JSON.stringify(result,null,2),'nextread.json','application/json')}>下載 JSON</button>
    </div></div>
    <div className="source-paper"><span>原始論文</span><h3>{result.seed.title || '尚未確認論文身分'}</h3><p>{result.seed.year || '年份未提供'}{result.seed.doi ? ` · ${result.seed.doi}` : ''}</p></div>
    <div className="stats"><div><strong>{result.references.length}</strong><span>參考文獻</span></div><div><strong>{result.stats.references_resolved}</strong><span>已確認 DOI</span></div><div><strong>{scored.length}</strong><span>可計算閱讀分數</span></div><div><strong>{number(result.references.reduce((s,p) => s+(p.evidence_coverage || 0),0)/result.references.length,0)}%</strong><span>平均證據涵蓋率</span></div></div>
    {!scored.length && <p className="notice">目前缺少足夠的學術指標，尚無法建議閱讀順序。你仍可檢視、匯出清單，或設定自己的 API Key 後重新分析。</p>}
    <details className="warnings" open><summary>資料來源與限制（{result.warnings.length}）</summary><ul>{result.warnings.map((warning,i) => <li key={i}>{warning}</li>)}</ul>
      {result.stats.pdf_comparison && <p>PDF DOI 局部比對：{result.stats.pdf_comparison.pdf_dois} 筆 PDF DOI，{result.stats.pdf_comparison.crossref_dois} 筆 Crossref DOI，重疊 {result.stats.pdf_comparison.shared_dois} 筆；不代表清單完整一致。</p>}
      <p className="small">Crossref：{result.provider_states.crossref} · OpenAlex：{result.provider_states.openalex} · Semantic Scholar：{result.provider_states.semantic}</p>
    </details>
    <div className="filters"><label>搜尋清單<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="標題、作者或 DOI" /></label>
      <label>排序<select value={sort} onChange={e=>setSort(e.target.value)}><option value="priority_score">閱讀優先分數</option><option value="year">發表年份</option><option value="citation_count">引用次數</option><option value="evidence_coverage">證據涵蓋率</option></select></label>
      <label>最低證據涵蓋率<select value={minimum} onChange={e=>setMinimum(Number(e.target.value))}><option value="0">不限</option><option value="25">25%</option><option value="50">50%</option><option value="75">75%</option></select></label></div>
    <p className="small">顯示 {papers.length} / {result.references.length} 筆。匯出包含完整清單；展開標題可查看推薦依據。</p>
    <div className="table-scroll" role="region" aria-label="參考文獻列表，可水平捲動" tabIndex={0}><table><caption className="sr-only">參考文獻閱讀順序與證據涵蓋率</caption><thead><tr><th scope="col">文獻</th><th scope="col">年份</th><th scope="col">閱讀分數</th><th scope="col">證據涵蓋</th><th scope="col">SJR</th></tr></thead><tbody>
      {papers.map((p,i) => <tr key={`${p.doi || p.raw_reference}-${i}`}><td><details><summary>{p.title || p.raw_reference || '未取得標題'}</summary><span className="venue">{p.source_name || '來源未提供'}</span><PaperDetail paper={p}/></details></td><td>{p.year || '—'}</td><td><span className="score">{number(p.priority_score)}</span></td><td>{number(p.evidence_coverage)}%</td><td>{p.sjr_quartile || '—'}{p.sjr_year && <small>{p.sjr_year}</small>}</td></tr>)}
    </tbody></table></div>
    {!papers.length && <p className="empty">沒有符合篩選條件的文獻，請調整搜尋或涵蓋率。</p>}
    <p className="small">Reading Priority 僅用於比較這份清單，並非通用的學術品質分數。缺少資料的維度不計分，請搭配 Evidence Coverage 解讀。</p>
  </section>;
}

export default function App() {
  const [identifier,setIdentifier] = useState('');
  const [pdfFile,setPdfFile] = useState(null);
  const [keys,setKeys] = useState({openalex:'',semantic:''});
  const [enabled,setEnabled] = useState({crossref:true,openalex:true,semantic:true});
  const [sjr,setSjr] = useState(null);
  const [loadingSjr,setLoadingSjr] = useState(false);
  const [busy,setBusy] = useState(false);
  const [progress,setProgress] = useState('');
  const [error,setError] = useState('');
  const [result,setResult] = useState(null);
  const controller = useRef(null);
  const pdfInput = useRef(null), sjrInput = useRef(null);
  const resetResult = () => {setResult(null); setError(''); setProgress('');};

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    resetResult(); setBusy(true);
    const abort = new AbortController(); controller.current = abort;
    try {
      const value = await analyze({identifier,pdfFile,keys:{openalex:keys.openalex.trim(),semantic:keys.semantic.trim()},enabled,sjr,signal:abort.signal,progress:setProgress});
      setResult(value); setProgress('分析完成');
    } catch (failure) {
      setError(abort.signal.aborted ? '已取消分析，沒有儲存本次結果。' : safeError(failure,keys));
      setProgress('');
    } finally {setBusy(false); controller.current = null;}
  }
  async function loadSjr(file) {
    resetResult(); setSjr(null); if (!file) return;
    if (file.size > 30 * 1024 * 1024) {setError('SJR CSV 上限為 30 MB。'); return;}
    setLoadingSjr(true);
    try { setSjr(parseSjr(await file.text(),file.name)); }
    catch (failure) {setError(failure.message); if(sjrInput.current) sjrInput.current.value='';}
    finally {setLoadingSjr(false);}
  }
  return <>
    <a className="skip" href="#analyze">跳至分析表單</a>
    <header className="topbar"><a className="brand" href="#"><img src={logo} alt="" width="36" height="36"/>NextRead</a><nav aria-label="主導覽"><span className="version">網頁版 · 免安裝</span><a href={LOCAL_GUIDE} target="_blank" rel="noreferrer">GROBID 本機版 ↗</a><a href={REPO} target="_blank" rel="noreferrer">GitHub ↗</a></nav></header>
    <main>
      <section className="intro"><div><span className="eyebrow">FROM REFERENCES TO YOUR NEXT READ</span><h1>下一篇，讀什麼？</h1><p>從一篇論文出發，整理參考文獻、比較證據，找到你的閱讀順序。</p></div><div className="privacy-note"><strong>你的資料，由你掌握</strong><span>免登入 · 個人 API Key · PDF 留在瀏覽器</span></div></section>
      <form id="analyze" onSubmit={submit}>
        <fieldset disabled={busy || loadingSjr} className="workspace"><legend className="sr-only">論文與資料服務設定</legend>
          <section className="panel paper-input"><div className="panel-heading"><span className="step">01</span><h2>選擇原始論文</h2></div>
            <label htmlFor="identifier">論文 DOI 或完整標題</label><input id="identifier" value={identifier} maxLength={1000} onChange={e=>{setIdentifier(e.target.value);resetResult();}} placeholder="例如 10.1038/nature12373" />
            <button type="button" className="example text-button" onClick={()=>{setIdentifier('10.1038/nature12373');setPdfFile(null);if(pdfInput.current)pdfInput.current.value='';resetResult();}}>填入範例 DOI</button>
            <div className="file-field"><label htmlFor="pdf">原文 PDF <span className="optional">選填</span></label><p>沒有 DOI 時可直接選擇 PDF；有 DOI 時可局部比對清單。</p><input ref={pdfInput} id="pdf" type="file" accept="application/pdf,.pdf" onChange={e=>{setPdfFile(e.target.files[0] || null);resetResult();}}/><span className="small">文字型 PDF · 最多 20 MB、150 頁</span>{pdfFile && <button type="button" className="text-button" onClick={()=>{setPdfFile(null);pdfInput.current.value='';resetResult();}}>移除 PDF</button>}</div>
            <div className="method-note"><strong>先從出版者的參考文獻開始</strong><p>預設查詢 Crossref 清單；缺少清單時，嘗試基本 PDF 解析。掃描檔與複雜格式可能無法辨識。</p></div>
            <button type="submit" className="primary" disabled={!identifier.trim() && !pdfFile}>開始分析 <span aria-hidden="true">↗</span></button>
            <p className="small">每份清單最多 300 筆。外部服務可能限流，較長清單需要數分鐘。</p>
          </section>
          <aside className="panel services"><div className="panel-heading"><span className="step">02</span><h2>選擇資料服務</h2></div>
            <p className="small">可先使用公開額度；填入自己的 Key 有助於取得服務授權與個人額度。</p>
            <div className="service"><label className="check"><input type="checkbox" checked={enabled.crossref} onChange={e=>{setEnabled({...enabled,crossref:e.target.checked});resetResult();}}/><strong>Crossref</strong><span>書目辨識</span></label><p className="small">不需 Key。此選項控制逐筆辨識；DOI／標題搜尋仍會使用 Crossref。</p></div>
            {[['openalex','OpenAlex','學術指標與引用網路','https://openalex.org/settings/api'],['semantic','Semantic Scholar','語意相似度與引用影響力','https://www.semanticscholar.org/product/api#api-key']].map(([service,label,description,help])=><div className="service" key={service}><label className="check"><input type="checkbox" checked={enabled[service]} onChange={e=>{setEnabled({...enabled,[service]:e.target.checked});resetResult();}}/><strong>{label}</strong></label><p className="small">{description}</p><KeyInput service={service} label={label} value={keys[service]} help={help} onChange={value=>{setKeys({...keys,[service]:value});resetResult();}}/></div>)}
            <p className="key-policy">Key 只保留在目前頁面記憶體，重新整理即清除，只傳給對應資料服務。不寫入 GitHub、網址或匯出檔。</p><button type="button" className="text-button" onClick={()=>setKeys({openalex:'',semantic:''})} disabled={!keys.openalex && !keys.semantic}>清除所有 Key</button>
          </aside>
          <details className="panel additional"><summary>選填：載入自己的 SJR 期刊資料</summary><p>CSV 僅在瀏覽器比對，不會上傳。沒有資料時仍可分析，期刊分區顯示為「—」。</p><label htmlFor="sjr">SCImago CSV（檔名保留年份）</label><input ref={sjrInput} id="sjr" type="file" accept=".csv,text/csv" onChange={e=>loadSjr(e.target.files[0])}/>{sjr && <p className="success">已載入 SJR {sjr.year} · {sjr.byTitle.size.toLocaleString()} 本期刊 <button className="text-button" type="button" onClick={()=>{setSjr(null);sjrInput.current.value='';resetResult();}}>移除</button></p>}<a href="https://www.scimagojr.com/journalrank.php" target="_blank" rel="noreferrer">前往 SCImago 下載 ↗</a></details>
        </fieldset>
      </form>
      {(busy || progress) && <div className="progress" role="status" aria-live="polite"><span>{progress || '準備分析…'}</span>{busy && <><progress aria-label="分析進行中"/><button className="secondary" onClick={()=>controller.current?.abort()}>取消分析</button></>}</div>}
      {loadingSjr && <p role="status">正在讀取 SJR CSV…</p>}
      {error && <div role="alert" className="error-box">{error}</div>}
      {result && <Results result={result}/>}
      {!result && !busy && <section className="how-it-works"><h2>用證據安排閱讀，不只看引用次數</h2><div><article><span>01 / 找到清單</span><h3>從原始論文出發</h3><p>取得出版者提交的參考文獻，或解析你選擇的 PDF。</p></article><article><span>02 / 補上證據</span><h3>看看文獻之間的關係</h3><p>結合領域影響力、引用網路、語意相關性與作者指標。</p></article><article><span>03 / 決定下一篇</span><h3>同時看分數與涵蓋率</h3><p>缺少資料不當成零分。依據可用證據排序，再由你決定。</p></article></div></section>}
      <section className="local-banner"><div><span className="eyebrow">同一個專案，兩種使用方式</span><h2>需要更完整的 PDF 參考文獻解析？</h2><p>使用 GROBID 本機版，依指引安裝 Python 與 Docker。適合複雜排版；解析結果仍需核對。</p></div><a className="secondary" href={LOCAL_GUIDE} target="_blank" rel="noreferrer">查看本機安裝指引 ↗</a></section>
    </main><footer><span>NextRead · 開放原始碼研究工具</span><p>PDF 不上傳；書目查詢會送至你啟用的外部資料服務。重新整理會清除 Key 與分析結果。</p><a href={`${REPO}/blob/main/docs/online-deployment.md`} target="_blank" rel="noreferrer">版本差異與資料處理 ↗</a></footer>
  </>;
}

function safeError(error, keys) {
  let message = error instanceof Error ? error.message : '分析失敗，請重試。';
  for (const key of Object.values(keys).filter(Boolean)) message = message.replaceAll(key,'[已隱藏]');
  return message;
}
