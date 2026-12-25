import os, sys, tempfile
from pathlib import Path
import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
_TMP = Path(tempfile.mkstemp(prefix="gharqana_test_", suffix=".sqlite3")[1])
os.environ["GHARQANA_DB"] = str(_TMP)

from fastapi.testclient import TestClient  # noqa: E402
import main as appmod  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(appmod.app) as c:
        yield c


def _r(**over):
    d = {"lat": 30.0444, "lon": 31.2357, "status": "water", "source": "map"}
    d.update(over)
    return d


def test_health_and_meta(client):
    assert client.get("/api/health").json()["ok"] is True
    m = client.get("/api/meta").json()
    assert len(m["governorates"]) == 27
    assert {x["id"] for x in m["statuses"]} == {"clear", "water", "flooded"}


def test_create_auto_governorate(client):
    r = client.post("/api/reports", json=_r())
    assert r.status_code == 201 and r.json()["governorate"] == "cairo"


def test_create_with_note_and_status(client):
    r = client.post("/api/reports", json=_r(lat=31.2001, lon=29.9187, status="flooded", source="gps", note="تحت الكوبري"))
    assert r.status_code == 201 and r.json()["governorate"] == "alexandria"


def test_rejects_bad_input(client):
    assert client.post("/api/reports", json=_r(lat=48.8, lon=2.3)).status_code == 422
    assert client.post("/api/reports", json=_r(status="tsunami")).status_code == 422


def test_stats_shape_and_counts(client):
    s = client.get("/api/stats?hours=12").json()
    assert s["total"] >= 2
    assert s["by_status"]["water"] >= 1 and s["by_status"]["flooded"] >= 1
    assert any(g["id"] == "cairo" for g in s["by_governorate"])
    assert s["hotspots"] and s["recent"]
    blob = client.get("/api/stats?hours=12").text.lower()
    for w in ("client_ip", "user_agent", "email"):
        assert w not in blob


def test_cluster_merges_and_latest_status(client):
    r1 = client.post("/api/reports", json=_r(lat=30.0470, lon=31.2400, status="water"))
    r2 = client.post("/api/reports", json=_r(lat=30.0473, lon=31.2403, status="flooded"))
    assert r1.status_code == 201 and r2.status_code == 201
    s = client.get("/api/stats?hours=12").json()
    cluster = [h for h in s["hotspots"] if abs(h["lat"] - 30.04715) < 0.001]
    assert cluster and cluster[0]["count"] >= 2
    assert cluster[0]["status"] == "flooded"  # latest report wins


def test_bad_hours(client):
    assert client.get("/api/stats?hours=0").status_code == 422
    assert client.get("/api/stats?hours=200").status_code == 422
