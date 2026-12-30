import React, { useEffect } from 'react';
import { Layout } from '../components/layout/Layout';
import { useThemeStore } from '../store/useThemeStore';
import { useAppStatusStore } from '../store/useAppStatusStore';
import { useDownloadsStore } from '../store/useDownloadsStore';
import { useSchedulerStore } from '../store/useSchedulerStore';
import { useBandwidthStore } from '../store/useBandwidthStore';
import { useNavStore } from '../store/useNavStore';
import { useToastStore } from '../store/useToastStore';
import type { NavSection } from '../types';

const VALID_NAV_SECTIONS = new Set<NavSection>([
  'dashboard',
  'new-download',
  'library',
  'scheduler',
  'browser',
  'search',
  'torrents',
  'games',
  'software',
  'help',
  'account',
  'supported-sites',
  'settings',
]);

export const App: React.FC = () => {
  const initTheme = useThemeStore((state) => state.initTheme);
  const fetchInitialData = useAppStatusStore((state) => state.fetchInitialData);
  const initializeDownloads = useDownloadsStore((state) => state.initializeDownloads);
  const subscribeToEngineEvents = useDownloadsStore((state) => state.subscribeToEngineEvents);
  const fetchSchedules = useSchedulerStore((state) => state.fetchSchedules);
  const subscribeToScheduler = useSchedulerStore((state) => state.subscribeToUpdates);
  const fetchBandwidth = useBandwidthStore((state) => state.fetchBandwidth);
  const fetchTrayStatus = useBandwidthStore((state) => state.fetchTrayStatus);
  const subscribeToBandwidth = useBandwidthStore((state) => state.subscribeToUpdates);
  const setActiveSection = useNavStore((state) => state.setActiveSection);
  const addToast = useToastStore((state) => state.addToast);

  useEffect(() => {
    initTheme();
    void fetchInitialData();
    void initializeDownloads();
    void fetchSchedules();
    void fetchBandwidth();
    void fetchTrayStatus();

    const unsubscribeDownloads = subscribeToEngineEvents();
    const unsubscribeScheduler = subscribeToScheduler();
    const unsubscribeBandwidth = subscribeToBandwidth();
    const unsubscribeNav =
      window.electronAPI?.onNavigateSection?.((section) => {
        if (VALID_NAV_SECTIONS.has(section as NavSection)) {
          setActiveSection(section as NavSection);
        }
      }) ?? (() => {});

    const unsubscribeDownloadEvents =
      window.electronAPI?.onDownloadEvent?.((event) => {
        const name = event.download.fileName || event.download.name || 'Download';
        if (event.type === 'completed') {
          addToast({
            variant: 'success',
            title: 'Download Complete',
            message: name,
          });
        } else if (event.type === 'failed') {
          addToast({
            variant: 'error',
            title: 'Download Failed',
            message: `${name}${event.download.errorMessage ? ` — ${event.download.errorMessage}` : ''}`,
          });
        }
      }) ?? (() => {});

    return () => {
      unsubscribeDownloads();
      unsubscribeScheduler();
      unsubscribeBandwidth();
      unsubscribeNav();
      unsubscribeDownloadEvents();
    };
  }, [
    initTheme,
    fetchInitialData,
    initializeDownloads,
    subscribeToEngineEvents,
    fetchSchedules,
    subscribeToScheduler,
    fetchBandwidth,
    fetchTrayStatus,
    subscribeToBandwidth,
    setActiveSection,
    addToast,
  ]);

  return <Layout />;
};

export default App;
