const fs = require('fs');
const path = require('path');

// React Native 0.88 removed StyleSheet.absoluteFillObject. Using it silently
// yields `undefined`, so overlays collapse to zero height (the native Home
// background rendered 701 frames into a 430x0 clipped wrapper). Use
// StyleSheet.absoluteFill instead.
const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['features', 'components', 'shared', 'navigation', 'hooks', 'offline', 'utils'];

function collect(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      collect(full, out);
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('no source file uses the removed StyleSheet.absoluteFillObject', () => {
  const files = DIRS.flatMap((dir) => collect(path.join(ROOT, dir), []));
  files.push(path.join(ROOT, 'App.js'));
  const offenders = files.filter(
    (file) => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('absoluteFillObject'),
  );
  expect(offenders.map((file) => path.relative(ROOT, file))).toEqual([]);
});
