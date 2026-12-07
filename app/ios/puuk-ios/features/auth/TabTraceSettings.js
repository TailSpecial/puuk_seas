import React, { useState } from 'react';
import { ActionSheetIOS, Alert, Share, Text, TouchableOpacity, View } from 'react-native';
import { experimentLabels, experiments, experiment, selectExperiment, tabTraceReport } from '../../shared/diagnostics/tabTrace';
import styles from './settingsStyles';

export default function TabTraceSettings({ lang }) {
  const ru = lang === 'ru';
  const [next, setNext] = useState(null);
  const labels = experiments.map(mode => experimentLabels[mode][ru ? 0 : 1]);
  const onError = error => Alert.alert(ru ? 'Диагностика' : 'Diagnostics', error.message);
  const choose = () => ActionSheetIOS.showActionSheetWithOptions({
    title: ru ? 'Режим следующего запуска' : 'Next launch mode',
    options: [...labels, ru ? 'Отмена' : 'Cancel'], cancelButtonIndex: experiments.length,
  }, index => {
    const mode = experiments[index];
    if (mode) selectExperiment(mode).then(() => setNext(mode)).catch(onError);
  });
  return (
    <>
      <Text style={styles.sectionHeader}>{ru ? 'ДИАГНОСТИКА ВКЛАДОК' : 'TAB DIAGNOSTICS'}</Text>
      <View style={styles.groupCard}>
        <TouchableOpacity style={styles.rowItem} accessibilityRole="button"
          onPress={() => Share.share({ message: tabTraceReport() }).catch(onError)}>
          <Text style={styles.rowLabel}>{ru ? 'Поделиться отчётом' : 'Share report'}</Text>
        </TouchableOpacity>
        <View style={styles.rowDivider} />
        <TouchableOpacity style={styles.rowItem} accessibilityRole="button" onPress={choose}>
          <Text style={styles.rowLabel}>
            {ru ? 'Следующий запуск' : 'Next launch'} · {labels[experiments.indexOf(next ?? experiment)]}
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}
