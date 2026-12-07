import test_db_path  # noqa: F401 -- isolate the database before app imports

from contextlib import closing

from fastapi.testclient import TestClient

import db
from api import app
from repositories.artist_credits import CreditSource


def test_search_uses_visible_collections_before_pagination(tmp_path, monkeypatch):
    monkeypatch.setenv("PUUK_DB_PATH", str(tmp_path / "library.db"))
    db.init_db()
    user_id = db.get_user_by_username("admin")["id"]
    other = db.create_user("other")
    saved = db.resolve_album("My album", album_artist="Band")
    unsaved = db.resolve_album("Their album", album_artist="Band")
    own = db.create_playlist("Mine", user_id)
    public = db.create_playlist("Public", other, is_public=True)
    private = db.create_playlist("Private", other)
    with closing(db.get_connection()) as conn, conn:
        conn.executemany("INSERT INTO user_saved_albums (user_id, album_id) VALUES (?, ?)",
                         [(user_id, saved), (other, unsaved)])
    for track_id, title, album_id in [
        ("album", "ЗВУК", saved), ("playlist", "Звук 2", None), ("public", "Звук 3%", None),
        ("both", "Звук 4", saved), ("private", "Звук 5", None),
        ("other-album", "Звук 6", unsaved), ("catalog", "Звук 7", None),
    ]:
        db.add_or_update_track(track_id, f"{track_id}.mp3", title, album_id, "Band",
                               artist_source=CreditSource("tags", ["Band", "Гость"]))
    for playlist_id, track_id in [(own, "both"), (own, "playlist"), (public, "public"), (private, "private")]:
        db.add_track_to_playlist(playlist_id, track_id)
    db.add_favorite(user_id, "album")

    client = TestClient(app)
    token = client.post("/api/auth/login", json={"username": "admin", "password": "admin"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    def search(q, **params):
        response = client.get("/api/library/search/tracks", params={"q": q, **params}, headers=headers)
        assert response.status_code == 200
        return response.json()

    first = search(" звук ", limit=2)
    assert [t["id"] for t in first["tracks"]] == ["album", "playlist"]
    assert first["tracks"][0]["is_liked"]
    assert first["next_offset"] == 2
    last = search("ЗВУК", limit=2, offset=first["next_offset"])
    assert [t["id"] for t in last["tracks"]] == ["public", "both"]
    assert last["next_offset"] is None
    assert [t["id"] for t in search("гость")["tracks"]] == ["album", "playlist", "public", "both"]
    assert [t["id"] for t in search("%")["tracks"]] == ["public"]
    assert search(" ") == {"tracks": [], "next_offset": None}
