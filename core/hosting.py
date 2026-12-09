"""Small, single-process hosting limits shared across Streamlit sessions."""

from contextlib import contextmanager
from pathlib import Path
from threading import BoundedSemaphore

from pypdf import PdfReader

MAX_PDF_MB = 20
MAX_PDF_PAGES = 150
MAX_REFERENCES = 300
ANALYSIS_SLOT = BoundedSemaphore(1)


class HostingLimitError(ValueError):
    pass


@contextmanager
def analysis_slot():
    if not ANALYSIS_SLOT.acquire(blocking=False):
        raise HostingLimitError("目前有人正在分析，請稍後再試。 / Another analysis is running. Please try again shortly.")
    try:
        yield
    finally:
        ANALYSIS_SLOT.release()


def validate_pdf(path: Path) -> None:
    if path.stat().st_size > MAX_PDF_MB * 1024 * 1024:
        raise HostingLimitError(f"PDF 上限為 {MAX_PDF_MB} MB。 / PDF limit: {MAX_PDF_MB} MB.")
    with path.open("rb") as source:
        if source.read(5) != b"%PDF-":
            raise HostingLimitError("請上傳有效的 PDF。 / Please upload a valid PDF.")
        source.seek(0)
        reader = PdfReader(source)
        if reader.is_encrypted:
            raise HostingLimitError("請先移除 PDF 密碼。 / Please remove the PDF password first.")
        if not 0 < len(reader.pages) <= MAX_PDF_PAGES:
            raise HostingLimitError(f"PDF 須為 1–{MAX_PDF_PAGES} 頁。 / PDF must contain 1–{MAX_PDF_PAGES} pages.")
