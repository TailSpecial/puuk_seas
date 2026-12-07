import { DEFAULT_ACCENT, deriveAccent, palette } from '../../shared/theme';
import { StyleSheet } from 'react-native';

// Upstream colour roles, mapped onto the shared dark palette.
export const colors = {
  background: palette.background,
  surface: palette.surface,
  dock: palette.surface,
  control: palette.surfaceRaised,
  selected: palette.surfacePressed,
  text: palette.textPrimary,
  secondary: palette.textSecondary,
  separator: palette.hairline,
  outline: palette.glassBorder,
  saveText: deriveAccent(DEFAULT_ACCENT).onAccent,
  danger: palette.danger,
  scrim: palette.scrim,
};

const touchTarget = {
  minHeight: 44,
  alignItems: 'center',
  justifyContent: 'center',
};

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  iconButton: {
    ...touchTarget,
    width: 44,
  },
  headerTitle: {
    flex: 1,
    color: colors.text,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  coverButton: {
    ...touchTarget,
    height: 58,
    width: 58,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outline,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverDetails: {
    flex: 1,
  },
  coverTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  coverAction: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
  },
  coverActionText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  fields: {
    paddingHorizontal: 13,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  field: {
    minHeight: 61,
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  label: {
    color: colors.secondary,
    fontSize: 13,
  },
  fieldInput: {
    color: colors.text,
    padding: 0,
    fontSize: 17,
  },
  artistField: {
    minHeight: 61,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  artistValue: {
    flex: 1,
    gap: 4,
  },
  albumRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  stackedAlbumRow: {
    flexDirection: 'column',
  },
  albumField: {
    flex: 2,
    paddingRight: 8,
  },
  positionField: {
    flex: 1,
    paddingLeft: 12,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.separator,
  },
  stackedPositionField: {
    paddingLeft: 0,
    borderLeftWidth: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  lyricsEditor: {
    flexGrow: 1,
    gap: 10,
  },
  lyricsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
  },
  lyricsTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  lyricsInput: {
    flexGrow: 1,
    minHeight: 224,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outline,
    color: colors.text,
    padding: 12,
    fontSize: 16,
  },
  dock: {
    gap: 9,
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: colors.dock,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  tabs: {
    flexDirection: 'row',
    gap: 3,
    padding: 3,
    backgroundColor: colors.control,
    borderRadius: 12,
  },
  tab: {
    ...touchTarget,
    flex: 1,
    borderRadius: 9,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  selectedTab: {
    backgroundColor: colors.selected,
  },
  tabLabel: {
    color: colors.secondary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  dockActions: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryButton: {
    ...touchTarget,
    flex: 1,
    minHeight: 46,
    gap: 6,
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: colors.control,
  },
  secondaryButtonText: {
    color: colors.text,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  saveButton: {
    ...touchTarget,
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
  },
  saveButtonText: {
    color: colors.saveText,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});
