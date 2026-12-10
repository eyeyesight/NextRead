import React from 'react';

// Native controls retain keyboard behavior; the component-owned source follows
// shadcn/ui's composition model, with this project's CSS tokens instead of Tailwind.
export function Button({ className = '', variant = 'secondary', ...props }) {
  return <button className={`${variant} ${className}`} {...props}/>;
}

export function Icon({ name, className = '' }) {
  const paths = {
    book: <><path d="M12 6c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Z"/><path d="M12 6v15M6 9h3M15 9h3M6 13h3M15 13h3"/></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></>,
    'eye-off': <><path d="m3 3 18 18M10.6 5.1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3 3.8M6.2 6.2A21 21 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.8-1.8M9.9 9.9a3 3 0 0 0 4.2 4.2"/></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></>,
    settings: <><path d="M4 6h16M4 12h16M4 18h16"/><path d="M8 3v6M16 9v6M10 15v6"/></>,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6"/>,
    external: <><path d="M14 3h7v7M21 3l-10 10M10 4H4v16h16v-6"/></>,
    file: <><path d="M14 3H5v18h14V8ZM14 3v6h5M8 13h8M8 17h6"/></>,
    shield: <><path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6Z"/><path d="m8 12 3 3 5-6"/></>,
    moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1"/></>,
  };
  return <svg className={`icon ${className}`} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.book}</svg>;
}

export function ReadingIllustration() {
  return <figure className="reading-illustration">
    <figcaption><span>從參考文獻到閱讀清單</span><span className="mono">READING PATH</span></figcaption>
    <div className="diagram-source"><Icon name="file"/><div><small>起點 / 原始論文</small><strong>一個問題，更多研究線索</strong></div><span className="diagram-tag">DOI / PDF</span></div>
    <div className="diagram-network" aria-hidden="true"><svg viewBox="0 0 440 110"><path d="M220 0v24M220 24C220 64 60 32 60 78M220 24v54M220 24C220 64 380 32 380 78"/><circle cx="60" cy="87" r="9"/><circle cx="220" cy="87" r="9"/><circle cx="380" cy="87" r="9"/></svg><div><span>學術影響力</span><span>引用關係</span><span>語意相關性</span></div></div>
    <div className="diagram-output"><Icon name="list"/><strong>你的下一篇閱讀清單</strong><Icon name="arrow"/></div>
    <p>依據可取得的證據排序 <span>流程示意，非分析結果</span></p>
  </figure>;
}
