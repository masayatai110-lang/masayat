import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  Plus,
  Settings,
  Square,
  Trash2,
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import type { CustomMenuRecord, ModuleKey } from '../../types/clinic';
import { sanitizeExternalUrl } from '../../utils/authCrypto';
import { CustomMenuIcon } from '../CustomIcon';

interface CustomMenuViewProps {
  menu: CustomMenuRecord;
  globalSearch: string;
  onNavigateModule: (mod: ModuleKey) => void;
}

export function CustomMenuView({ menu, globalSearch, onNavigateModule }: CustomMenuViewProps) {
  const {
    customMenuEntries,
    isAdminMode,
    saveCustomMenuEntry,
    toggleCustomMenuEntry,
    deleteCustomMenuEntry,
  } = useClinic();

  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newTag, setNewTag] = useState('');
  const [saving, setSaving] = useState(false);

  const entries = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return customMenuEntries
      .filter((item) => item.menuId === menu.id)
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q) ||
          item.tag.toLowerCase().includes(q)
        );
      });
  }, [customMenuEntries, menu.id, globalSearch]);

  const completedCount = entries.filter((e) => e.checked).length;
  const safeExternalUrl = menu.menuType === 'link' ? sanitizeExternalUrl(menu.externalUrl) : null;

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      await saveCustomMenuEntry({
        menuId: menu.id,
        title: newTitle,
        detail: newDetail,
        tag: newTag,
        checked: false,
        updatedBy: '',
      });
      setNewTitle('');
      setNewDetail('');
      setNewTag('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <CustomMenuIcon iconKey={menu.icon} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
              {menu.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {menu.description || 'Menu operasional custom Gili Emergency Medical Clinic'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Akses peran: {menu.allowedRoles.join(', ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {menu.menuType === 'checklist' && (
            <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono tabular-nums text-slate-700">
              {completedCount}/{entries.length} selesai
            </div>
          )}
          {isAdminMode && (
            <button
              type="button"
              onClick={() => onNavigateModule('admin')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Ubah Menu</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary / SOP Instructions */}
      {menu.contentSummary && (
        <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
          {menu.contentSummary}
        </div>
      )}

      {/* External Portal Link Card */}
      {menu.menuType === 'link' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900">Tautan Portal / Sistem Terkait</div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {safeExternalUrl || 'Belum ada URL https:// yang valid dikonfigurasi oleh Admin.'}
            </p>
          </div>
          {safeExternalUrl && (
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors shrink-0"
            >
              <span>Buka Tautan</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      )}

      {/* Add New Entry Form */}
      <form
        onSubmit={handleAddEntry}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
      >
        <div className="text-sm font-semibold text-slate-900">
          {menu.menuType === 'checklist'
            ? 'Tambah Item Checklist Baru'
            : 'Tambah Catatan / Jadwal Baru'}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Judul tugas, jadwal, atau catatan..."
              required
              maxLength={140}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600 focus:bg-white"
            />
          </div>
          <div className="md:col-span-4">
            <input
              type="text"
              value={newDetail}
              onChange={(e) => setNewDetail(e.target.value)}
              placeholder="Detail / instruksi singkat (opsional)"
              maxLength={500}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600 focus:bg-white"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Label / Unit"
              maxLength={60}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600 focus:bg-white"
            />
          </div>
          <div className="md:col-span-1">
            <button
              type="submit"
              disabled={saving || !newTitle.trim()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span className="md:hidden">Tambah</span>
            </button>
          </div>
        </div>
      </form>

      {/* Entries List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada item di menu ini. Tambahkan item baru menggunakan formulir di atas.
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => void toggleCustomMenuEntry(entry.id, !entry.checked)}
                  aria-label={entry.checked ? 'Tandai belum selesai' : 'Tandai selesai'}
                  className="mt-0.5 text-sky-600 hover:text-sky-700 shrink-0"
                >
                  {entry.checked ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0">
                  <div
                    className={`text-sm font-medium ${
                      entry.checked && menu.menuType === 'checklist'
                        ? 'line-through text-slate-400'
                        : 'text-slate-900'
                    }`}
                  >
                    {entry.title}
                  </div>
                  {entry.detail && (
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{entry.detail}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                    {entry.tag && (
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-medium">
                        {entry.tag}
                      </span>
                    )}
                    <span>Diperbarui oleh {entry.updatedBy}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void deleteCustomMenuEntry(entry.id)}
                aria-label="Hapus item"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
