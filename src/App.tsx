import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StaffAuthModal } from './components/StaffAuthModal';
import { AdminMenuView } from './components/modules/AdminMenuView';
import { CashierView } from './components/modules/CashierView';
import { CustomMenuView } from './components/modules/CustomMenuView';
import { EmrView } from './components/modules/EmrView';
import { GoogleSheetsView } from './components/modules/GoogleSheetsView';
import { LaboratoryView } from './components/modules/LaboratoryView';
import { OverviewView } from './components/modules/OverviewView';
import { PharmacyView } from './components/modules/PharmacyView';
import { RegistrationView } from './components/modules/RegistrationView';
import { getEffectiveRoleAccess } from './config/roleAccess';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import type { ModuleKey } from './types/clinic';

function ClinicWorkspace() {
  const {
    picRole,
    moduleOverrides,
    customMenus,
    isAdminMode,
    isScreenLocked,
  } = useClinic();
  const roleAccess = getEffectiveRoleAccess(picRole, moduleOverrides, customMenus, isAdminMode);

  const [activeModule, setActiveModule] = useState<ModuleKey>('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [emrTargetMr, setEmrTargetMr] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'staff' | 'admin'>('staff');

  useEffect(() => {
    if (!roleAccess.allowedModules.includes(activeModule)) {
      setActiveModule(roleAccess.defaultModule);
    }
  }, [roleAccess, activeModule]);

  const effectiveModule = roleAccess.allowedModules.includes(activeModule)
    ? activeModule
    : roleAccess.defaultModule;

  const handleSelectModule = (mod: ModuleKey) => {
    if (roleAccess.allowedModules.includes(mod)) {
      setActiveModule(mod);
    }
  };

  const handleOpenEmrPatient = (mrNumber: string) => {
    if (!roleAccess.canOpenEmr) return;
    setEmrTargetMr(mrNumber);
    setActiveModule('emr');
  };

  const handleOpenAuthModal = (tab: 'staff' | 'admin' = 'staff') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  if (isScreenLocked) {
    return (
      <StaffAuthModal
        open={true}
        onClose={() => undefined}
        asLockScreen={true}
        initialTab="staff"
      />
    );
  }

  const activeCustomMenu = effectiveModule.startsWith('custom:')
    ? customMenus.find((m) => `custom:${m.id}` === effectiveModule) ?? null
    : null;

  return (
    <>
      <AppShell
        activeModule={effectiveModule}
        onSelectModule={handleSelectModule}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        onOpenAuthModal={handleOpenAuthModal}
      >
        {effectiveModule === 'overview' && (
          <OverviewView
            onSelectModule={handleSelectModule}
            onOpenEmrPatient={handleOpenEmrPatient}
            onOpenAuthModal={handleOpenAuthModal}
          />
        )}
        {effectiveModule === 'registration' && (
          <RegistrationView
            globalSearch={globalSearch}
            onNavigateModule={handleSelectModule}
            onOpenEmrPatient={handleOpenEmrPatient}
          />
        )}
        {effectiveModule === 'emr' && (
          <EmrView
            globalSearch={globalSearch}
            selectedMrFromExternal={emrTargetMr}
            onNavigateModule={handleSelectModule}
          />
        )}
        {effectiveModule === 'laboratory' && (
          <LaboratoryView globalSearch={globalSearch} />
        )}
        {effectiveModule === 'pharmacy' && (
          <PharmacyView globalSearch={globalSearch} />
        )}
        {effectiveModule === 'cashier' && (
          <CashierView globalSearch={globalSearch} />
        )}
        {effectiveModule === 'sheets' && (
          <GoogleSheetsView globalSearch={globalSearch} />
        )}
        {effectiveModule === 'admin' && (
          <AdminMenuView onNavigateModule={handleSelectModule} />
        )}
        {activeCustomMenu && (
          <CustomMenuView
            menu={activeCustomMenu}
            globalSearch={globalSearch}
            onNavigateModule={handleSelectModule}
          />
        )}
      </AppShell>

      <StaffAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialTab={authModalTab}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicProvider>
        <ClinicWorkspace />
      </ClinicProvider>
    </ErrorBoundary>
  );
}
