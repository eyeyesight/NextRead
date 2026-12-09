import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readPdf } from '../src/pdf-reader.js';
import { pdfReferences } from '../src/bibliography.js';

test('PDF.js extracts a real synthetic PDF into ten numbered references', async () => {
  // Created for this test with pypdf; contains invented bibliographic text only.
  const bytes = await readFile(new URL('./fixtures/numbered-references.pdf', import.meta.url));
  const progress = [];
  const result = await readPdf(new Blob([bytes]), new AbortController().signal, message => progress.push(message));
  assert.equal(result.pages.length, 1);
  assert.match(result.pages[0], /Browser-only reference extraction test/);
  assert.equal(pdfReferences(result.pages, result.links).length, 10);
  assert.equal(progress.length, 1);
});

test('PDF reader rejects invalid files, oversize files and pre-cancelled work', async () => {
  const controller = new AbortController();
  await assert.rejects(readPdf(new Blob(['not a PDF']), controller.signal), /有效的 PDF/);
  await assert.rejects(readPdf({size:21*1024*1024}, controller.signal), /20 MB/);
  controller.abort();
  await assert.rejects(readPdf(new Blob(['%PDF-']), controller.signal), {name:'AbortError'});
});
