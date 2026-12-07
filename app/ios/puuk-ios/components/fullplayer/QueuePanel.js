import { useTranslation } from '../../shared/localization/useLanguage';
import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import Animated, { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { GestureDetector, FlatList } from 'react-native-gesture-handler';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import QueueItem from '../QueueItem';
import ArtistSelector from '../../shared/components/ArtistSelector';
import ShuffleIcon from '../../shared/components/ShuffleIcon';
import PlayerArtistLine from './PlayerArtistLine';
import PlayerHeader from './PlayerHeader';
import playerStyles, { QUEUE_COVER_SIZE, PLAYER_HEADER_CONTENT_GAP } from './playerStyles';
import { getTrackId } from '../../shared/domain/trackAdapter';
import { GlassGroup, GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import { queueKey } from '../../utils/queueIdentity';

const DraggedCell = createContext(null);
const REPEAT_MODE_KEYS = { off: 'repeatOff', all: 'repeatAll', one: 'repeatOne' };
const QUEUE_ICON_PATHS = {
  repeat:
    'M2 11V9a3 3 0 0 1 3-3h16m-3-3 3 3-3 3M22 13v2a3 3 0 0 1-3 3H3m3-3-3 3 3 3',
  autoplay:
    'M14.75 9.25c1-1.15 2.05-1.75 3.5-1.75a4.5 4.5 0 0 1 0 9c-2.25 0-3.75-1.65-6.25-4.5S8 7.5 5.75 7.5a4.5 4.5 0 0 0 0 9c1.45 0 2.5-.6 3.5-1.75',
  clear:
    'M3 5.5h16M3 10.5h9M3 15.5h5 ' +
    'M14 20l-3.1-3.1a1 1 0 0 1 0-1.4l5.8-5.8a1 1 0 0 1 1.4 0l3.6 3.6a1 1 0 0 1 0 1.4L16.4 20H14Z ' +
    'M13.2 13.2l5 5M16.4 20H22',
};

function QueueActionIcon({ name, active }) {
  const { colors } = useTheme();
  const size = name === 'autoplay' ? 26 : 24;
  const color = active ? colors.onAccent : colors.textPrimary;
  if (name === 'shuffle') return <ShuffleIcon size={size} color={color} />;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={name === 'clear' ? 1.8 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={QUEUE_ICON_PATHS[name]} />
    </Svg>
  );
}

function QueueCell({ index, style, children, ...props }) {
  const draggedIndex = useContext(DraggedCell);
  return (
    <View
      {...props}
      collapsable={false}
      style={[style, { zIndex: draggedIndex === index ? 10 : 0 }]}
    >
      {children}
    </View>
  );
}

const QueueRow = React.memo(function QueueRow({
  item, index, previous, next,
  playTrack, moveTrack, removeTrack,
  ...presentation
}) {
  const move = (delta) => {
    const target = delta < 0 ? previous : next;
    if (target) moveTrack?.(queueKey(item), queueKey(target));
  };
  return (
    <QueueItem
      {...presentation}
      item={item}
      onPress={() => playTrack(item, { source: 'queue', queueIndex: index })}
      onRemove={() => removeTrack?.(queueKey(item))}
      onMove={move}
      canMoveUp={Boolean(previous)}
      canMoveDown={Boolean(next)}
    />
  );
});

const QUEUE_MASK = (
  <LinearGradient
    colors={['black', 'black', 'transparent']}
    locations={[0, 0.92, 1]}
    style={StyleSheet.absoluteFill}
  />
);

function ModeButton({ label, icon, active, onPress, badge, disabled }) {
  const { colors, radii } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      style={[styles.mode, disabled && styles.modeDisabled]}
    >
      <GlassSurface
        variant="control"
        interactive={!disabled}
        radius={radii.md}
        tintColor={active ? undefined : colors.scrim}
        style={styles.modeSurface}
      >
        {active && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.modeActiveFill]}
          />
        )}
        <QueueActionIcon name={icon} active={active} />
        {badge && <Text style={styles.badge}>{badge}</Text>}
      </GlassSurface>
    </TouchableOpacity>
  );
}

