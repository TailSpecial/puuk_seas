// Server and system errors can contain diagnostics in a different language.
export function localizedErrorMessage(message, fallback, language = 'en') {
  return typeof message === 'string' &&
    message.trim() &&
    /[А-Яа-яЁё]/.test(message) === (language === 'ru')
    ? message
    : fallback;
}
