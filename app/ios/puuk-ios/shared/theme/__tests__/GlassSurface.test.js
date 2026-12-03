import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Text, View } from 'react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { ThemeProvider, GlassSurface } from '..';
import { translucentTint } from '../GlassSurface';

jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));

describe('native glass', () => {
  let tree;
  const surface = (props) => (
    <ThemeProvider>
      <GlassSurface {...props}>
        <Text>Action</Text>
      </GlassSurface>
    </ThemeProvider>
  );
  const glasses = () =>
    tree.root.findAllByType(View).filter((v) => v.props.glassEffectStyle);

  beforeEach(() => {
    jest.useFakeTimers();
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    isLiquidGlassAvailable.mockReturnValue(true);
    jest
      .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
      .mockResolvedValue(false);
  });
  afterEach(() => {
    if (tree) act(() => tree.unmount());
    tree = null;
    jest.useRealTimers();
    isLiquidGlassAvailable.mockReturnValue(false);
    jest.restoreAllMocks();
  });

  it('reserves clear for controls over media and preserves optional scheme and tint', async () => {
    await act(async () => {
      tree = TestRenderer.create(surface({}));
    });
    expect(glasses()[0].props).toMatchObject({
      glassEffectStyle: 'regular',
      colorScheme: 'auto',
      isInteractive: false,
    });
    act(() =>
      tree.update(
        surface({
          variant: 'control',
          overMedia: true,
          colorScheme: 'light',
          tintColor: '#123',
        }),
      ),
    );
    expect(glasses()[0].props).toMatchObject({
      glassEffectStyle: 'clear',
      colorScheme: 'light',
      tintColor: 'rgba(17, 34, 51, 0.32)',
    });
  });

  it('reverses an exit in the same native view and cancels pending removal', async () => {
    await act(async () => {
      tree = TestRenderer.create(surface({ visible: true }));
    });
    const glass = glasses()[0];
    act(() => glass.props.onLayout({}));
    act(() => tree.update(surface({ visible: false })));
    expect(glass.props.glassEffectStyle.style).toBe('none');
    expect(glass.props.accessibilityElementsHidden).toBe(true);
    act(() => tree.update(surface({ visible: true })));
    act(() => jest.advanceTimersByTime(1000));
    expect(glasses()[0]).toBe(glass);
    expect(glass.props.glassEffectStyle).toMatchObject({
      style: 'regular',
      animate: true,
    });
  });

  it('shows and removes the material immediately with Reduce Motion', async () => {
    let changeMotion;
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockImplementation((event, listener) => {
        if (event === 'reduceMotionChanged') changeMotion = listener;
        return { remove: jest.fn() };
      });
    AccessibilityInfo.isReduceMotionEnabled.mockResolvedValue(true);
    await act(async () => {
      tree = TestRenderer.create(surface({ visible: false }));
    });
    expect(glasses()).toHaveLength(0);
    act(() => tree.update(surface({ visible: true })));
    expect(glasses()[0].props.glassEffectStyle).toMatchObject({
      style: 'regular',
      animate: false,
    });
    act(() => glasses()[0].props.onLayout({}));
    act(() => changeMotion(false));
    expect(glasses()[0].props.glassEffectStyle).toMatchObject({
      style: 'regular',
      animate: true,
    });
    act(() => changeMotion(true));
    act(() => tree.update(surface({ visible: false })));
    act(() => changeMotion(false));
    expect(glasses()).toHaveLength(0);
  });
});

describe('translucentTint', () => {
  it('turns opaque hex cover colors into translucent rgba tints', () => {
    expect(translucentTint('#E07A8F')).toBe('rgba(224, 122, 143, 0.32)');
    expect(translucentTint('#abc')).toBe('rgba(170, 187, 204, 0.32)');
  });

  it('keeps colors that already carry alpha and ignores missing tints', () => {
    expect(translucentTint('rgba(1, 2, 3, 0.5)')).toBe('rgba(1, 2, 3, 0.5)');
    expect(translucentTint(undefined)).toBeUndefined();
  });
});
