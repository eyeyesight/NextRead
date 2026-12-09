import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerURL from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = workerURL;

export async function readPdf(file, signal, progress) {
  if (file.size > 20 * 1024 * 1024) throw new Error('PDF 上限為 20 MB，較大的檔案請使用本機版。');
  signal.throwIfAborted();
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0,5)) !== '%PDF-') throw new Error('請選擇有效的 PDF 檔案。');
  const task = getDocument({ data, isEvalSupported: false, useSystemFonts: true, disableFontFace: true });
  const abort = () => { void task.destroy(); };
  signal.addEventListener('abort', abort, {once:true});
  try {
    const document = await task.promise;
    if (!document.numPages || document.numPages > 150) throw new Error('網頁版支援 1–150 頁 PDF，請改用本機版處理此檔案。');
    const pages = [], links = [];
    for (let n = 1; n <= document.numPages; n++) {
      signal.throwIfAborted(); progress(`正在瀏覽器讀取 PDF：${n} / ${document.numPages} 頁`);
      const page = await document.getPage(n);
      const [content, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
      let text = '', lastY = null;
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = item.transform[5];
        if (lastY != null && Math.abs(y - lastY) > 3 && !text.endsWith('\n')) text += '\n';
        text += item.str + (item.hasEOL ? '\n' : ' '); lastY = y;
      }
      pages.push(text.replace(/(\p{L})-\s*\n\s*(?=\p{L})/gu, '$1'));
      links.push(annotations.map(a => a.url).filter(Boolean));
      page.cleanup();
    }
    if (!pages.some(page => page.trim())) throw new Error('這份 PDF 沒有可讀文字；網頁版不提供掃描檔 OCR。');
    return { pages, links };
  } catch (error) {
    signal.throwIfAborted();
    if (error.name === 'PasswordException') throw new Error('請先移除 PDF 密碼再分析。');
    if (error.name === 'InvalidPDFException') throw new Error('PDF 無法解析，請確認檔案未損毀。');
    throw error;
  } finally { signal.removeEventListener('abort', abort); await task.destroy(); }
}
