import test_db_path  # noqa: F401 — isolate SQLite before importing the app

import io

import db
import pytest
import requests
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from auth import get_current_admin_user, get_current_user
from repositories import artists
from repositories.artist_credits import CreditSource, get_credit_states
from routers import artists as router
from services import artist_metadata


@pytest.fixture
def editor(tmp_path, monkeypatch):
    def offline(*args, **kwargs):
        raise requests.ConnectionError("Provider disabled in tests")

    monkeypatch.setattr(artist_metadata.requests, "get", offline)
    db.init_db()
    artist = 'Artist Metadata Fixture'
    db.add_or_update_track(track_id='metadata-fixture', file_path='metadata-fixture.mp3',
                           title='Sample', artist=artist, album_id=None, duration=12, file_mtime_ns=1)
    artist_id = artists.artist_id_for_name(artist)
    monkeypatch.setattr(router, 'ARTIST_ARTWORK_DIR', str(tmp_path))
    app = FastAPI()
    app.include_router(router.router)
    app.dependency_overrides[get_current_admin_user] = lambda: {"id": 1, "role": "admin"}
    app.dependency_overrides[get_current_user] = lambda: {"id": 1}
    return TestClient(app), f'/api/artists/{artist_id}'


def test_import_and_read_profile(editor, monkeypatch):
    client, path = editor
    record = {"idArtist": "17", "strArtist": "Example", "strGenre": "Rock", "strCountry": "London",
              "strBiography": "Biography", "strBiographyRU": "Биография",
              "strArtistThumb": "https://r2.theaudiodb.com/images/media/artist/thumb/example.jpg"}

    monkeypatch.setattr(artist_metadata, "_lookup", lambda endpoint, params: [record])
    image = io.BytesIO()
    Image.new("RGB", (32, 32)).save(image, "JPEG")
    monkeypatch.setattr(artist_metadata, "download_portrait", lambda profile, limit: image.getvalue())
    rows = client.get('/api/artist-metadata/search', params={"q": "Example"}).json()
    assert rows[0]["biography_ru"] == "Биография"
    payload = {"provider_id": rows[0]["provider_id"]}
    imported = client.put(path + '/metadata', json=payload)
    assert imported.status_code == 200
    version = imported.json()["artwork_version"]
    detail = client.get(path).json()['artist']
    assert detail["profile"]["genre"] == "Rock"
    assert detail["profile"]["provider_id"] == 17
    assert detail["name"] == 'Artist Metadata Fixture'
    assert detail["artwork_version"] == version
    assert client.get(path + '/artwork').status_code == 200

    record['strGenre'] = "Ambient"
    monkeypatch.setattr(artist_metadata, "download_portrait", lambda *args: b'invalid')
    assert client.put(path + '/metadata', json=payload).status_code == 415
    assert client.get(path).json()['artist']['profile']['genre'] == 'Rock'
    assert client.put(path + '/metadata', json=dict(payload, include_portrait=False)).status_code == 200
    detail = client.get(path).json()['artist']
    assert detail["profile"]["genre"] == "Ambient"
    assert detail["artwork_version"] == version

    record.pop("strArtistThumb")
    assert client.put(path + '/metadata', json=dict(payload, include_portrait=True)).status_code == 409
    assert client.put(path + '/metadata', json=payload).status_code == 200
    assert client.get(path).json()['artist']['artwork_version'] == version


def test_empty_search_and_provider_errors(editor, monkeypatch):
    client, path = editor
    monkeypatch.setattr(artist_metadata, "_lookup", lambda *args: [])
    monkeypatch.setattr(artist_metadata, "_wikipedia_profile", lambda *args, **kwargs: None)
    assert client.get('/api/artist-metadata/search', params={"q": "Example"}).json() == []
    assert client.put(path + '/metadata', json={"provider_id": 17}).status_code == 404

    def unavailable(*args, **kwargs):
        raise requests.Timeout()

    monkeypatch.setattr(artist_metadata, "_lookup", unavailable)
    monkeypatch.setattr(artist_metadata, "_wikipedia_profile", unavailable)
    assert client.get('/api/artist-metadata/search', params={"q": "Example"}).status_code == 502
    assert client.put(path + '/metadata', json={"provider_id": 17}).status_code == 502


def test_rename_keeps_identity_and_old_tags_resolve_to_new_name(editor):
    client, path = editor
    artist_id = path.rsplit("/", 1)[-1]
    original = "Artist Metadata Fixture"
    other = "Featured Musician"
    renamed = "New Display Name"
    album_id = db.resolve_album("Rename fixture", album_artist=original)
    db.add_or_update_track("rename-collab", "rename.mp3", "Collaboration", album_id, original,
                           artist_source=CreditSource("tags", [original, other]))
    old_revision = get_credit_states("track", ["rename-collab"])["rename-collab"]["revision"]
    response = client.put(path + "/name", json={"name": renamed, "expected_name": original})
    assert response.status_code == 200
    assert response.json()["artist"] == {"id": artist_id, "name": renamed}
    assert set(response.json()["affected"]["track_ids"]) == {"metadata-fixture", "rename-collab"}
    assert album_id in response.json()["affected"]["album_ids"]
    assert client.put(path + "/name", json={"name": renamed, "expected_name": original}).status_code == 200
    assert client.put(path + "/name", json={"name": other, "expected_name": renamed}).status_code == 409
    assert client.put(path + "/name", json={"name": "Stale editor", "expected_name": original}).status_code == 409

    db.add_or_update_track("rename-collab", "rename.mp3", "Collaboration", album_id, original,
                           artist_source=CreditSource("tags", [original, other, renamed]))
    detail = client.get(path).json()
    track = next(row for row in detail["popular_tracks"] if row["id"] == "rename-collab")
    assert track["artist"] == f"{renamed}, {other}"
    assert track["artists_revision"] > old_revision
    assert track["artists"][0]["id"] == artist_id
    assert detail["albums"][0]["album_artist"] == renamed
    assert client.get("/api/artists", params={"q": renamed}).json()[0]["id"] == artist_id


