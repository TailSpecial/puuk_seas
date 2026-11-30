// swiftc modules/puuk-lyrics/ios/LyricsDocument.swift tests/lyrics/main.swift -o /tmp/test-lyrics
import Foundation

let json = """
{"mode":"synced","rows":[
  {"time":2,"text":"First voice"},
  {"time":1,"text":"Earlier entry"},
  {"time":2,"text":"Другой 🎶","segments":[
    {"isWord":true,"text":"Другой","startMs":2000,"endMs":3000},
    {"isWord":false,"text":" "},
    {"isWord":true,"text":"🎶","startMs":2500,"endMs":3500}]},
  {"time":null,"text":"Untimed tail"}]}
"""
let doc = try JSONDecoder().decode(LyricsDocument.self, from: Data(json.utf8))
let timeline = LyricsTimeline(rows: doc.rows)
for (time, row) in [(0.0, -1), (1, 1), (2, 2), (60, 2), (1.5, 1), (0, -1)] {
  precondition(timeline.active(at: time) == row)
}
let segments = doc.rows[2].segments!
precondition(doc.rows[2].hasWords && !doc.rows[0].hasWords)
precondition(segments.map(\.text).joined() == doc.rows[2].text)
precondition(segments.map { $0.progress(at: 2750) } == [0.75, 0, 0.25])
precondition(segments.map { $0.progress(at: 3500) } == [1, 0, 1])
precondition(segments.map { $0.progress(at: 2050) } == [0.05, 0, 0])
precondition(LyricsTimeline(rows: []).active(at: 20) == -1)
let plain = try JSONDecoder().decode(LyricsDocument.self, from: Data(
  #"{"mode":"plain","rows":[{"type":"header","text":"Verse"},{"type":"stanza"},{"type":"lyric","text":"Текст"}]}"#.utf8))
precondition(plain.rows.map(\.type) == ["header", "stanza", "lyric"])
precondition(LyricAppearance(row: 0, active: -1, manual: false).opacity == 0.75)
precondition(LyricAppearance(row: 10, active: 0, manual: true).opacity == 1)
precondition(LyricAppearance(row: 1, active: 1, manual: false).scale == 1.03)
precondition(LyricSpring(row: 4, active: 2, manual: false).delay == 0.23)
precondition(LyricSpring(row: 0, active: 2, manual: false).delay == 0.10)
precondition(LyricSpring(row: 5, active: 2, manual: true).delay == 0)
print("Passed lyrics timing, overlap, seek and motion checks.")
