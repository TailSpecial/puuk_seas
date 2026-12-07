import test_db_path  # noqa: F401 -- isolate the database before app imports

from fastapi.testclient import TestClient

import db
from api import app


def test_catalog_search_ranks_clear_matches_and_pages_tracks(tmp_path, monkeypatch):
    monkeypatch.setenv("PUUK_DB_PATH", str(tmp_path / "search.db"))
    db.init_db()
    album = db.resolve_album("Север", album_artist="Север")
    for track_id, title in [("a", "Море 2"), ("b", "Синее море"), ("c", "МОРЕ"), ("d", "Море 1")]:
        db.add_or_update_track(track_id, f"{track_id}.mp3", title, album, "Север")

    client = TestClient(app)
    token = client.post("/api/auth/login", json={"username": "admin", "password": "admin"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    def search(path, q, **params):
        response = client.get(path, params={"q": q, **params}, headers=headers)
        assert response.status_code == 200
        return response.json()

    overview = search("/api/search", " море ", limit=2)
    assert overview["best_match"] == {"type": "track", "id": "c"}
    assert [track["id"] for track in overview["tracks"]] == ["c", "d"]
    assert search("/api/search", "мор")["best_match"] is None
    assert search("/api/search", "север", limit=1)["best_match"] is None
    assert search("/api/search", "синее")["best_match"] == {"type": "track", "id": "b"}

    first = search("/api/search/tracks", "море", limit=2)
    second = search("/api/search/tracks", "море", limit=2, offset=first["next_offset"])
    assert [track["id"] for track in first["tracks"] + second["tracks"]] == ["c", "d", "a", "b"]
    assert second["next_offset"] is None
    assert client.get("/api/search/tracks", params={"q": "море"}).status_code == 401
