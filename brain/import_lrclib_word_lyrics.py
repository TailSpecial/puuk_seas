"""Import word-level karaoke lyrics from LRCLIB into track_word_lyrics (Contract v1)."""
import argparse
import hashlib
import json
import os
import sys
import urllib.request
from typing import Any, Dict, List, Optional

# Allow running directly from brain/ or repo root
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from services.word_lyrics_validator import (
    compute_canonical_revision,
    count_code_points,
    validate_word_lyrics_payload,
)


def _unquote_yaml_scalar(value: str) -> str:
    """Unquotes a single- or double-quoted YAML scalar string."""
    val = value.strip()
    if len(val) >= 2 and val[0] == "'" and val[-1] == "'":
        return val[1:-1].replace("''", "'")
    if len(val) >= 2 and val[0] == '"' and val[-1] == '"':
        return val[1:-1].replace('\\"', '"').replace("\\\\", "\\")
    return val


def parse_lrclib_lyricsfile(lyricsfile: str) -> Dict[str, Any]:
    """Parses LRCLIB's YAML lyricsfile into {'duration_ms': int, 'lines': [...]}."""
    duration_ms = 0
    lines: List[Dict[str, Any]] = []
    current_line: Optional[Dict[str, Any]] = None
    current_word: Optional[Dict[str, Any]] = None
    in_words = False

    for raw_line in lyricsfile.splitlines():
        if not raw_line.strip():
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))
        stripped = raw_line.strip()

        if indent == 2 and stripped.startswith("duration_ms:"):
            duration_ms = int(stripped.split(":", 1)[1].strip())
            continue

        if indent == 0 and stripped.startswith("- text:"):
            current_line = {
                "text": _unquote_yaml_scalar(stripped.split(":", 1)[1]),
                "start_ms": 0,
                "end_ms": 0,
                "words": [],
            }
            lines.append(current_line)
            current_word = None
            in_words = False
            continue

        if current_line is None:
            continue

        if in_words and stripped.startswith("- text:"):
            current_word = {
                "text": _unquote_yaml_scalar(stripped.split(":", 1)[1]),
                "start_ms": 0,
            }
            current_line["words"].append(current_word)
            continue

        if in_words and current_word is not None and stripped.startswith("start_ms:"):
            current_word["start_ms"] = int(stripped.split(":", 1)[1].strip())
            continue

        if indent == 2:
            if stripped.startswith("start_ms:"):
                current_line["start_ms"] = int(stripped.split(":", 1)[1].strip())
            elif stripped.startswith("end_ms:"):
                current_line["end_ms"] = int(stripped.split(":", 1)[1].strip())
            elif stripped == "words:":
                in_words = True
            elif stripped.startswith("text:"):
                current_line["text"] = _unquote_yaml_scalar(stripped.split(":", 1)[1])
            continue

    return {"duration_ms": duration_ms, "lines": lines}


