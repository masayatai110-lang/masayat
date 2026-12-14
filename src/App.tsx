import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CashierView } from './components/modules/CashierView';
import { EmrView } from './components/modules/EmrView';
import { GoogleSheetsView } from './components/modules/GoogleSheetsView';
import { LaboratoryView } from './components/modules/LaboratoryView';
import { OverviewView } from './components/modules/OverviewView';
import { PharmacyView } from './components/modules/PharmacyView';
import { RegistrationView } from './components/modules/RegistrationView';
import { getRoleAccess } from './config/roleAccess';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import type { ModuleKey } from './types/clinic';

function ClinicWorkspace() {
  const { picRole } = useClinic();
  const roleAccess = getRoleAccess(picRole);

  const [activeModule, setActiveModule] = useState<ModuleKey>('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [emrTargetMr, setEmrTargetMr] = useState<string | null>(null);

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

  return (
    <AppShell
      activeModule={effectiveModule}
      onSelectModule={handleSelectModule}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
    >
      {effectiveModule === 'overview' && (
        <OverviewView
          onSelectModule={handleSelectModule}
          onOpenEmrPatient={handleOpenEmrPatient}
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
    </AppShell>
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
