import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type {
  FuelLog,
  MaintenanceLog,
  QuickFuelPrefill,
} from './types/motodash';
import { useMotoStore } from './store/useMotoStore';
import { AppShell } from './components/layout/AppShell';
import { QuickEntrySheet } from './components/fuel/QuickEntrySheet';
import { VehiclePickerModal } from './components/vehicle/VehiclePickerModal';
import { VehicleGarageModal } from './components/vehicle/VehicleGarageModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { HistoryView } from './components/history/HistoryView';
import { MaintenanceView } from './components/maintenance/MaintenanceView';
import { MotoAiChatView } from './components/ai/MotoAiChatView';
import { SettingsView } from './components/settings/SettingsView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const theme = useMotoStore((s) => s.theme);
  const activeTab = useMotoStore((s) => s.activeTab);
  const setActiveTab = useMotoStore((s) => s.setActiveTab);
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const refreshFuelPrices = useMotoStore((s) => s.refreshFuelPrices);

  const [aiSettingsFocusToken, setAiSettingsFocusToken] = useState(0);

  // Quick Entry Sheet states (Add / Edit Fuel & Maintenance)
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryTab, setQuickEntryTab] = useState<'fuel' | 'maintenance'>('fuel');
  const [fuelPrefill, setFuelPrefill] = useState<QuickFuelPrefill | null>(null);
  const [prefillScheduleId, setPrefillScheduleId] = useState<string | null>(null);
  const [editingFuelLog, setEditingFuelLog] = useState<FuelLog | null>(null);
  const [editingMaintenanceLog, setEditingMaintenanceLog] =
    useState<MaintenanceLog | null>(null);

  // Multi-vehicle Garage & 3-Step Picker states
  const [garageOpen, setGarageOpen] = useState(false);
  const [vehiclePickerOpen, setVehiclePickerOpen] = useState(false);
  const [vehiclePickerMode, setVehiclePickerMode] = useState<'replace' | 'add'>(
    'replace'
  );

  // Toast feedback & PWA Install Prompt
  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'error';
  } | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#0B0D12' : '#F3F5F9');
    }
  }, [theme]);

  // Auto-fetch live Vietnam fuel prices on startup (after persist hydration if stale > 6h),
  // when network returns online, or when PWA resumes to foreground after > 6h
  useEffect(() => {
    const triggerBackgroundSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      void refreshFuelPrices(false);
    };

    let unsubHydration: (() => void) | undefined;
    if (useMotoStore.persist.hasHydrated()) {
      triggerBackgroundSync();
    } else {
      unsubHydration = useMotoStore.persist.onFinishHydration(() => {
        triggerBackgroundSync();
      });
    }

    const handleOnline = () => {
      triggerBackgroundSync();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerBackgroundSync();
      }
    };
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      unsubHydration?.();
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
    };
  }, [refreshFuelPrices]);

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      showToast('Đang cài đặt MotoDash lên màn hình chính!');
    }
    setDeferredInstallPrompt(null);
  };

  const showToast = (msg: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message: msg, variant });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === msg ? null : curr));
    }, 3600);
  };

  const resetEntryContext = () => {
    setFuelPrefill(null);
    setPrefillScheduleId(null);
    setEditingFuelLog(null);
    setEditingMaintenanceLog(null);
  };

  const openBlankQuickEntry = (tab: 'fuel' | 'maintenance' = 'fuel') => {
    resetEntryContext();
    setQuickEntryTab(tab);
    setQuickEntryOpen(true);
  };

  const openPrefilledFuelEntry = (prefill: QuickFuelPrefill) => {
    resetEntryContext();
    setQuickEntryTab('fuel');
    setFuelPrefill(prefill);
    setQuickEntryOpen(true);
  };

  const openLogScheduleEntry = (scheduleId: string) => {
    resetEntryContext();
    setQuickEntryTab('maintenance');
    setPrefillScheduleId(scheduleId);
    setQuickEntryOpen(true);
  };

  const openEditFuelEntry = (log: FuelLog) => {
    resetEntryContext();
    setEditingFuelLog(log);
    setQuickEntryOpen(true);
  };

  const openEditMaintenanceEntry = (log: MaintenanceLog) => {
    resetEntryContext();
    setEditingMaintenanceLog(log);
    setQuickEntryOpen(true);
  };

  const openVehiclePickerReplace = () => {
    setVehiclePickerMode('replace');
    setVehiclePickerOpen(true);
  };

  const openVehiclePickerAdd = () => {
    setVehiclePickerMode('add');
    setVehiclePickerOpen(true);
  };

  const openAiKeySettings = () => {
    setActiveTab('settings');
    setAiSettingsFocusToken((n) => n + 1);
  };

  return (
    <MotionConfig reducedMotion="user">
      <AppShell
        onOpenQuickEntry={() => openBlankQuickEntry('fuel')}
        onOpenGarage={() => setGarageOpen(true)}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${activeVehicle?.id ?? 'none'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {activeTab === 'dashboard' && (
              <DashboardView
                onOpenVehiclePicker={openVehiclePickerReplace}
                onOpenFuelEntryWithPrefill={openPrefilledFuelEntry}
                onNotify={showToast}
              />
            )}
            {activeTab === 'history' && (
              <HistoryView
                onEditFuel={openEditFuelEntry}
                onEditMaintenance={openEditMaintenanceEntry}
                onOpenNewEntry={openBlankQuickEntry}
                onDeleted={showToast}
              />
            )}
            {activeTab === 'maintenance' && (
              <MaintenanceView
                onOpenVehiclePicker={openVehiclePickerReplace}
                onLogScheduleDone={openLogScheduleEntry}
                onNotify={showToast}
              />
            )}
            {activeTab === 'ai' && (
              <MotoAiChatView
                onOpenAiSettings={openAiKeySettings}
                onNotify={showToast}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                onOpenVehiclePicker={openVehiclePickerReplace}
                onOpenGarage={() => setGarageOpen(true)}
                onOpenAiChat={() => setActiveTab('ai')}
                focusAiKeyToken={aiSettingsFocusToken}
                onNotify={showToast}
                canInstallPwa={Boolean(deferredInstallPrompt)}
                onInstallPwa={() => void handleInstallPwa()}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <QuickEntrySheet
        open={quickEntryOpen}
        onClose={() => {
          setQuickEntryOpen(false);
          resetEntryContext();
        }}
        activeVehicle={activeVehicle}
        initialTab={quickEntryTab}
        prefill={fuelPrefill}
        prefillScheduleId={prefillScheduleId}
        editingFuelLog={editingFuelLog}
        editingMaintenanceLog={editingMaintenanceLog}
        onSaved={showToast}
      />

      <VehicleGarageModal
        open={garageOpen}
        onClose={() => setGarageOpen(false)}
        onAddNewVehicle={openVehiclePickerAdd}
        onReplaceActiveVehicle={openVehiclePickerReplace}
        onNotify={showToast}
      />

      <VehiclePickerModal
        open={vehiclePickerOpen}
        onClose={() => setVehiclePickerOpen(false)}
        activeVehicle={activeVehicle}
        mode={vehiclePickerMode}
        onCompleted={showToast}
      />

      {/* Non-blocking Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={`fixed bottom-24 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-2xl border bg-slate-950/95 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md lg:bottom-8 ${
              toast.variant === 'error'
                ? 'border-rose-500/45'
                : 'border-teal-500/35'
            }`}
          >
            {toast.variant === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
            )}
            <span className="truncate">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;
