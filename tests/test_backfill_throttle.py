import responses

from ct.pipeline import backfill as bf

URL = bf.ARCHIVE_URL.format(date="2024-02-08")


@responses.activate
def test_429_honours_retry_after_then_succeeds(tmp_path, monkeypatch):
    slept = []
    monkeypatch.setattr(bf.time, "sleep", slept.append)
    responses.add(responses.GET, URL, status=429, headers={"Retry-After": "42"})
    responses.add(responses.GET, URL, status=200, body=b"7z")
    out = bf.download_archive("2024-02-08", tmp_path)
    assert out.read_bytes() == b"7z"
    assert slept == [42.0]


@responses.activate
def test_429_without_retry_after_waits_default(tmp_path, monkeypatch):
    slept = []
    monkeypatch.setattr(bf.time, "sleep", slept.append)
    responses.add(responses.GET, URL, status=429)
    responses.add(responses.GET, URL, status=200, body=b"7z")
    bf.download_archive("2024-02-08", tmp_path)
    assert slept == [bf.RATE_LIMIT_WAIT_S]


def test_backfill_pauses_between_downloads(data_dir, monkeypatch):
    slept = []
    monkeypatch.setattr(bf.time, "sleep", slept.append)

    def dl(d, dest):
        raise bf.ArchiveMissing(d)
    bf.backfill("2024-02-08", "2024-02-10", download=dl)
    assert slept == [bf.ARCHIVE_PAUSE_S] * 2


def test_force_redownloads_existing_days(data_dir):
    from tests.test_backfill import fake_download, fake_extract
    bf.backfill("2024-02-08", "2024-02-09", download=fake_download(), extract=fake_extract())
    rep = bf.backfill("2024-02-08", "2024-02-09", download=fake_download(), extract=fake_extract(), force=True)
    assert rep.days_done == 2 and rep.days_skipped_existing == 0