function QueuePanel({
  queueAnimatedStyle,
  isQueueVisible,
  queueHeaderSwipeGesture,
  upNextQueue = [],
  playTrack,
  currentTrack,
  onArtistPress,
  onAlbumPress,
  onCloseQueue,
  onClose,
  menuActions,
  handleMenuAction,
  playbackRate,
  onCoverLayout,
  controls = {},
}) {
  const translate = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const styles = useThemedStyles(createStyles);
  const canClearQueue = upNextQueue.length > 0 && Boolean(controls.clear);
  const { fontScale } = useWindowDimensions();
  const rowHeight = Math.max(70, 56 * fontScale + 14);
  const list = useRef(null);
  const scroll = useRef(0);
  const viewport = useRef(0);
  const drag = useRef(null);
  const dragScroll = useSharedValue(0);
  const [preview, setPreview] = useState(null);
  const [hasOpenedQueue, setHasOpenedQueue] = useState(isQueueVisible);
  const showQueueContent = isQueueVisible || hasOpenedQueue;
  const latest = useRef(upNextQueue);
  latest.current = upNextQueue;
  const latestControls = useRef(controls);
  latestControls.current = controls;

  useEffect(() => {
    if (isQueueVisible) setHasOpenedQueue(true);
  }, [isQueueVisible]);

  const cancelDrag = useCallback(() => {
    drag.current = null;
    dragScroll.value = 0;
    setPreview(null);
  }, [dragScroll]);
  useEffect(() => {
    cancelDrag();
  }, [upNextQueue, isQueueVisible, cancelDrag]);
  useEffect(
    () => () => {
      drag.current = null;
    },
    [],
  );

  const startDrag = useCallback(
    (item) => {
      const from = latest.current.indexOf(item);
      if (from < 0) return;
      drag.current = {
        item,
        from,
        to: from,
        scroll: scroll.current,
        translation: 0,
      };
      dragScroll.value = 0;
      setPreview({ from, to: from });
    },
    [dragScroll],
  );
  const updateDrag = useCallback(
    (item, translation) => {
      const active = drag.current;
      if (!active || active.item !== item) return;
      active.translation = translation;
      const relativeY = active.from * rowHeight + translation - active.scroll;
      const maxOffset = Math.max(
        0,
        latest.current.length * rowHeight - viewport.current,
      );
      let offset = scroll.current;
      if (relativeY < 50) offset = Math.max(0, offset - 10);
      else if (relativeY > viewport.current - rowHeight - 50)
        offset = Math.min(maxOffset, offset + 10);
      if (offset !== scroll.current) {
        scroll.current = offset;
        dragScroll.value = offset - active.scroll;
        list.current?.scrollToOffset({ offset, animated: false });
      }
      const to = Math.max(
        0,
        Math.min(
          latest.current.length - 1,
          active.from +
            Math.round((translation + offset - active.scroll) / rowHeight),
        ),
      );
      if (to !== active.to) {
        active.to = to;
        setPreview({ from: active.from, to });
      }
    },
    [rowHeight, dragScroll],
  );
  const isDragging = !!preview;
  useEffect(() => {
    if (!isDragging) return;
    const timer = setInterval(() => {
      const active = drag.current;
      if (active) updateDrag(active.item, active.translation);
    }, 32);
    return () => clearInterval(timer);
  }, [isDragging, updateDrag]);
  const endDrag = useCallback(
    (item, commit) => {
      const active = drag.current;
      if (active?.item === item && commit) {
        const target = latest.current[active.to];
        if (target) latestControls.current.move?.(queueKey(item), queueKey(target));
      }
      cancelDrag();
    },
    [cancelDrag],
  );

  const handleListLayout = useCallback((event) => {
    viewport.current = event.nativeEvent.layout.height;
  }, []);
  const handleListScroll = useCallback((event) => {
    scroll.current = event.nativeEvent.contentOffset.y;
    if (drag.current) dragScroll.value = scroll.current - drag.current.scroll;
  }, [dragScroll]);
  const getItemLayout = useCallback((_data, index) => ({
    length: rowHeight,
    offset: index * rowHeight,
    index,
  }), [rowHeight]);
  const { move, remove, autoplayEnabled, repeatMode } = controls;
  const reduceMotion = useReducedMotion();
  const [exits, setExits] = useState([]);
  const finishExit = useCallback(exit => {
    setExits(current => current.includes(exit) ? current.filter(row => row !== exit) : current);
  }, []);
  const removeRow = useCallback(key => {
    if (!remove) return;
    const queue = latest.current;
    const index = queue.findIndex(track => queueKey(track) === key);
    if (index < 0) return;
    const next = queue[index + 1];
    const exit = { item: queue[index], key, index, nextKey: next && queueKey(next), fadeOnly: reduceMotion };
    setExits(current => [...current.filter(row => row.key !== key), exit]);
    remove(key);
  }, [remove, reduceMotion]);

  // Keep the original keyed cell mounted until its visible height reaches zero.
  // Playback, taps and dragging still address indices in the live queue.
  const displayQueue = useMemo(() => {
    if (!exits.length) return upNextQueue;
    const rows = [...upNextQueue];
    for (let i = exits.length - 1; i >= 0; i--) {
      const exit = exits[i];
      if (rows.some(track => queueKey(track) === exit.key)) continue;
      const next = exit.nextKey ? rows.findIndex(track => queueKey(track) === exit.nextKey) : -1;
      rows.splice(next < 0 ? Math.min(exit.index, rows.length) : next, 0, exit.item);
    }
    return rows;
  }, [upNextQueue, exits]);
  const emptyList = useMemo(() => (
    <View style={styles.empty}>
      <Ionicons name={autoplayEnabled ? 'infinite' : 'list-outline'} size={32} color={colors.textSecondary} />
      <Text style={styles.emptyTitle}>{translate('queueEmpty')}</Text>
      <Text style={styles.emptyText}>
        {repeatMode !== 'off'
          ? translate('queueEmptyRepeat')
          : autoplayEnabled
            ? translate('queueEmptyAutoplay')
            : translate('queueEmptyPlayNext')}
      </Text>
    </View>
  ), [autoplayEnabled, repeatMode, translate, colors.textSecondary, styles]);

  const renderItem = useCallback(({ item, index: displayIndex }) => {
    const index = exits.length ? upNextQueue.indexOf(item) : displayIndex;
    const exit = index < 0 ? exits.find(row => row.item === item) : null;
    const from = preview?.from;
    const to = preview?.to;
    let shift = 0;
    if (from < to && index > from && index <= to) shift = -rowHeight;
    if (from > to && index >= to && index < from) shift = rowHeight;
    return (
      <QueueRow
        item={item}
        exit={exit}
        onExitEnd={finishExit}
        index={index}
        previous={upNextQueue[index - 1]}
        next={upNextQueue[index + 1]}
        playTrack={playTrack}
        moveTrack={move}
        removeTrack={removeRow}
        onArtistPress={onArtistPress}
        onAlbumPress={onAlbumPress}
        rowHeight={rowHeight}
        dragging={from === index}
        dragScroll={dragScroll}
        shift={shift}
        onDragStart={startDrag}
        onDragUpdate={updateDrag}
        onDragEnd={endDrag}
      />
    );
  }, [preview, rowHeight, upNextQueue, exits, finishExit, playTrack, move, removeRow, onArtistPress,
    onAlbumPress, dragScroll, startDrag, updateDrag, endDrag]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, queueAnimatedStyle]}
      pointerEvents={isQueueVisible ? 'auto' : 'none'}
      accessibilityElementsHidden={!isQueueVisible}
    >
      <View style={styles.container}>
        <GestureDetector gesture={queueHeaderSwipeGesture}>
          <Animated.View>
            {showQueueContent && (
              <View style={styles.headerOverlay} pointerEvents="box-none">
                <PlayerHeader
                  styles={playerStyles}
                  handleClose={onClose}
                  displayTitle={currentTrack?.title}
                  menuActions={menuActions}
                  handleMenuAction={handleMenuAction}
                />
              </View>
            )}
            <View style={{ height: 11 + PLAYER_HEADER_CONTENT_GAP }} pointerEvents="none" />
            <View
              style={styles.nowPlaying}
              onLayout={(event) => {
                const { x, y, height } = event.nativeEvent.layout;
                onCoverLayout?.({ x, y: y + (height - QUEUE_COVER_SIZE) / 2, width: QUEUE_COVER_SIZE, height: QUEUE_COVER_SIZE });
              }}
            >
              <TouchableOpacity
                onPress={onCloseQueue}
                accessibilityRole="button"
                accessibilityLabel={translate('backToCover')}
              >
                {/* The full player's existing cover moves into this hit area. */}
                <View style={styles.currentCover} />
              </TouchableOpacity>
              <View style={styles.currentInfo}>
                <Text numberOfLines={1} style={styles.currentTitle}>
                  {currentTrack?.title}
                </Text>
                <PlayerArtistLine playbackRate={playbackRate}>
                  <ArtistSelector
                    entity={currentTrack}
                    identity={getTrackId(currentTrack)}
                    display={currentTrack?.artist}
                    onSelect={onArtistPress}
                    onAlbumSelect={onAlbumPress}
                    controlStyle={playerStyles.artistButton}
                    textStyle={styles.currentArtist}
                    numberOfLines={1}
                    triggerTestID="queue-artist-button"
                  />
                </PlayerArtistLine>
              </View>
            </View>
          </Animated.View>
        </GestureDetector>
        {showQueueContent && (
          <>
            <GlassGroup spacing={spacing.sm} style={styles.modes}>
              <ModeButton
                label={
                  controls.shuffleEnabled
                    ? translate('disableShuffle')
                    : translate('shuffleQueue')
                }
                icon="shuffle"
                active={controls.shuffleEnabled}
                onPress={controls.toggleShuffle}
                disabled={upNextQueue.length < 2 && !controls.shuffleEnabled}
              />
              <ModeButton
                label={translate('repeatMode', {
                  mode: translate(REPEAT_MODE_KEYS[controls.repeatMode] ?? 'repeatOff'),
                })}
                icon="repeat"
                badge={controls.repeatMode === 'one' ? '1' : null}
                active={controls.repeatMode && controls.repeatMode !== 'off'}
                onPress={controls.cycleRepeatMode}
              />
              <ModeButton
                label={
                  controls.autoplayEnabled
                    ? translate('disableAutoplay')
                    : translate('enableAutoplay')
                }
                icon="autoplay"
                active={controls.autoplayEnabled}
                onPress={controls.toggleAutoplay}
              />
              <TouchableOpacity
                onPress={controls.clear}
                disabled={!canClearQueue}
                accessibilityRole="button"
                accessibilityLabel={translate('clearQueue')}
                accessibilityState={{ disabled: !canClearQueue }}
                style={[
                  styles.clearQueue,
                  !canClearQueue && styles.modeDisabled,
                ]}
              >
                <GlassSurface
                  variant="control"
                  interactive={canClearQueue}
                  radius={radii.md}
                  tintColor={colors.scrim}
                  style={styles.modeSurface}
                >
                  <QueueActionIcon name="clear" />
                </GlassSurface>
              </TouchableOpacity>
            </GlassGroup>
            <DraggedCell.Provider value={preview?.from}>
              <GlassSurface
                variant="panel"
                radius={radii.lg}
                tintColor={colors.scrim}
                style={styles.listSurface}
                testID="queue-list-surface"
              >
                <MaskedView style={styles.list} maskElement={QUEUE_MASK}>
                  <FlatList
                    ref={list}
                    data={displayQueue}
                    extraData={preview}
                    keyExtractor={queueKey}
                    CellRendererComponent={QueueCell}
                    scrollEnabled={!preview}
                    removeClippedSubviews={false}
                    onLayout={handleListLayout}
                    onScroll={handleListScroll}
                    scrollEventThrottle={16}
                    getItemLayout={exits.length ? undefined : getItemLayout}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={emptyList}
                    renderItem={renderItem}
                  />
                </MaskedView>
              </GlassSurface>
            </DraggedCell.Provider>
            {controls.undoMessage && (
              <GlassSurface
                variant="panel"
                radius={radii.md}
                tintColor={colors.scrim}
                style={styles.notice}
                accessibilityLiveRegion="polite"
                testID="queue-undo-notice"
              >
                <View style={styles.noticeContent}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={18}
                    color={colors.success}
                    style={styles.noticeIcon}
                  />
                  <Text style={styles.noticeText} numberOfLines={1}>
                    {controls.undoMessage}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={controls.undo}
                  style={styles.undo}
                  accessibilityRole="button"
                >
                  <Text style={styles.undoText}>{translate('undo')}</Text>
                </TouchableOpacity>
              </GlassSurface>
            )}
          </>
        )}
      </View>
    </Animated.View>
  );
}

