// src/components/ZoomRequestsTab.tsx
import React, { useState, useMemo } from 'react';
import {
  CheckCircle2, XCircle, Clock, Users, Mail, Phone, Building2,
  Calendar, Video, Copy, Check, ExternalLink, Search,
  Inbox, KeyRound, Loader2, X, AlertCircle
} from 'lucide-react';
import { ZoomRequest, ZoomAccount } from '../../types';
import { zoomService } from '../services/ZoomService';

interface ZoomRequestsTabProps {
  requests: ZoomRequest[];
  accounts: ZoomAccount[];
  canEdit: boolean;
  onRefresh: () => Promise<void> | void;
  showNotification?: (title: string, message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export const ZoomRequestsTab: React.FC<ZoomRequestsTabProps> = ({
  requests,
  accounts,
  canEdit,
  onRefresh,
  showNotification,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedPortal, setCopiedPortal] = useState(false);

  // Approve modal state
  const [approvingReq, setApprovingReq] = useState<ZoomRequest | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [autoCreateZoom, setAutoCreateZoom] = useState(true);
  const [manualZoomLink, setManualZoomLink] = useState('');
  const [manualMeetingId, setManualMeetingId] = useState('');
  const [manualPasscode, setManualPasscode] = useState('');
  const [manualHostKey, setManualHostKey] = useState('');
  const [approveNotes, setApproveNotes] = useState('');
  const [isSubmittingApprove, setIsSubmittingApprove] = useState(false);

  // Reject modal state
  const [rejectingReq, setRejectingReq] = useState<ZoomRequest | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const publicPortalUrl = `${window.location.origin}/yanti`;

  const counts = useMemo(() => ({
    All: requests.length,
    Pending: requests.filter(r => r.status === 'Pending').length,
    Approved: requests.filter(r => r.status === 'Approved').length,
    Rejected: requests.filter(r => r.status === 'Rejected').length,
  }), [requests]);

  const filteredRequests = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return requests.filter(r => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!term) return true;
      return (
        r.judul.toLowerCase().includes(term) ||
        r.namaPemohon.toLowerCase().includes(term) ||
        r.emailPemohon.toLowerCase().includes(term) ||
        r.noHp.toLowerCase().includes(term) ||
        r.unitKerja.toLowerCase().includes(term)
      );
    });
  }, [requests, statusFilter, searchTerm]);

  const handleCopyPortal = () => {
    navigator.clipboard.writeText(publicPortalUrl);
    setCopiedPortal(true);
    setTimeout(() => setCopiedPortal(false), 2000);
  };

  const openApproveModal = (req: ZoomRequest) => {
    setActionError(null);
    setApprovingReq(req);
    const matchingAccount = accounts.find(a => a.isActive && a.kapasitas >= req.kapasitas) || accounts.find(a => a.isActive);
    setSelectedAccountId(matchingAccount?.id || '');
    setAutoCreateZoom(true);
    setManualZoomLink('');
    setManualMeetingId('');
    setManualPasscode('');
    setManualHostKey(matchingAccount?.hostKey || '');
    setApproveNotes('');
  };

  const openRejectModal = (req: ZoomRequest) => {
    setActionError(null);
    setRejectingReq(req);
    setRejectNotes('');
  };

  const handleAccountChange = (accId: string) => {
    setSelectedAccountId(accId);
    const acc = accounts.find(a => a.id === accId);
    if (acc?.hostKey) {
      setManualHostKey(acc.hostKey);
    }
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingReq) return;
    setActionError(null);

    if (!autoCreateZoom && !manualZoomLink.trim()) {
      setActionError('Link Zoom wajib diisi jika tidak menggunakan pembuatan otomatis Zoom API.');
      return;
    }

    setIsSubmittingApprove(true);
    try {
      const res = await zoomService.approveRequest({
        requestId: approvingReq.id,
        zoomAccountId: selectedAccountId || undefined,
        catatanEditor: approveNotes.trim(),
        autoCreateZoom,
        manualZoomLink: manualZoomLink.trim(),
        manualMeetingId: manualMeetingId.trim(),
        manualPasscode: manualPasscode.trim(),
        manualHostKey: manualHostKey.trim(),
      });

      showNotification?.(
        'Permintaan Disetujui',
        res.emailSent
          ? `Link Zoom dibuat dan email terkirim ke ${approvingReq.emailPemohon}.`
          : `Link Zoom dibuat (${res.emailError || 'email belum terkirim'}).`,
        res.emailSent ? 'success' : 'warning'
      );
      setApprovingReq(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menyetujui permintaan.');
    } finally {
      setIsSubmittingApprove(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingReq) return;
    setActionError(null);

    setIsSubmittingReject(true);
    try {
      const res = await zoomService.rejectRequest({
        requestId: rejectingReq.id,
        catatanEditor: rejectNotes.trim(),
      });

      showNotification?.(
        'Permintaan Ditolak',
        res.emailSent
          ? `Email penolakan telah dikirim ke ${rejectingReq.emailPemohon}.`
          : `Permintaan ditolak (${res.emailError || 'email belum terkirim'}).`,
        res.emailSent ? 'info' : 'warning'
      );
      setRejectingReq(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Gagal menolak permintaan.');
    } finally {
      setIsSubmittingReject(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* YANTI Portal Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-blue-700">Portal Publik YANTI (Layanan TI)</div>
          <div className="text-sm text-slate-700 mt-0.5">
            Bagikan tautan ini agar pegawai/unit dapat mengajukan permintaan link Zoom tanpa login:
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <code className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-mono text-slate-800">
            {publicPortalUrl}
          </code>
          <button
            type="button"
            onClick={handleCopyPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            {copiedPortal ? <Check size={14} /> : <Copy size={14} />}
            {copiedPortal ? 'Tersalin' : 'Salin'}
          </button>
          <a
            href="/yanti"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors"
          >
            <ExternalLink size={14} />
            Buka
          </a>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['Pending', 'Approved', 'Rejected', 'All'] as const).map((status) => {
            const labelMap = {
              Pending: 'Menunggu',
              Approved: 'Disetujui',
              Rejected: 'Ditolak',
              All: 'Semua',
            };
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {labelMap[status]} ({counts[status]})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari judul, pemohon, email, unit..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Request List */}
      {filteredRequests.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <Inbox className="mx-auto text-slate-300 mb-3" size={40} />
          <div className="text-sm font-semibold text-slate-700">Belum ada permintaan pada filter ini</div>
          <div className="text-xs text-slate-500 mt-1">
            Permintaan baru dari halaman publik <span className="font-mono">/yanti</span> akan muncul di sini.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => (
            <div
              key={req.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        req.status === 'Pending'
                          ? 'bg-amber-100 text-amber-800'
                          : req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {req.status === 'Pending' && <Clock size={12} />}
                      {req.status === 'Approved' && <CheckCircle2 size={12} />}
                      {req.status === 'Rejected' && <XCircle size={12} />}
                      {req.status === 'Pending' ? 'Menunggu' : req.status === 'Approved' ? 'Disetujui' : 'Ditolak'}
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      <Users size={12} />
                      {req.kapasitas} Peserta
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{req.judul}</h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-6 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Calendar size={14} className="text-slate-400 shrink-0" />
                      <span>
                        <strong>{req.tanggal}</strong> &bull; {req.waktuMulai} - {req.waktuSelesai} WIB
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Building2 size={14} className="text-slate-400 shrink-0" />
                      <span>{req.unitKerja}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail size={14} className="text-slate-400 shrink-0" />
                      <span>
                        {req.namaPemohon} ({req.emailPemohon})
                      </span>
                    </div>
                    {req.noHp && (
                      <div className="flex items-center gap-1.5">
                        <Phone size={14} className="text-slate-400 shrink-0" />
                        <span>{req.noHp}</span>
                      </div>
                    )}
                  </div>

                  {req.catatanPemohon && (
                    <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700">
                      <span className="font-semibold text-slate-800">Catatan Pemohon:</span> {req.catatanPemohon}
                    </div>
                  )}

                  {req.status === 'Approved' && req.zoomLink && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                        <Video size={14} />
                        <span>Link Zoom:</span>
                        <a href={req.zoomLink} target="_blank" rel="noreferrer" className="underline break-all">
                          {req.zoomLink}
                        </a>
                      </div>
                      <div className="flex flex-wrap gap-4 text-emerald-900">
                        {req.meetingId && <span>Meeting ID: <strong>{req.meetingId}</strong></span>}
                        {req.passcode && <span>Passcode: <strong>{req.passcode}</strong></span>}
                        {req.hostKey && (
                          <span className="inline-flex items-center gap-1">
                            <KeyRound size={12} />
                            Host Key: <strong>{req.hostKey}</strong>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {req.catatanEditor && (
                    <div className="text-xs bg-blue-50/60 border border-blue-200 rounded-xl px-3 py-2 text-slate-700">
                      <span className="font-semibold text-slate-800">Catatan Editor:</span> {req.catatanEditor}
                    </div>
                  )}
                </div>

                {canEdit && req.status === 'Pending' && (
                  <div className="flex sm:flex-row lg:flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openApproveModal(req)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                    >
                      <CheckCircle2 size={15} />
                      Terima
                    </button>
                    <button
                      type="button"
                      onClick={() => openRejectModal(req)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                    >
                      <XCircle size={15} />
                      Tolak
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Terima (Approve + Create Zoom) */}
      {approvingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Setujui Permintaan Zoom</h3>
                <p className="text-xs text-slate-500 mt-0.5">{approvingReq.judul}</p>
              </div>
              <button
                type="button"
                onClick={() => setApprovingReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmApprove} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {actionError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Akun Zoom (Kebutuhan: {approvingReq.kapasitas} Peserta)
                </label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">-- Gunakan Akun Default Zoom API --</option>
                  {accounts.filter(a => a.isActive).map(acc => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.kapasitas} peserta){acc.email ? ` - ${acc.email}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50 border border-blue-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCreateZoom}
                  onChange={(e) => setAutoCreateZoom(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="text-xs">
                  <div className="font-semibold text-blue-900">Buat Meeting Otomatis via Zoom API</div>
                  <div className="text-blue-700">
                    Link Zoom, Meeting ID, Passcode, &amp; Host Key dibuat otomatis dari akun Zoom Pro.
                  </div>
                </div>
              </label>

              {!autoCreateZoom && (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Link Zoom *</label>
                    <input
                      type="url"
                      required={!autoCreateZoom}
                      value={manualZoomLink}
                      onChange={(e) => setManualZoomLink(e.target.value)}
                      placeholder="https://us06web.zoom.us/j/..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Meeting ID</label>
                      <input
                        type="text"
                        value={manualMeetingId}
                        onChange={(e) => setManualMeetingId(e.target.value)}
                        placeholder="812 3456 7890"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Passcode</label>
                      <input
                        type="text"
                        value={manualPasscode}
                        onChange={(e) => setManualPasscode(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Host Key / Claim Host (Opsional jika sudah diambil dari Zoom API)
                </label>
                <input
                  type="text"
                  value={manualHostKey}
                  onChange={(e) => setManualHostKey(e.target.value)}
                  placeholder="Contoh: 123456"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Editor (akan dikirim ke email pemohon)
                </label>
                <textarea
                  rows={3}
                  value={approveNotes}
                  onChange={(e) => setApproveNotes(e.target.value)}
                  placeholder="Contoh: Silakan lakukan Claim Host 15 menit sebelum acara dimulai..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApprovingReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingApprove}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-semibold"
                >
                  {isSubmittingApprove ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                  {isSubmittingApprove ? 'Memproses...' : 'Setujui & Kirim Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tolak */}
      {rejectingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Tolak Permintaan Zoom</h3>
                <p className="text-xs text-slate-500 mt-0.5">{rejectingReq.judul}</p>
              </div>
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="p-6 space-y-4">
              {actionError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan / Alasan Penolakan (akan dikirim ke email pemohon)
                </label>
                <textarea
                  rows={4}
                  required
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  placeholder="Contoh: Seluruh akun Zoom berkapasitas 1000 peserta sudah terpakai pada jam tersebut..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectingReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReject}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-semibold"
                >
                  {isSubmittingReject ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
                  {isSubmittingReject ? 'Mengirim...' : 'Tolak & Kirim Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ZoomRequestsTab;
