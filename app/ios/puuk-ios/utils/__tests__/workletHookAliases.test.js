const fs = require('fs');
const path = require('path');

// Reanimated's Babel plugin turns callbacks into worklets only when they are
// passed to a hook by its real name. An alias such as
// `const useSafeX = typeof useAnimatedReaction === 'function' ? ... : ...`
// leaves the callbacks as plain JS functions, and the app aborts on launch
// when the UI runtime calls them (crash 2026-12-03, commit 0a7ed21).
const WORKLET_HOOKS = [
  'useAnimatedReaction',
  'useAnimatedStyle',
  'useAnimatedProps',
  'useDerivedValue',
  'useAnimatedScrollHandler',
  'useFrameCallback',
  'useAnimatedGestureHandler',
].join('|');
const ALIAS = new RegExp(
  String.raw`=\s*(?:typeof\s+(?:${WORKLET_HOOKS})\b|(?:${WORKLET_HOOKS})\s*(?:;|\|\||\?\?|:))`,
  'g',
);

const ROOT = path.resolve(__dirname, '../..');
const TARGETS = ['features', 'components', 'navigation', 'shared', 'hooks', 'App.js'];

function collect(target, out) {
  if (fs.statSync(target).isFile()) {
    if (target.endsWith('.js')) out.push(target);
    return out;
  }
  for (const entry of fs.readdirSync(target)) {
    if (entry === 'node_modules' || entry === '__tests__') continue;
    collect(path.join(target, entry), out);
  }
  return out;
}

test('worklet hooks are never aliased, so their callbacks stay worklets', () => {
  const offenders = [];
  for (const name of TARGETS) {
    const target = path.join(ROOT, name);
    if (!fs.existsSync(target)) continue;
    for (const file of collect(target, [])) {
      const source = fs.readFileSync(file, 'utf8');
      // Whole-file match: the alias often breaks the line right after `=`.
      for (const match of source.matchAll(ALIAS)) {
        const line = source.slice(0, match.index).split('\n').length;
        offenders.push(`${path.relative(ROOT, file)}:${line}`);
      }
    }
  }
  expect(offenders).toEqual([]);
});
