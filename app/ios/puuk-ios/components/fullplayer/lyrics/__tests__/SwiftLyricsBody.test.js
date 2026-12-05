import React from 'react';
import { act, create } from 'react-test-renderer';
import { parseLyricsResult } from '../../../../offline/lyrics/provider';
import fixture from './fixtures/word_lyrics_synthetic.json';
import SwiftLyricsBody, { hasSwiftLyrics } from '../SwiftLyricsBody';

jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: name => name === 'PuukLyrics' ? {} : null,
  requireNativeViewManager: () => 'NativeLyrics',
}));
jest.mock('../../../../shared/localization/useLanguage', () => ({ useTranslation: () => key => key }));

test('drives the native view with the current player and accepted word timings', () => {
  const player = {};
  const seekTo = jest.fn();
  const parsed = parseLyricsResult({ state: 'ready', payload: { wordLyrics: fixture } }, fixture.trackId);
  let view;
  act(() => {
    view = create(<SwiftLyricsBody parsed={parsed} player={player} sourceAttemptId="B"
      fallbackTime={34} visible smoothScroll seekTo={seekTo} />);
  });
  const props = view.root.findByType('NativeLyrics').props;
  expect(hasSwiftLyrics).toBe(true);
  expect(props.player).toBe(player);
  expect(props.position).toBe(0);
  expect(props.smoothScroll).toBe(true);
  const doc = JSON.parse(props.document);
  expect(doc.mode).toBe('synced');
  expect(doc.rows[2].segments.filter(segment => segment.isWord)).toEqual(
    parsed.lines[2].segments.filter(segment => segment.isWord));
  props.onLinePress({ nativeEvent: { attempt: 'A', time: 4 } });
  props.onLinePress({ nativeEvent: { attempt: 'B', time: 5.2 } });
  expect(seekTo.mock.calls).toEqual([[5.2]]);
  act(() => view.unmount());
});

test('passes plain text, stanzas, loading and missing states to Swift', () => {
  const parsed = parseLyricsResult({ state: 'ready', payload: { plainLyrics: '[Куплет]\n\nТекст' } }, 0);
  let view;
  act(() => { view = create(<SwiftLyricsBody parsed={parsed} />); });
  const document = () => JSON.parse(view.root.findByType('NativeLyrics').props.document);
  expect(document()).toEqual({ mode: 'plain', rows: [
    { type: 'header', text: 'Куплет' }, { type: 'stanza' }, { type: 'lyric', text: 'Текст' },
  ] });
  act(() => view.update(<SwiftLyricsBody parsed={parsed} loading />));
  expect(document().mode).toBe('loading');
  act(() => view.update(<SwiftLyricsBody parsed={parseLyricsResult(null, 0)} />));
  expect(document().mode).toBe('empty');
  act(() => view.unmount());
});