def convert_lrclib_to_contract_v1(
    parsed: Dict[str, Any],
    track_id: str,
    audio_sha256: str,
    duration_ms_override: Optional[int] = None,
) -> Dict[str, Any]:
    """Converts parsed LRCLIB lyricsfile into a validated Contract v1 payload."""
    duration_ms = int(duration_ms_override or parsed.get("duration_ms") or 0)
    if duration_ms <= 0:
        raise ValueError("durationMs must be > 0")

    contract_lines: List[Dict[str, Any]] = []
    for line_idx, raw_line in enumerate(parsed.get("lines") or []):
        text = raw_line.get("text") or ""
        if not text:
            continue

        line_start = max(0, int(raw_line.get("start_ms") or 0))
        line_end = min(duration_ms, int(raw_line.get("end_ms") or 0))
        if line_end <= line_start:
            line_end = min(duration_ms, line_start + 1)
        if line_end <= line_start:
            continue

        raw_words = raw_line.get("words") or []
        contract_words: List[Dict[str, Any]] = []
        cursor = 0
        text_len = count_code_points(text)

        for word_idx, raw_word in enumerate(raw_words):
            word_text = raw_word.get("text") or ""
            stripped_word = word_text.strip()
            if not stripped_word:
                continue

            pos = text.find(stripped_word, cursor)
            if pos == -1:
                pos = text.find(word_text, cursor)
                if pos == -1:
                    continue
                end_pos = min(text_len, pos + count_code_points(word_text))
            else:
                end_pos = min(text_len, pos + count_code_points(stripped_word))

            cursor = end_pos
            w_start = max(line_start, int(raw_word.get("start_ms") or line_start))
            if word_idx + 1 < len(raw_words):
                next_start = int(raw_words[word_idx + 1].get("start_ms") or line_end)
                w_end = min(line_end, max(w_start + 1, next_start))
            else:
                w_end = line_end

            if w_end <= w_start:
                continue

            contract_words.append({
                "id": f"w-{line_idx}-{word_idx}",
                "from": pos,
                "to": end_pos,
                "startMs": w_start,
                "endMs": w_end,
            })

        if not contract_words:
            continue

        contract_lines.append({
            "id": f"l-{line_idx}",
            "text": text,
            "startMs": line_start,
            "endMs": line_end,
            "words": contract_words,
        })

    payload: Dict[str, Any] = {
        "schemaVersion": 1,
        "trackId": str(track_id),
        "audioSha256": audio_sha256,
        "durationMs": duration_ms,
        "lines": contract_lines,
    }
    payload["revision"] = compute_canonical_revision(payload)
    return payload


