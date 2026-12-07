const fs = require('fs');
const path = require('path');

const manager = path.resolve(
  __dirname, '..', 'node_modules', '@react-native-segmented-control',
  'segmented-control', 'ios', 'RNCSegmentedControlManager.m',
);
const original = '  return [RNCSegmentedControl new];';
const replacement = [
  '  RNCSegmentedControl *control = [RNCSegmentedControl new];',
  '  control.apportionsSegmentWidthsByContent = YES;',
  '  return control;',
].join('\n');

const source = fs.readFileSync(manager, 'utf8');
if (!source.includes(replacement)) {
  if (!source.includes(original)) {
    throw new Error('Cannot locate the UISegmentedControl factory');
  }
  fs.writeFileSync(manager, source.replace(original, replacement));
}
