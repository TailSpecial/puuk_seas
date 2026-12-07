# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

Web (`app/web/`, React) and iOS (`app/ios/puuk-ios/`, Expo SDK 58) share one visual language; layout and interaction follow each platform. iOS is the lead client for current design work.

## Users

One owner. Puuk is a personal music library for a single person, hosted on their own server. When the owner opens the app, the usual job is to start music fast: one tap on `your mix`, a recent track, or a genre mix.

## Product Purpose

A personal music ecosystem: the owner collects tracks (Spotify and YouTube downloads through a Telegram bot), Puuk scans and stores them, and the clients stream them with personal recommendations (“Моя Волна” / `your mix`). Success is music playing within seconds of opening the app, chosen well for the moment.

## Positioning

The library is entirely the owner's own files on the owner's own server, and recommendations come from vectors of that library alone (Qdrant), not a streaming catalogue. Nothing in the app is promoted, licensed, or editorial.

## Operating Context

- Phone in hand, often on the go; offline playback from downloaded tracks with locally saved recommendations.
- New music arrives through the Telegram bot; skipped playlist items are listed in `/downloads` there.
- Launch never waits for the network: cached session and data open instantly, sync runs in the background with a header indicator.

## Capabilities and Constraints

- Home (iOS) contains: `your mix` card (starts My Wave), personal genre mixes, recently listened, and the full track list. All four stay on Home.
- Library tab: Favourites and Downloaded cards, recently listened rail, saved albums and playlists grid.
- Full player with cover-coloured background, line-synced LRC lyrics, queue mode, playback speed 0.75–1.5×.
- Original audio files are never modified; loudness normalisation is applied on the fly.
- Russian and English UI; tab titles in the top bar are lowercase; the wave card is called `your mix` in every language.

## Brand Commitments

- Dark theme only.
- Default accent coral `#FF8A65`, user-selectable presets and custom colour.
- Liquid Glass / frosted / solid material for system surfaces (dock, mini player, panels).
- Cover colour lives in the full player; navigation and library stay neutral dark.
- Apple Music is the reference for motion quality, not for look.

## Evidence on Hand

No real cover art or listening data is checked into the repo for design use; mockups use synthetic covers and track names, labelled as such.

## Product Principles

1. Music first: one tap from opening to sound.
2. Never block on the network; the cache is the truth until sync says otherwise.
3. The owner's library is the whole world; no filler, promotion, or editorial content.
4. Calm, neutral chrome; colour belongs to the music.

## Accessibility & Inclusion

Dynamic Type, Reduce Motion, Reduce Transparency (solid material), 44 pt touch targets, labelled icon buttons.
