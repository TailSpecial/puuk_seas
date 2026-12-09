# Приёмка жанровых миксов G6

Проверка интегрированной рабочей копии по [плану](GENRE_MIXES_ORCHESTRATION_PLAN.md) и [контракту](GENRE_MIXES_CONTRACT.md). Изменения не деплоились.

## Результаты

| Область | Команда / путь | Результат |
| --- | --- | --- |
| Brain: эффективные жанры, рекомендации, офлайн-волна, genre mixes | `cd brain && ./venv/bin/python -m pytest -q test_effective_genres_recommendations.py test_personalized_recommendations.py test_offline_wave.py test_genre_mixes.py` | **51 passed**. PyJWT login, холодный профиль, Qdrant недоступен/не нужен для запуска, поиск алиасов, страничный проход, повтор запроса, устаревшие курсоры и родительские исключения покрыты целевыми тестами. |
| Brain: loopback HTTP | Uvicorn на `127.0.0.1:8765`, `PUUK_DB_PATH=/tmp/puuk-g6-loopback.db`; логин и запросы через `urllib` | **Успешно.** Изолированный пользователь `g6_acceptance`; каталог: Jungle=2, Электроника=3; A имеет Jungle и Drum & Bass, F без жанра и заблокированный G отсутствуют. Jungle вернул `[g6-A, g6-B]`; повтор первого запроса вернул идентичный JSON; родитель после исключения A/B вернул только `[g6-C]`. Сервер остановлен. |
| iOS поиск, экраны, каталог, навигация, настройки, офлайн и плеер | `cd app/ios/puuk-ios && npm test -- --runInBand SearchScreen usePlayerController QueuePanel GenreMixesSection GenreMixScreens genreMixes MainTabs SettingsScreen offline` | **22 suites, 355 tests passed.** Jest сообщил об открытых async handles после завершения; команда завершила наборы успешно. |
| iOS главная, lifecycle, интеграционный плеер и офлайн-индекс | `npm test -- --runInBand HomeScreen usePlayerController.integration QueuePanel GenreMixScreens SearchScreen MainTabs sessionLifecycle GenreMixesSection SettingsScreen index.test` | **10 suites, 185 tests passed.** Открытые async handles отмечены Jest после прохождения. Включены реальные SQLite тесты локальной проекции: доступность скачанных A/D, удаление доступного файла, владелец аккаунта и повторное открытие БД. |
| Исправление продолжения и renderer trace | `npm test -- --runInBand usePlayerController.integration FullPlayerControlsAndMenu GenreMixJourney.integration SearchScreen index.test` | **5 suites, 138 tests passed.** Новый renderer тест прошёл и записал маршрут ниже. |

## Проверенные сценарии

- Порядок ручной очереди: тест контроллера наблюдает `A → D → B`, где D поставлен вручную, а микс продолжается после него. При повторном запросе страницы сохраняются `run_id` и cursor; при переходе к родителю передаются ID уже сыгранных треков.
- Страничность и завершение: целевые тесты проверяют пустой ответ, одну и несколько страниц, продолжение при выключенной ∞, repeat-one и repeat-all на границе страницы, отсутствие запроса родителя при выключенной ∞ или режиме stop, а также отключение автоподбора общей волны.
- Устаревшие ответы и предложения: очистка очереди/смена источника отклоняет поздний ответ; предложение продолжения отклоняет неверный и уже снятый offer. Обнаружен и устранён обход: UI передавал `continueGenreMix` без `offerId`; теперь FullPlayer передаёт `genreContinuation.offerId`, App его прокидывает, контроллер отвергает вызов без точного совпадения. Тест проверяет пропущенный, неверный и соответствующий ID.
- Поиск и возврат: SearchScreen разрешает локальное русское имя и английский алиас в один стиль, пустой запрос показывает каталог, секции семейства упорядочены по наполненности. Back из страницы стиля оставляет список стилей на стеке навигации. Основные компоненты и route callbacks прошли React renderer trace.
- Главная и обычное воспроизведение: прошли HomeScreen, MainTabs, QueuePanel и интеграционные тесты `usePlayerController`; изменений логики главной волны не требовалось.
- Offline cold boot / смена профиля: проверена проводка App. Загрузка жанрового каталога зависит от `currentUser?.id` и поколения auth; при восстановлении локальная сессия активируется до установки пользователя, а эффект каталога стартует после этого изменения состояния. Offline catalog дополнительно проверяет владельца, origin и актуальность activation. Lifecycle и офлайн-тесты прошли; полное приложение на устройстве после холодного старта отдельно не запускалось.

## Renderer trace и ограничения устройства

[GENRE_MIXES_RENDERER_TRACE.json](GENRE_MIXES_RENDERER_TRACE.json) — переносимая запись последовательности Search → family → styles → style → Play → Back. Она получена тестом `react-test-renderer` на реальных SearchScreen и GenreMix экранах; адаптер маршрутов воспроизводит имена и параметры из MainTabs/RootNavigator. Это трасса взаимодействий, **не видеозапись и не визуальный снимок**, и она не запускает нативный React Navigation стек.

В среде отсутствуют `xcrun` и `xcodebuild`; доступного iPhone или симулятора и отдельного настроенного iOS device runner нет. Поэтому онлайн/авиарежим на устройстве, смена языка и Reduce Motion на iOS не проверялись. Полная native сборка не запускалась, paid build и деплой не выполнялись.
