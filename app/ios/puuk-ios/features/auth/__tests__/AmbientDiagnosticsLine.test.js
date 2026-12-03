const mockNativeAmbient = {
  isNativeAmbientAvailable: true,
  getNativeAmbientStatus: jest.fn(() => null),
};

jest.mock('../../catalog/nativeAmbient', () => ({
  get isNativeAmbientAvailable() {
    return mockNativeAmbient.isNativeAmbientAvailable;
  },
  getNativeAmbientStatus: () => mockNativeAmbient.getNativeAmbientStatus(),
}));

import { formatAmbientStatus } from '../AmbientDiagnosticsLine';

describe('formatAmbientStatus', () => {
  beforeEach(() => {
    mockNativeAmbient.isNativeAmbientAvailable = true;
  });

  test('renders pixel readback, MTKView flags, and clean layer status compactly', () => {
    const line = formatAmbientStatus({
      shader: 'ready',
      frames: 701,
      views: 1,
      block: 'inactive',
      lastDrawAgo: 4.6,
      playing: true,
      active: false,
      appActive: true,
      window: true,
      paused: true,
      size: '430x834',
      render: '430x834',
      tex: '430x834',
      primary: '#E04E14',
      px: '#C44217',
      pxTop: '#BF3B1E',
      mtkHidden: false,
      mtkAlpha: 1,
      mtkOpaque: true,
      mtkWin: true,
      hiddenBy: '',
      clippedBy: '',
      coveredBy: '',
      meterSeq: 464,
    });

    expect(line).toContain('px #C44217/#BF3B1E');
    expect(line).toContain('mtk h0 a1 op1 w1');
    expect(line).toContain('слой чист');
    expect(line).not.toContain('tex ');
    expect(line).not.toContain('скрыт ');
    expect(line).not.toContain('обрезан ');
    expect(line).not.toContain('перекрыт ');
  });

  test('surfaces texture mismatch, hiddenBy, clippedBy, and coveredBy diagnostics', () => {
    const line = formatAmbientStatus({
      shader: 'ready',
      frames: 12,
      views: 1,
      size: '430x834',
      render: '430x834',
      tex: '1290x2502',
      px: '#000000',
      pxTop: '#000000',
      mtkHidden: true,
      mtkAlpha: 0.5,
      mtkOpaque: false,
      mtkWin: true,
      hiddenBy: 'RCTViewComponentView(h:0 a:0.50 o:0.50)',
      clippedBy: 'RCTViewComponentView(430x0)',
      coveredBy: 'RCTViewComponentView 0,0 430x834 #000000',
      meterSeq: 0,
    });

    expect(line).toContain('px #000000/#000000');
    expect(line).toContain('tex 1290x2502');
    expect(line).toContain('mtk h1 a0.5 op0 w1');
    expect(line).toContain('скрыт RCTViewComponentView(h:0 a:0.50 o:0.50)');
    expect(line).toContain('обрезан RCTViewComponentView(430x0)');
    expect(line).toContain('перекрыт RCTViewComponentView 0,0 430x834 #000000');
    expect(line).not.toContain('слой чист');
  });
});
