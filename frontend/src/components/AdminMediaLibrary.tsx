import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Monitor,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import { SITE_MEDIA_SLOTS } from '../data/siteCatalog';
import {
  BuiltInMediaAsset,
  MediaAsset,
  MediaAssetType,
  MediaCategory,
  MediaLibraryResponse,
  SnackItem,
  Station,
} from '../types';

const CATEGORIES: MediaCategory[] = [
  'STATION',
  'SNACK',
  'GAME',
  'PASS',
  'BANNER',
  'VIDEO',
  'OTHER',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface UnifiedMediaEntry {
  key: string;
  uploadedId?: number;
  isUploaded: boolean;
  title: string;
  category: MediaCategory;
  mediaType: MediaAssetType;
  url: string;
  fileSize?: number;
  originalFilename?: string;
  uploadedBy?: string;
}

function toUnifiedList(library: MediaLibraryResponse): UnifiedMediaEntry[] {
  const uploaded: UnifiedMediaEntry[] = library.uploaded.map((a) => ({
    key: `up-${a.id}`,
    uploadedId: a.id,
    isUploaded: true,
    title: a.title,
    category: a.category,
    mediaType: a.mediaType,
    url: a.url,
    fileSize: a.fileSize,
    originalFilename: a.originalFilename,
    uploadedBy: a.uploadedBy,
  }));

  const builtIn: UnifiedMediaEntry[] = library.builtIn.map((b) => ({
    key: b.id,
    isUploaded: false,
    title: b.title,
    category: b.category,
    mediaType: b.mediaType,
    url: b.url,
  }));

  return [...uploaded, ...builtIn];
}

interface AdminMediaLibraryProps {
  library: MediaLibraryResponse;
  stations: Station[];
  snackItems: SnackItem[];
  onRefresh: () => Promise<void> | void;
}

export const AdminMediaLibrary: React.FC<AdminMediaLibraryProps> = ({
  library,
  stations,
  snackItems,
  onRefresh,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<MediaCategory>('STATION');
  const [uploading, setUploading] = useState(false);

  const [scope, setScope] = useState<'ALL' | 'UPLOADED' | 'BUILTIN'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | MediaAssetType>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MediaCategory>('ALL');
  const [search, setSearch] = useState('');

  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<UnifiedMediaEntry | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<MediaCategory>('OTHER');

  const [assigningEntry, setAssigningEntry] = useState<UnifiedMediaEntry | null>(null);
  const [assignStationId, setAssignStationId] = useState<string>('');
  const [assignSnackId, setAssignSnackId] = useState<string>('');
  const [assignSlotKey, setAssignSlotKey] = useState<string>(SITE_MEDIA_SLOTS[0]?.slotKey ?? 'intro-hero');
  const [assignBusy, setAssignBusy] = useState(false);

  const [uploadTarget, setUploadTarget] = useState<string>('');
  const [showSiteSlotsPanel, setShowSiteSlotsPanel] = useState(false);
  const [slotPickerKey, setSlotPickerKey] = useState<string | null>(null);

  const activeSlots = library.slots ?? {};
  const allEntries = useMemo(() => toUnifiedList(library), [library]);

  const usageByUrl = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of stations) {
      if (!s.imageUrl) continue;
      const list = map.get(s.imageUrl) ?? [];
      list.push(`Station: ${s.code}`);
      map.set(s.imageUrl, list);
    }
    for (const item of snackItems) {
      if (!item.imageUrl) continue;
      const list = map.get(item.imageUrl) ?? [];
      list.push(`Café: ${item.name}`);
      map.set(item.imageUrl, list);
    }
    for (const def of SITE_MEDIA_SLOTS) {
      const currentUrl = activeSlots[def.slotKey] || def.defaultUrl;
      const list = map.get(currentUrl) ?? [];
      list.push(`${def.group}: ${def.label.replace(/^[^—]+—\s*/, '')}`);
      map.set(currentUrl, list);
    }
    return map;
  }, [stations, snackItems, activeSlots]);

  const filteredEntries = useMemo(() => {
    const term = search.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (scope === 'UPLOADED' && !entry.isUploaded) return false;
      if (scope === 'BUILTIN' && entry.isUploaded) return false;
      if (typeFilter !== 'ALL' && entry.mediaType !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) return false;
      if (!term) return true;
      return `${entry.title} ${entry.category} ${entry.url} ${entry.originalFilename ?? ''}`
        .toLowerCase()
        .includes(term);
    });
  }, [allEntries, scope, typeFilter, categoryFilter, search]);

  const handleChooseFile = (file: File | null) => {
    setBannerErr(null);
    setBannerMsg(null);
    setSelectedFile(file);
    if (file) {
      const stripped = file.name.replace(/\.[^/.]+$/, '');
      if (!uploadTitle.trim()) setUploadTitle(stripped);
      if (file.type.startsWith('video/')) setUploadCategory('VIDEO');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setBannerErr('Choose an image or MP4/WebM video file first.');
      return;
    }
    setBannerErr(null);
    setBannerMsg(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (uploadTitle.trim()) formData.append('title', uploadTitle.trim());
      formData.append('category', uploadCategory);

      const { data } = await api.post<MediaAsset>('/admin/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      let appliedSummary = '';
      if (uploadTarget && data.mediaType === 'IMAGE') {
        if (uploadTarget.startsWith('slot:')) {
          const slotKey = uploadTarget.slice(5);
          await api.patch('/admin/media/slots', { slotKey, imageUrl: data.url });
          const slotLabel = SITE_MEDIA_SLOTS.find((d) => d.slotKey === slotKey)?.label ?? slotKey;
          appliedSummary = ` and applied to ${slotLabel}`;
        } else if (uploadTarget.startsWith('station:')) {
          const stId = uploadTarget.slice(8);
          await api.patch(`/admin/stations/${stId}/media`, { imageUrl: data.url });
          const st = stations.find((s) => String(s.id) === stId);
          appliedSummary = ` and applied to station ${st ? st.code : `#${stId}`}`;
        } else if (uploadTarget.startsWith('snack:')) {
          const snkId = uploadTarget.slice(6);
          await api.patch(`/admin/snacks/${snkId}/media`, { imageUrl: data.url });
          const snk = snackItems.find((s) => String(s.id) === snkId);
          appliedSummary = ` and applied to "${snk ? snk.name : `#${snkId}`}"`;
        }
      }

      setBannerMsg(`Uploaded "${data.title}" (${data.url}) to Media Library${appliedSummary}.`);
      setSelectedFile(null);
      setUploadTitle('');
      setUploadTarget('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed.';
      setBannerErr(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (id: number) => {
    setBannerErr(null);
    try {
      await api.patch(`/admin/media/${id}`, {
        title: editTitle.trim(),
        category: editCategory,
      });
      setEditingId(null);
      setBannerMsg('Updated media details.');
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not update media item.';
      setBannerErr(msg);
    }
  };

  const handleDelete = async (entry: UnifiedMediaEntry) => {
    if (!entry.uploadedId) return;
    const refs = usageByUrl.get(entry.url) ?? [];
    const warning =
      refs.length > 0
        ? `This file is currently used by ${refs.join(', ')}. Delete anyway?`
        : `Delete "${entry.title}" permanently from Media Library?`;
    if (!window.confirm(warning)) return;

    setBannerErr(null);
    setBannerMsg(null);
    try {
      await api.delete(`/admin/media/${entry.uploadedId}`);
      setBannerMsg(`Deleted "${entry.title}".`);
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not delete media asset.';
      setBannerErr(msg);
    }
  };

  const handleCopy = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setBannerMsg(`Media URL: ${url}`);
    }
  };

  const openAssignModal = (entry: UnifiedMediaEntry) => {
    setAssigningEntry(entry);
    setAssignStationId(stations[0] ? String(stations[0].id) : '');
    setAssignSnackId(snackItems[0] ? String(snackItems[0].id) : '');
    setAssignSlotKey(SITE_MEDIA_SLOTS[0]?.slotKey ?? 'intro-hero');
  };

  const assignToSiteSlot = async (slotKey: string, imageUrl: string, entryTitle?: string) => {
    setAssignBusy(true);
    setBannerErr(null);
    try {
      await api.patch('/admin/media/slots', { slotKey, imageUrl });
      const label = SITE_MEDIA_SLOTS.find((d) => d.slotKey === slotKey)?.label ?? slotKey;
      setBannerMsg(`Updated "${label}"${entryTitle ? ` using "${entryTitle}"` : ''}.`);
      setAssigningEntry(null);
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not update site banner / game image.';
      setBannerErr(msg);
    } finally {
      setAssignBusy(false);
    }
  };

  const resetSiteSlot = async (slotKey: string) => {
    setAssignBusy(true);
    setBannerErr(null);
    try {
      await api.delete('/admin/media/slots', { params: { slotKey } });
      const label = SITE_MEDIA_SLOTS.find((d) => d.slotKey === slotKey)?.label ?? slotKey;
      setBannerMsg(`Reset "${label}" back to its default image.`);
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not reset site slot.';
      setBannerErr(msg);
    } finally {
      setAssignBusy(false);
    }
  };

  const assignToStation = async () => {
    if (!assigningEntry || !assignStationId) return;
    setAssignBusy(true);
    setBannerErr(null);
    try {
      const target = stations.find((s) => String(s.id) === assignStationId);
      await api.patch(`/admin/stations/${assignStationId}/media`, {
        imageUrl: assigningEntry.url,
      });
      setBannerMsg(
        `Assigned "${assigningEntry.title}" to station ${target ? target.code : `#${assignStationId}`}.`
      );
      setAssigningEntry(null);
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not assign image to station.';
      setBannerErr(msg);
    } finally {
      setAssignBusy(false);
    }
  };

  const assignToSnack = async () => {
    if (!assigningEntry || !assignSnackId) return;
    setAssignBusy(true);
    setBannerErr(null);
    try {
      const target = snackItems.find((s) => String(s.id) === assignSnackId);
      await api.patch(`/admin/snacks/${assignSnackId}/media`, {
        imageUrl: assigningEntry.url,
      });
      setBannerMsg(
        `Assigned "${assigningEntry.title}" to café item "${target ? target.name : `#${assignSnackId}`}".`
      );
      setAssigningEntry(null);
      await onRefresh();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not assign image to café item.';
      setBannerErr(msg);
    } finally {
      setAssignBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Upload Card */}
      <form
        onSubmit={handleUpload}
        className="rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Upload className="w-5 h-5 text-indigo-600" />
              Upload Media Asset
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload high-res images (JPG, PNG, WEBP, GIF) or arena clips (MP4, WEBM up to 20 MB) to reuse across Stations and Café items.
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EEF3FB] border border-[#DCE5F2] text-slate-700">
            {library.uploaded.length} Uploaded • {library.builtIn.length} Built-in
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            handleChooseFile(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition ${
            dragActive
              ? 'border-indigo-500 bg-indigo-50'
              : 'border-[#CBD7EA] bg-[#F4F7FC] hover:border-indigo-400 hover:bg-[#EEF3FB]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,image/*,video/mp4,video/webm"
            className="hidden"
            onChange={(e) => handleChooseFile(e.target.files?.[0] ?? null)}
          />
          {selectedFile ? (
            <div className="space-y-1">
              <div className="text-sm font-bold text-indigo-700">{selectedFile.name}</div>
              <div className="text-xs text-slate-500">
                {formatBytes(selectedFile.size)} • Click or drop another file to replace
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-sm font-semibold text-slate-800">
                Drag &amp; drop an image or video here, or click to browse
              </div>
              <div className="text-xs text-slate-500">
                JPG, PNG, WEBP, GIF, MP4, WEBM • Max 20 MB
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Asset Title
            </label>
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. GTA VI Arena Banner"
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Category
            </label>
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as MediaCategory)}
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Apply Immediately To (Optional)
            </label>
            <select
              value={uploadTarget}
              onChange={(e) => setUploadTarget(e.target.value)}
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Keep in Library Only</option>
              <optgroup label="Intro Hero, Games & Site Banners">
                {SITE_MEDIA_SLOTS.map((slot) => (
                  <option key={slot.slotKey} value={`slot:${slot.slotKey}`}>
                    {slot.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Arena Stations">
                {stations.map((s) => (
                  <option key={s.id} value={`station:${s.id}`}>
                    Station: {s.code} — {s.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Café Menu Items">
                {snackItems.map((s) => (
                  <option key={s.id} value={`snack:${s.id}`}>
                    Café: {s.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white transition"
          >
            {uploading ? 'Uploading...' : 'Upload to Library'}
          </button>
        </div>

        {bannerMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs sm:text-sm text-emerald-700">
            {bannerMsg}
          </div>
        )}
        {bannerErr && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs sm:text-sm text-rose-700">
            {bannerErr}
          </div>
        )}
      </form>

      {/* Collapsible Intro Hero, Games & Site Banners Placement Manager */}
      <div className="rounded-2xl border border-[#DCE5F2] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSiteSlotsPanel((prev) => !prev)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#EEF3FB] transition"
        >
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-indigo-600" />
            <span className="text-sm font-bold text-slate-900">
              Intro Hero, Games &amp; Banner Placements ({SITE_MEDIA_SLOTS.length})
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline">
              — Customize banners on Home, Intro Games, Station &amp; Snack Carousels
            </span>
          </div>
          {showSiteSlotsPanel ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showSiteSlotsPanel && (
          <div className="p-4 pt-2 border-t border-[#DCE5F2] grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {SITE_MEDIA_SLOTS.map((slot) => {
              const currentUrl = activeSlots[slot.slotKey] || slot.defaultUrl;
              const isOverridden = Boolean(activeSlots[slot.slotKey]);
              return (
                <div
                  key={slot.slotKey}
                  className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={currentUrl}
                      alt={slot.label}
                      className="w-14 h-10 rounded-lg object-cover border border-[#CBD7EA] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                        {slot.group}
                        {isOverridden ? ' • Custom' : ''}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate" title={slot.label}>
                        {slot.label.replace(/^[^—]+—\s*/, '')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSlotPickerKey(slot.slotKey)}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-[#CBD7EA] text-[11px] font-semibold text-indigo-700"
                    >
                      Change
                    </button>
                    {isOverridden && (
                      <button
                        type="button"
                        onClick={() => resetSiteSlot(slot.slotKey)}
                        title="Reset to default image"
                        className="p-1.5 rounded-lg bg-white hover:bg-amber-50 border border-[#CBD7EA] text-amber-700"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'UPLOADED', 'BUILTIN'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  scope === s
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:bg-[#EEF3FB]'
                }`}
              >
                {s === 'ALL'
                  ? `All (${allEntries.length})`
                  : s === 'UPLOADED'
                  ? `Uploaded (${library.uploaded.length})`
                  : `Built-In (${library.builtIn.length})`}
              </button>
            ))}

            <span className="mx-1 text-slate-300">|</span>

            {(['ALL', 'IMAGE', 'VIDEO'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  typeFilter === t
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:bg-[#EEF3FB]'
                }`}
              >
                {t === 'IMAGE' && <ImageIcon className="w-3.5 h-3.5" />}
                {t === 'VIDEO' && <Film className="w-3.5 h-3.5" />}
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-1 lg:max-w-sm">
            <Search className="w-4 h-4 text-indigo-600 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, category, or URL..."
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                categoryFilter === cat
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Asset Grid */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE5F2] bg-white p-10 text-center text-sm text-slate-500">
          No media assets match your active filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredEntries.map((entry) => {
            const refs = usageByUrl.get(entry.url) ?? [];
            const isEditing = editingId === entry.uploadedId && entry.isUploaded;

            return (
              <div
                key={entry.key}
                className="rounded-2xl border border-[#DCE5F2] bg-white overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden group">
                    {entry.mediaType === 'VIDEO' ? (
                      <video
                        src={entry.url}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={entry.url}
                        alt={entry.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    )}

                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          entry.isUploaded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900/80 text-white'
                        }`}
                      >
                        {entry.isUploaded ? 'Uploaded' : 'Built-in'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 text-slate-800">
                        {entry.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewEntry(entry)}
                      title="Preview"
                      className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-indigo-600 text-white text-[11px] font-semibold transition"
                    >
                      <Play className="w-3 h-3" />
                      Preview
                    </button>
                  </div>

                  <div className="p-3.5 space-y-2">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2.5 py-1.5 text-xs text-slate-900"
                        />
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as MediaCategory)}
                          className="w-full rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => entry.uploadedId && handleSaveEdit(entry.uploadedId)}
                            className="flex-1 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-lg bg-[#EEF3FB] text-slate-700 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="font-bold text-sm text-slate-900 truncate" title={entry.title}>
                          {entry.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate" title={entry.url}>
                          {entry.url}
                        </div>
                        {entry.fileSize !== undefined && (
                          <div className="text-[11px] text-slate-500">
                            {formatBytes(entry.fileSize)} • by {entry.uploadedBy}
                          </div>
                        )}
                      </>
                    )}

                    {refs.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {refs.map((r) => (
                          <span
                            key={r}
                            className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 pt-2 border-t border-[#DCE5F2] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(entry.key, entry.url)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3FB] hover:bg-indigo-100 text-[11px] font-semibold text-slate-800 transition"
                  >
                    {copiedKey === entry.key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy URL
                      </>
                    )}
                  </button>

                  {entry.mediaType === 'IMAGE' && (
                    <button
                      type="button"
                      onClick={() => openAssignModal(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 border border-indigo-200 hover:border-indigo-600 text-[11px] font-semibold text-indigo-700 hover:text-white transition"
                    >
                      <Layers className="w-3 h-3" />
                      Use On...
                    </button>
                  )}

                  {entry.isUploaded && entry.uploadedId && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(entry.uploadedId ?? null);
                          setEditTitle(entry.title);
                          setEditCategory(entry.category);
                        }}
                        title="Edit title or category"
                        className="p-1.5 rounded-lg bg-[#F4F7FC] hover:bg-[#EEF3FB] text-slate-600 hover:text-indigo-700 ml-auto"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(entry)}
                        title="Delete uploaded file"
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Preview Modal */}
      {previewEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-[#DCE5F2] bg-white overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#DCE5F2] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">{previewEntry.title}</h3>
                <div className="text-xs font-mono text-slate-500">{previewEntry.url}</div>
              </div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewEntry(null)}
                className="p-1.5 rounded-lg bg-[#F4F7FC] hover:bg-[#EEF3FB] text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[70vh] overflow-hidden">
              {previewEntry.mediaType === 'VIDEO' ? (
                <video src={previewEntry.url} controls autoPlay className="max-h-[70vh] w-full" />
              ) : (
                <img
                  src={previewEntry.url}
                  alt={previewEntry.title}
                  className="max-h-[70vh] w-auto object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assign Image to Station or Café Snack Modal */}
      {assigningEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#DCE5F2] bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Assign Image</h3>
                <p className="text-xs text-slate-500">{assigningEntry.title}</p>
              </div>
              <button
                type="button"
                aria-label="Close assign modal"
                onClick={() => setAssigningEntry(null)}
                className="p-1.5 rounded-lg bg-[#F4F7FC] text-slate-600 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <img
              src={assigningEntry.url}
              alt={assigningEntry.title}
              className="w-full h-36 object-cover rounded-xl border border-[#DCE5F2]"
            />

            <div className="space-y-2 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Monitor className="w-3.5 h-3.5 text-indigo-600" />
                Set as Station / Booth Image
              </div>
              <div className="flex gap-2">
                <select
                  value={assignStationId}
                  onChange={(e) => setAssignStationId(e.target.value)}
                  className="flex-1 rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assignBusy || !assignStationId}
                  onClick={assignToStation}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Apply
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Globe className="w-3.5 h-3.5 text-sky-600" />
                Set as Intro Hero / Game / Offer Banner
              </div>
              <div className="flex gap-2">
                <select
                  value={assignSlotKey}
                  onChange={(e) => setAssignSlotKey(e.target.value)}
                  className="flex-1 rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {SITE_MEDIA_SLOTS.map((slot) => (
                    <option key={slot.slotKey} value={slot.slotKey}>
                      {slot.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assignBusy || !assignSlotKey}
                  onClick={() =>
                    assignToSiteSlot(assignSlotKey, assigningEntry.url, assigningEntry.title)
                  }
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Apply
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <UtensilsCrossed className="w-3.5 h-3.5 text-emerald-600" />
                Set as Café Menu Item Image
              </div>
              <div className="flex gap-2">
                <select
                  value={assignSnackId}
                  onChange={(e) => setAssignSnackId(e.target.value)}
                  className="flex-1 rounded-lg border border-[#CBD7EA] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {snackItems.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{Number(s.price).toFixed(0)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assignBusy || !assignSnackId}
                  onClick={assignToSnack}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={Boolean(slotPickerKey)}
        title={
          slotPickerKey
            ? `Choose Image for ${
                SITE_MEDIA_SLOTS.find((d) => d.slotKey === slotPickerKey)?.label ?? slotPickerKey
              }`
            : 'Choose Site Image'
        }
        defaultCategory="BANNER"
        library={library}
        onSelect={async (url) => {
          if (slotPickerKey) {
            await assignToSiteSlot(slotPickerKey, url);
          }
        }}
        onClose={() => setSlotPickerKey(null)}
        onRefresh={onRefresh}
      />
    </div>
  );
};

interface MediaPickerModalProps {
  open: boolean;
  title: string;
  defaultCategory?: MediaCategory;
  mediaTypeFilter?: MediaAssetType;
  library: MediaLibraryResponse;
  onSelect: (url: string) => void | Promise<void>;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
}

/**
 * Reusable modal letting admins pick any existing Media Library image or video, or upload one on the spot.
 */
export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  open,
  title,
  defaultCategory = 'STATION',
  mediaTypeFilter = 'IMAGE',
  library,
  onSelect,
  onClose,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const isVideoMode = mediaTypeFilter === 'VIDEO';
  const items = [
    ...library.uploaded
      .filter((a) => a.mediaType === mediaTypeFilter)
      .map((a) => ({
        key: `up-${a.id}`,
        title: a.title,
        category: a.category,
        url: a.url,
        isUploaded: true,
      })),
    ...library.builtIn
      .filter((b: BuiltInMediaAsset) => b.mediaType === mediaTypeFilter)
      .map((b) => ({
        key: b.id,
        title: b.title,
        category: b.category,
        url: b.url,
        isUploaded: false,
      })),
  ].filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${item.title} ${item.category} ${item.url}`.toLowerCase().includes(q);
  });

  const handleQuickUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setUploadErr(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', file.name.replace(/\.[^/.]+$/, ''));
      formData.append('category', defaultCategory);
      const { data } = await api.post<MediaAsset>('/admin/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await onRefresh();
      await onSelect(data.url);
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed.';
      setUploadErr(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[85vh] rounded-2xl border border-[#DCE5F2] bg-white flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-[#DCE5F2] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">
              {isVideoMode
                ? 'Pick an uploaded/built-in MP4/WebM video or upload a new gameplay clip (max 20 MB).'
                : 'Pick an image from Media Library or upload a new one.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close media picker"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#F4F7FC] text-slate-600 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#DCE5F2] bg-[#F4F7FC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-indigo-600 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isVideoMode ? 'Search videos...' : 'Search images...'}
              className="w-full rounded-lg border border-[#CBD7EA] bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept={isVideoMode ? '.mp4,.webm,video/mp4,video/webm' : '.jpg,.jpeg,.png,.webp,.gif,image/*'}
              className="hidden"
              onChange={(e) => handleQuickUpload(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : isVideoMode ? 'Upload & Use Video' : 'Upload & Use Image'}
            </button>
          </div>
        </div>

        {uploadErr && (
          <div className="mx-5 mt-3 rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-700">
            {uploadErr}
          </div>
        )}

        <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={async () => {
                await onSelect(item.url);
                onClose();
              }}
              className="group rounded-xl border border-[#DCE5F2] hover:border-indigo-500 bg-[#F4F7FC] hover:bg-indigo-50 overflow-hidden text-left transition"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                {isVideoMode ? (
                  <video
                    src={item.url}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                )}
              </div>
              <div className="p-2">
                <div className="text-[11px] font-bold text-slate-900 truncate">{item.title}</div>
                <div className="text-[10px] text-slate-500">
                  {item.isUploaded ? 'Uploaded' : item.category}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