export default React.memo(QueuePanel);

const createStyles = ({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    container: { flex: 1, paddingBottom: spacing.xxs },
    headerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
    nowPlaying: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: spacing.sm,
      paddingRight: 140,
      gap: spacing.sm,
    },
    currentCover: {
      width: QUEUE_COVER_SIZE,
      height: QUEUE_COVER_SIZE,
    },
    currentInfo: { flex: 1, minWidth: 0 },
    currentTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    currentIcon: {
      marginRight: spacing.xxs,
    },
    currentTitle: {
      ...playerStyles.titleText,
      fontSize: 19,
      lineHeight: 24,
      color: colors.accent,
      flexShrink: 1,
      textShadowColor: colors.scrim,
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 4,
    },
    currentArtist: {
      ...playerStyles.artistText,
      fontSize: 15,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    like: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modes: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
    mode: {
      flex: 1,
      height: 44,
    },
    clearQueue: {
      width: 44,
      height: 44,
    },
    modeSurface: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
    },
    modeActiveFill: {
      backgroundColor: colors.accent,
      borderRadius: radii.md,
    },
    modeDisabled: { opacity: 0.4 },
    badge: {
      ...typography.caption,
      fontWeight: '800',
      color: colors.onAccent,
      marginLeft: 2,
    },
    listSurface: {
      flex: 1,
      paddingHorizontal: spacing.xs,
    },
    list: { flex: 1 },
    listContent: { paddingTop: spacing.xxs, paddingBottom: spacing.xl, flexGrow: 1 },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.md,
      gap: spacing.xs,
    },
    emptyTitle: { ...typography.headline, color: colors.textPrimary },
    emptyText: {
      ...typography.subhead,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    notice: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      minHeight: 44,
    },
    noticeContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: spacing.xs,
    },
    noticeIcon: {
      marginRight: spacing.xs,
    },
    noticeText: {
      ...typography.subhead,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    undo: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: spacing.sm,
      justifyContent: 'center',
      alignItems: 'center',
    },
    undoText: {
      ...typography.callout,
      fontWeight: '600',
      color: colors.accent,
    },
  });
