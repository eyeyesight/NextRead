from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

import pytest
from pypdf import PdfWriter
from streamlit.testing.v1 import AppTest

from core.config import load_settings
from core.hosting import HostingLimitError, MAX_PDF_MB, analysis_slot, validate_pdf
from core.models import ReferencePaper, SeedPaper
from core.pipeline import AnalysisPipeline


ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def hosted(tmp_path, monkeypatch):
    monkeypatch.setenv("NEXTREAD_HOSTED", "1")
    monkeypatch.setenv("NEXTREAD_CACHE_PATH", str(tmp_path / "cache.db"))
    monkeypatch.setenv("SJR_DATA_PATH", str(tmp_path / "missing.csv"))
    monkeypatch.setenv("OPENALEX_API_KEY", "")
    monkeypatch.setenv("SEMANTIC_SCHOLAR_API_KEY", "")
    monkeypatch.setenv("CROSSREF_MAILTO", "")
    return load_settings()


def pdf_bytes(pages=1, encrypted=False):
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=100, height=100)
    if encrypted:
        writer.encrypt("secret")
    stream = BytesIO()
    writer.write(stream)
    return stream.getvalue()


def test_slot_is_shared_between_threads_and_released_after_failure():
    def attempt():
        with analysis_slot():
            return True

    with pytest.raises(RuntimeError, match="failed"):
        with analysis_slot():
            with ThreadPoolExecutor() as pool:
                with pytest.raises(HostingLimitError, match="Another analysis"):
                    pool.submit(attempt).result()
            raise RuntimeError("failed")
    assert attempt()


@pytest.mark.parametrize("payload", [b"not a PDF", pdf_bytes(151), pdf_bytes(0), pdf_bytes(encrypted=True)])
def test_rejects_invalid_or_unsupported_pdf(tmp_path, payload):
    path = tmp_path / "upload.pdf"
    path.write_bytes(payload)
    with pytest.raises(HostingLimitError):
        validate_pdf(path)


def test_pdf_size_limit_and_valid_pdf(tmp_path):
    path = tmp_path / "upload.pdf"
    path.write_bytes(pdf_bytes())
    validate_pdf(path)
    with path.open("ab") as file:
        file.truncate(MAX_PDF_MB * 1024 * 1024 + 1)
    with pytest.raises(HostingLimitError, match="20 MB"):
        validate_pdf(path)


def test_reference_limit_fails_before_provider_calls(hosted, monkeypatch):
    pipeline = AnalysisPipeline(hosted)
    monkeypatch.setattr("core.pipeline.CrossrefResolver.resolve", lambda *a: pytest.fail("Provider called"))
    with pytest.raises(HostingLimitError, match="300"):
        pipeline._finish(SeedPaper(), [ReferencePaper()] * 301, {"crossref": True}, False, None, "en", "crossref")


def test_online_entry_enforces_hosted_mode_without_admin_controls(hosted, monkeypatch):
    monkeypatch.setenv("NEXTREAD_HOSTED", "0")
    app = AppTest.from_file(ROOT / "online.py", default_timeout=20).run()
    assert not app.exception
    assert load_settings().hosted
    assert load_settings().cache_path == hosted.cache_path
    labels = [item.label for item in app.checkbox]
    assert not any("GROBID" in label or "不使用快取" in label for label in labels)
    assert len(app.file_uploader) == 1
    assert not any("驗證並更新" in button.label for button in app.button)
    assert not any("Docker Desktop" in caption.value for caption in app.caption)


def test_online_results_exports_and_sessions_are_separate(hosted, monkeypatch):
    calls = []
    def source(self, identifier, refresh):
        calls.append(identifier)
        return SeedPaper(title=identifier), [ReferencePaper(title="Example reference")]
    monkeypatch.setattr("core.pipeline.CrossrefResolver.source_work", source)
    app = AppTest.from_file(ROOT / "online.py", default_timeout=20).run()
    for checkbox in app.checkbox:
        checkbox.set_value(False)
    app.text_input[0].set_value("My private result").run()
    next(button for button in app.button if button.label == "開始分析").click().run()
    assert not app.exception
    assert app.session_state["result"].seed.title == "My private result"
    downloads = app.get("download_button")
    assert len(downloads) >= 2
    next(button for button in app.button if button.label == "開始分析").click().run()
    assert len(calls) == 1
    assert any("30 秒" in warning.value for warning in app.warning)
    other = AppTest.from_file(ROOT / "online.py", default_timeout=20).run()
    assert not other.exception
    assert "result" not in other.session_state


@pytest.mark.parametrize("fail", [False, True])
def test_uploaded_temp_file_is_removed_on_success_and_error(hosted, monkeypatch, fail):
    paths = []
    def analyze(self, identifier, enabled, path, *args):
        assert path.is_file()
        paths.append(path)
        if fail:
            raise RuntimeError("simulated failure")
        return None
    monkeypatch.setattr(AnalysisPipeline, "analyze_identifier", analyze)
    app = AppTest.from_file(ROOT / "online.py", default_timeout=20).run()
    app.file_uploader[0].upload("paper.pdf", pdf_bytes(), "application/pdf").run()
    next(button for button in app.button if button.label == "開始分析").click().run()
    assert not app.exception
    assert paths and not paths[0].exists()
    with analysis_slot():
        pass


def test_grobid_is_blocked_in_backend(hosted):
    pipeline = AnalysisPipeline(hosted)
    with pytest.raises(HostingLimitError, match="GROBID"):
        pipeline.analyze_identifier("doi", {}, use_grobid=True)
    with pytest.raises(HostingLimitError, match="GROBID"):
        pipeline.analyze("unused.pdf", {})
