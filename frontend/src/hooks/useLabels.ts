import { useContext } from 'react';
import { LabelsContext, type LabelsContextValue } from '../context/LabelsContext';

/** The user's labels and the actions on them. */
export function useLabels(): LabelsContextValue {
  const labels = useContext(LabelsContext);
  if (!labels) throw new Error('useLabels must be used inside <LabelsProvider>');
  return labels;
}
