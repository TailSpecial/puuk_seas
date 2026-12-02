# iOS: обновление визуального языка и кастомизация — контракт (2026-12-03)

Рабочий контракт для параллельной реализации. Все исполнители пишут код против описанного здесь API; менять сигнатуры можно только через координатора. Пути относительно `app/ios/puuk-ios/`.

Исходные решения: [DESIGN.md](DESIGN.md) — только тёмная тема; динамическая палитра обложки только в полном плеере, навигация и медиатека нейтральные; раздел «Оформление и кастомизация iOS — 2026-12-03». Обязательно соблюдать уже принятые решения из DESIGN.md: медиатека (2026-12-02: карточки «Избранное»/«Скачанное», лента «Недавно прослушанное», сетка сохранённого с фильтрами), очередь как режим полного плеера (2026-11-07/10), сетевой индикатор слева от профиля в шапке (2026-11-05), заголовки вкладок в верхней панели со строчной буквы, карточка «Моей Волны» — `your mix`. Редизайн меняет материал, цвет, типографику и ритм — не компоновку и не сценарии, зафиксированные этими решениями.

## Цель

Интерфейс выглядит свежо и современно в духе iOS 26: настоящий Liquid Glass на системных поверхностях, чистая типографическая шкала, единые отступы и радиусы. Пользователь может частично настроить внешний вид, не ломая читаемость.

## Кастомизация (настройки)

Хранятся в `shared/storage/settings.js` (`DEFAULT_SETTINGS`, существующий механизм `addSettingsListener`).

| Ключ | Значения | По умолчанию | Действие |
|---|---|---|---|
| `accentColor` | hex | `#FF8A65` | Акцент: активная вкладка, индикаторы воспроизведения, лайк, прогресс, основные кнопки |
| `glassMaterial` | `'liquid'` \| `'frosted'` \| `'solid'` | `'liquid'` | Материал стеклянных поверхностей |
| `miniPlayerCoverTint` | boolean | `false` | Лёгкий оттенок цвета обложки на стекле мини-плеера (только мини-плеер; навигация остаётся нейтральной) |

Готовые акценты (`ACCENT_PRESETS`): Коралл `#FF8A65`, Персиковый `#FFDAB9` (прежний акцент по умолчанию), Янтарь `#FFB547`, Лайм `#B8F25C`, Мята `#4FE3C1`, Небо `#5AC8FA`, Ирис `#8B7CFF`, Роза `#FF6B9A`. Плюс произвольный цвет через существующий `features/auth/AccentPalette.js`.

Разрешение материала (`resolvedMaterial`):
1. Включено «Понижение прозрачности» (`AccessibilityInfo.isReduceTransparencyEnabled` + событие `reduceTransparencyChanged`) → `'solid'`.
2. `glassMaterial === 'liquid'`, но `isLiquidGlassAvailable()` из `expo-glass-effect` = false (iOS < 26, Android, Jest) → `'frosted'`.
3. Иначе — выбранное значение.

## Модуль `shared/theme/`

```js
// shared/theme/tokens.js
export const palette = {
  background: '#000000',     // фон экранов
  surface: '#0E0E10',        // карточки, строки-группы
  surfaceRaised: '#17171A',  // поднятые поверхности, sheet-фон в solid
  surfacePressed: '#1F1F23',
  hairline: 'rgba(255,255,255,0.08)',
  glassBorder: 'rgba(255,255,255,0.12)',
  glassShine: 'rgba(255,255,255,0.22)',
  textPrimary: 'rgba(255,255,255,0.96)',
  textSecondary: 'rgba(255,255,255,0.64)',
  textTertiary: 'rgba(255,255,255,0.38)',
  danger: '#FF5A5F',
  warning: '#FFC24B',
  success: '#4FE3A1',
  scrim: 'rgba(0,0,0,0.55)',
};
export const radii = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, full: 9999, artwork: 8, artworkLarge: 14 };
export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, xxxl: 40, gutter: 20 };
export const typography = {          // SF Pro (system). Все — объекты стиля Text.
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4 },
  title1:     { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  title2:     { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  title3:     { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 },
  headline:   { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body:       { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.1 },
  callout:    { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  subhead:    { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  footnote:   { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption:    { fontSize: 11, lineHeight: 13, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
};
export const motion = {
  spring: { damping: 28, stiffness: 220, mass: 0.8 },   // пространственные переходы (WWDC23, уже используется)
  springSnappy: { damping: 24, stiffness: 320, mass: 0.6 },
  press: { scale: 0.96, duration: 120 },
};
export const ACCENT_PRESETS = [ /* coral (default), peach #FFDAB9, amber, lime, mint, sky, iris, rose */ ];
export const DEFAULT_ACCENT = '#FF8A65';

// shared/theme/accent.js
export function deriveAccent(hex) // → { accent, accentStrong, accentSoft, accentGlow, onAccent }
//   accentSoft = 14% alpha (фон чипов/выделения), accentGlow = 45% alpha, accentStrong = темнее на ~12% (нажатие/градиент),
//   onAccent = '#000' или '#FFF' по контрасту (WCAG). Некорректный hex → DEFAULT_ACCENT.

// shared/theme/ThemeProvider.js
export function ThemeProvider({ children })   // оборачивает App; подписан на настройки и Reduce Transparency
export function useTheme()  // → { colors: { ...palette, ...deriveAccent(accentColor) }, radii, spacing, typography, motion,
                            //     material: resolvedMaterial, preferences: { accentColor, glassMaterial, miniPlayerCoverTint },
                            //     liquidGlassAvailable: boolean }
export function useThemedStyles(factory)  // factory(theme) → StyleSheet.create(...), мемоизация по theme

// shared/theme/GlassSurface.js
export default function GlassSurface({
  variant = 'panel',     // 'chrome' (док, мини-плеер) | 'panel' (sheets, меню, модалки) | 'control' (круглые/капсульные кнопки)
  interactive = false,   // liquid: isInteractive у GlassView
  tintColor,             // необязательный оттенок (liquid: tintColor; frosted/solid: полупрозрачная подложка ≤ 18% alpha)
  radius,                // borderRadius; по умолчанию chrome=full, panel=lg, control=full
  style, children, ...viewProps
})
//   liquid  → GlassView (expo-glass-effect), glassEffectStyle 'regular' ('clear' не используем для текста)
//   frosted → BlurView (expo-blur) tint 'systemChromeMaterialDark' (chrome/control) или 'systemMaterialDark' (panel),
//             intensity ~80, + подложка rgba(18,18,20,0.55), рамка glassBorder hairline, верхний блик glassShine 1px
//   solid   → View surfaceRaised + рамка hairline
//   Всегда overflow:'hidden' и borderRadius на контейнере; children рендерятся поверх материала.

export function GlassGroup({ spacing, style, children })  // liquid → GlassContainer; иначе обычный View
export * from './tokens'; // shared/theme/index.js реэкспортирует всё выше
```

