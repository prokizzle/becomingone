import { useColorScheme as useColorSchemeCore } from 'react-native';

// RN 0.88 reports only 'light', 'dark' or null; 'unspecified' is gone (SAT-154).
export const useColorScheme = (): 'light' | 'dark' | null => useColorSchemeCore();