def test_search_and_import_russian_wikipedia_profile(editor, monkeypatch):
    client, path = editor
    title = "Пошлая Молли"
    cover = "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Band.jpg/640px-Band.jpg"
    alternate_cover = cover.replace("Band.jpg", "Concert.jpg")
    deezer_cover = "https://cdn-images.dzcdn.net/images/artist/123456789012345678901234567890ab/1000x1000.jpg"
    monkeypatch.setattr(artist_metadata, "_lookup", lambda *args: [])

    def wikipedia(url, *, params=None, **kwargs):
        response = requests.Response()
        response.status_code = 200
        if url == "https://commons.wikimedia.org/w/api.php":
            def file(page_id, title, thumbnail):
                return {"pageid": page_id, "title": title, "imageinfo": [{
                    "thumburl": thumbnail, "mime": "image/jpeg", "extmetadata": {
                    "Artist": {"value": "<a>Photographer</a>"}, "LicenseShortName": {"value": "CC BY-SA 4.0"},
                }}]}

            primary = file(43, "File:Band.jpg", cover)
            alternate = file(44, "File:Concert.jpg", alternate_cover)
            if params.get("generator") == "search":
                pages = [primary, alternate]
            elif params.get("pageids") == 44:
                pages = [alternate]
            else:
                assert params["titles"] == "File:Band.jpg"
                pages = [primary]
            response.json = lambda: {"query": {"pages": pages}}
            return response
        if url in (cover, alternate_cover, deezer_cover):
            assert kwargs["allow_redirects"] is False
            image = io.BytesIO()
            Image.new("RGB", (32, 32)).save(image, "JPEG")
            response._content = image.getvalue()
            response._content_consumed = True
            return response
        if url == "https://api.deezer.com/search/artist":
            response.json = lambda: {"data": [
                {"id": 45, "name": title, "picture_xl": deezer_cover},
                {"id": 99, "name": "Unrelated artist", "picture_xl": deezer_cover.replace("ab/", "cd/")},
            ]}
            return response
        if url == "https://itunes.apple.com/search":
            response.json = lambda: {"results": [
                {"wrapperType": "artist", "artistId": 46, "artistName": title, "primaryGenreName": "Rock"},
            ]}
            return response
        if url == "https://www.wikidata.org/w/api.php":
            response.json = lambda: {"search": []}
            return response
        if url == "https://music.apple.com/us/artist/46":
            raise requests.Timeout()
        assert url == "https://ru.wikipedia.org/w/api.php"
        assert params.get("titles") == title or params.get("pageids") == 42
        response.json = lambda: {"query": {"pages": [
            {"pageid": 42, "ns": 0, "title": title, "extract": "Сведения о группе.", "pageimage": "Band.jpg"},
        ]}}
        return response

    monkeypatch.setattr(artist_metadata.requests, "get", wikipedia)
    rows = client.get("/api/artist-metadata/search", params={"q": title}).json()
    assert [row["provider"] for row in rows] == ["deezer", "wikipedia-ru", "wikimedia-commons", "apple-music"]
    assert rows[-1]["genre"] == "Rock"
    result = rows[1]
    assert result["provider"] == "wikipedia-ru"
    assert result["title"] == title
    assert result["cover_url"] == cover
    payload = {"provider": result["provider"], "provider_id": result["provider_id"]}
    assert client.put(path + "/metadata", json=payload).status_code == 200
    assert client.put(path + "/metadata", json={"provider_id": result["provider_id"]}).status_code == 200
    detail = client.get(path).json()["artist"]
    assert detail["artwork_version"] > 0
    assert detail["portrait_credit"] == {
        "author": "Photographer", "license": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/?curid=43",
    }
    profile = detail["profile"]
    assert profile["biography_ru"] == "Сведения о группе."
    assert profile["source_url"] == "https://ru.wikipedia.org/?curid=42"

    alternate = rows[2]
    assert alternate["cover_url"] == alternate_cover
    response = client.put(path + "/metadata", json={"provider_id": alternate["provider_id"], "include_portrait": True})
    assert response.status_code == 200
    detail = client.get(path).json()["artist"]
    assert detail["portrait_credit"]["url"] == "https://commons.wikimedia.org/?curid=44"
    assert detail["profile"] == profile
    assert client.delete(path + "/artwork").status_code == 200
    assert "portrait_credit" not in client.get(path).json()["artist"]