def fetch_lrclib_by_id(lrclib_id: int, timeout: int = 30) -> Dict[str, Any]:
    """Fetches a full LRCLIB record by ID."""
    req = urllib.request.Request(
        f"https://lrclib.net/api/get/{lrclib_id}",
        headers={"User-Agent": "Puuk/1.0", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _resolve_audio_meta(track: Optional[Dict[str, Any]], override_sha256: Optional[str] = None) -> Dict[str, Any]:
    """Resolves existing track file path, stat signature, and audio sha256."""
    resolved_path = ""
    file_mtime_ns = 0
    file_size = 0
    audio_sha256 = override_sha256

    raw_path = (track or {}).get("file_path") or ""
    if raw_path:
        if os.path.isabs(raw_path) and os.path.isfile(raw_path):
            resolved_path = raw_path
        else:
            from services.media_locations import resolve_existing_file_path
            resolved_path = resolve_existing_file_path(raw_path) or ""

    if resolved_path and os.path.isfile(resolved_path):
        stat = os.stat(resolved_path)
        file_mtime_ns = stat.st_mtime_ns
        file_size = stat.st_size
        if not audio_sha256:
            h = hashlib.sha256()
            with open(resolved_path, "rb") as af:
                for chunk in iter(lambda: af.read(65536), b""):
                    h.update(chunk)
            audio_sha256 = h.hexdigest()

    return {
        "file_path": resolved_path,
        "file_mtime_ns": file_mtime_ns,
        "file_size": file_size,
        "audio_sha256": audio_sha256 or ("0" * 64),
    }


def _build_and_validate_payload(
    lrclib_data: Dict[str, Any],
    track_id: str,
    audio_sha256: str,
    duration_ms_override: Optional[int] = None,
) -> Dict[str, Any]:
    """Parses LRCLIB lyricsfile, converts to Contract v1, and validates."""
    lyricsfile = lrclib_data.get("lyricsfile")
    if not lyricsfile:
        raise ValueError("LRCLIB record does not contain word-level lyricsfile")

    parsed = parse_lrclib_lyricsfile(lyricsfile)
    payload = convert_lrclib_to_contract_v1(
        parsed,
        track_id=track_id,
        audio_sha256=audio_sha256,
        duration_ms_override=duration_ms_override,
    )
    is_valid, err = validate_word_lyrics_payload(
        payload,
        expected_track_id=track_id,
        expected_audio_sha256=audio_sha256,
        verify_revision=True,
    )
    if not is_valid:
        raise ValueError(f"Contract v1 validation failed: {err}")
    return payload


def _persist_word_lyrics(
    track_id: str,
    payload: Dict[str, Any],
    meta: Dict[str, Any],
    lrclib_id: Optional[int] = None,
) -> None:
    """Persists validated Contract v1 payload into track_word_lyrics."""
    import db

    provenance = {"source": "lrclib_lyricsfile"}
    if lrclib_id is not None:
        provenance["lrclib_id"] = lrclib_id

    db.upsert_track_word_lyrics(
        track_id=track_id,
        payload_json=json.dumps(payload, ensure_ascii=False),
        revision=payload["revision"],
        audio_sha256=meta["audio_sha256"],
        file_path=meta["file_path"],
        file_size=meta["file_size"],
        file_mtime_ns=meta["file_mtime_ns"],
        provenance_json=json.dumps(provenance, ensure_ascii=False),
    )


def import_from_lrclib_payload(
    track_id: str,
    lrclib_data: Dict[str, Any],
    lrclib_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Converts a provided LRCLIB payload (with lyricsfile) to Contract v1, validates, and upserts."""
    import db

    track = db.get_track(track_id)
    if not track:
        raise ValueError(f"Track {track_id} not found")

    meta = _resolve_audio_meta(track)
    duration_ms = int(round(float(track.get("duration") or 0) * 1000)) or None
    payload = _build_and_validate_payload(
        lrclib_data,
        track_id=track_id,
        audio_sha256=meta["audio_sha256"],
        duration_ms_override=duration_ms,
    )
    resolved_lrclib_id = lrclib_id if lrclib_id is not None else lrclib_data.get("id")
    _persist_word_lyrics(track_id, payload, meta, lrclib_id=resolved_lrclib_id)
    return {
        "status": "ok",
        "lines": len(payload["lines"]),
        "revision": payload["revision"],
        "audio_sha256": meta["audio_sha256"],
    }


def import_from_lrclib_id(track_id: str, lrclib_id: int, timeout: int = 30) -> Dict[str, Any]:
    """Fetches LRCLIB record by ID, converts to Contract v1, validates, and upserts into DB."""
    lrclib_data = fetch_lrclib_by_id(lrclib_id, timeout=timeout)
    return import_from_lrclib_payload(track_id, lrclib_data, lrclib_id=lrclib_id)


def main() -> None:
    parser = argparse.ArgumentParser(description="Import LRCLIB word-level lyrics into track_word_lyrics.")
    parser.add_argument("--track-id", required=True, help="Target track ID in Puuk DB")
    parser.add_argument("--lrclib-id", type=int, help="LRCLIB track ID to fetch")
    parser.add_argument("--from-json", help="Path to saved LRCLIB JSON response")
    parser.add_argument("--audio-sha256", help="Override audio sha256 (default: computed from track file)")
    parser.add_argument("--duration-ms", type=int, help="Override duration in ms")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print summary without writing to DB")
    args = parser.parse_args()

    if args.from_json:
        with open(args.from_json, "r", encoding="utf-8") as f:
            lrclib_data = json.load(f)
    elif args.lrclib_id:
        lrclib_data = fetch_lrclib_by_id(args.lrclib_id)
    else:
        parser.error("Provide either --lrclib-id or --from-json")

    track = None
    if not args.dry_run or not args.audio_sha256:
        import db
        track = db.get_track(args.track_id)
        if not track and not args.dry_run:
            raise SystemExit(f"Track {args.track_id} not found in DB")

    meta = _resolve_audio_meta(track, override_sha256=args.audio_sha256)
    try:
        payload = _build_and_validate_payload(
            lrclib_data,
            track_id=args.track_id,
            audio_sha256=meta["audio_sha256"],
            duration_ms_override=args.duration_ms,
        )
    except ValueError as e:
        raise SystemExit(str(e))

    if args.dry_run:
        print(f"DRY RUN OK: lines={len(payload['lines'])}, durationMs={payload['durationMs']}, revision={payload['revision'][:12]}...")
        return

    _persist_word_lyrics(args.track_id, payload, meta, lrclib_id=args.lrclib_id or lrclib_data.get("id"))
    print(f"Imported {len(payload['lines'])} word-synced lines for track {args.track_id}")


if __name__ == "__main__":
    main()
