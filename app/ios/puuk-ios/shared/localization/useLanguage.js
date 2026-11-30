import { useCallback, useSyncExternalStore } from 'react';
import { addSettingsListener, getSettings } from '../storage/settings';

import { translateMessage } from './translations';

const getLanguage = () => getSettings().language;

export function useLanguage() {
  return useSyncExternalStore(addSettingsListener, getLanguage);
}

export function useTranslation() {
  const language = useLanguage();
  return useCallback(
    (key, values) => translateMessage(key, language, values),
    [language],
  );
}
