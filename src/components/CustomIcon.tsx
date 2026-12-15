import {
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardCheck,
  FileText,
  FolderKanban,
  HeartPulse,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import type { CustomMenuIconKey } from '../types/clinic';

export const CUSTOM_MENU_ICONS: { key: CustomMenuIconKey; label: string }[] = [
  { key: 'ClipboardCheck', label: 'Checklist / SOP' },
  { key: 'CalendarClock', label: 'Jadwal & Shift' },
  { key: 'FileText', label: 'Dokumen & Catatan' },
  { key: 'HeartPulse', label: 'Layanan Medis' },
  { key: 'ShieldCheck', label: 'Kepatuhan & Mutu' },
  { key: 'BookOpen', label: 'Panduan Klinik' },
  { key: 'FolderKanban', label: 'Papan Tugas' },
  { key: 'Building2', label: 'Operasional Unit' },
  { key: 'Link2', label: 'Tautan Eksternal' },
  { key: 'Bell', label: 'Pengumuman' },
];

export function CustomMenuIcon({
  iconKey,
  className = 'w-4 h-4',
}: {
  iconKey: CustomMenuIconKey;
  className?: string;
}) {
  switch (iconKey) {
    case 'ClipboardCheck':
      return <ClipboardCheck className={className} />;
    case 'CalendarClock':
      return <CalendarClock className={className} />;
    case 'Link2':
      return <Link2 className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'HeartPulse':
      return <HeartPulse className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'FolderKanban':
      return <FolderKanban className={className} />;
    case 'Bell':
      return <Bell className={className} />;
    case 'FileText':
    default:
      return <FileText className={className} />;
  }
}