## Правила для всех исполнителей

- Новые цвета, радиусы, отступы и размеры шрифта брать из `useTheme()`/`tokens`. Не вводить новых hex-литералов в затронутых файлах (исключение — данные/градиенты артворков, которые и так генеративные).
- Акцент — только через `colors.accent*`, не через `getSettings().accentColor` напрямую.
- Не менять логику воспроизведения, жестов, очереди, API и офлайна. Задача визуальная.
- Читаемость: текст и иконки на стекле — минимум `textSecondary`; кнопки с иконками имеют `accessibilityLabel`; touch-область ≥ 44pt; поддерживать Dynamic Type (не отключать `allowFontScaling`, для хрома можно `maxFontSizeMultiplier` 1.3).
- Reduce Motion: декоративное движение отключается, переходы состояний остаются.
- Expo SDK 58: перед использованием API сверяться с https://docs.expo.dev/versions/v58.0.0/ (в т.ч. `sdk/glass-effect`, `sdk/blur-view`).
- Качество: `D:/puuk-main/.claude/skills/impeccable/reference/ios.md` и `D:/puuk-main/.claude/skills/impeccable/reference/craft-floor.md` — обязательная планка для UI-правок (только чтение; в D:/puuk-main ничего не менять).
- Git: репозиторий `D:/puuk-fresh`, ветка `feat/ios-liquid-glass-refresh`. Не коммитить, не делать stash/reset/checkout; параллельно работают другие исполнители — не трогать файлы вне своего списка.
- Известные падения до начала работы: `utils/__tests__/patchExpoAudio.test.js` (67 тестов, не связано с UI) и нестабильный по таймауту при полном прогоне `features/library/__tests__/TrackEditScreen.test.js` (отдельно проходит).
- Проверка: `npx jest <затронутые тесты>` и `npx eslint <затронутые файлы>` в `app/ios/puuk-ios`. Визуальная проверка на устройстве недоступна (Windows) — так и написать в отчёте.

## Задачи

| ID | Область | Файлы-владельцы | Исполнитель |
|---|---|---|---|
| T1 | Тема, GlassSurface, настройки, экран «Внешний вид» | `shared/theme/**`, `shared/storage/settings.js`, `App.js` (только обёртка ThemeProvider), `features/auth/AppearanceSettings.js` (встроен в `SettingsScreen.js`), `features/auth/SettingsScreen.js`, `features/auth/SettingsPage.js`, `features/auth/settingsStyles.js`, `features/auth/AccentPalette.js`, `shared/localization/translations.js`, `package.json`, `package-lock.json`, `app.json`, `jest.setup.js` | Готово (Codex gpt-6.2-astra; перенесено координатором) |
| T2 | Плавающий стеклянный док, мини-плеер, шапка | `navigation/MainTabs.js`, `components/fullplayer/MiniPlayerBar.js`, `components/fullplayer/MiniPlayerTrackCard.js`, мини-плеерные стили в `components/fullplayer/playerStyles.js`, `shared/components/AppHeader.js`, `shared/components/SyncHeaderIndicator.js` | Gemini 4 Neon (Antigravity) |
| T3 | Экраны контента | `features/catalog/**` (кроме `YourMixCard.js`), `features/search/**`, `features/library/**`, `features/albums/**`, `features/playlists/PlaylistScreen.js`, `features/artists/ArtistScreen.js`, `features/downloads/**` | Gemini 4 Neon (Antigravity) |
| T4 | Стеклянные панели и меню | `shared/components/TrackContextMenuModal.js`, `TrackRowMenu.js`, `EntityPreviewMenu.js`, `AlbumPreviewMenu.js`, `SyncStatusModal.js`, `features/playlists/AddToPlaylistModal.js`, `features/playlists/PlaylistTrackMenu.js`, `components/fullplayer/QueuePanel.js`, `components/QueueItem.js`, `components/fullplayer/PlaybackSpeedControl.js`, `components/fullplayer/PlayerNetworkBanner.js`, `components/fullplayer/TrackLoadingBadge.js` | Gemini 4 Neon (Antigravity) |

T2–T4 стартуют после T1.
