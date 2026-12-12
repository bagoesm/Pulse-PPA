// src/components/ZoomRequestsTab.tsx
import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2, XCircle, Clock, Users, Mail, Phone, Building2,
  Calendar, Video, Copy, Check, ExternalLink, Search,
  Inbox, KeyRound, Loader2, X, AlertCircle, Shield, Edit3, History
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
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'Approved' | 'Rejected' | 'History' | 'All'>('Pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedPortal, setCopiedPortal] = useState(false);
  const [copiedReqId, setCopiedReqId] = useState<string | null>(null);

  // Approve modal state
  const [approvingReq, setApprovingReq] = useState<ZoomRequest | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [autoCreateZoom, setAutoCreateZoom] = useState(true);
  const [manualZoomLink, setManualZoomLink] = useState('');
  const [manualMeetingId, setManualMeetingId] = useState('');
  const [manualPasscode, setManualPasscode] = useState('');
  const [manualHostKey, setManualHostKey] = useState('');
  const [approveJudul, setApproveJudul] = useState('');
  const [customPasscode, setCustomPasscode] = useState('');
  const [approveWaitingRoom, setApproveWaitingRoom] = useState(false);
  const [approveJoinBeforeHost, setApproveJoinBeforeHost] = useState(true);
  const [approveJenisRapat, setApproveJenisRapat] = useState('Peminjaman Zoom');
  const [approveNotes, setApproveNotes] = useState('');
  const [isSubmittingApprove, setIsSubmittingApprove] = useState(false);

  const [meetingTypeOptions, setMeetingTypeOptions] = useState<string[]>([
    'Peminjaman Zoom',
    'Pendampingan Zoom',
  ]);

  useEffect(() => {
    let active = true;
    zoomService.getMeetingTypes?.().then((types) => {
      if (active && Array.isArray(types) && types.length > 0) {
        const names = Array.from(new Set([
          'Peminjaman Zoom',
          'Pendampingan Zoom',
          ...types.map(t => t.name),
        ]));
        setMeetingTypeOptions(names);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  // Edit Approved modal state
  const [editingReq, setEditingReq] = useState<ZoomRequest | null>(null);
  const [editJudul, setEditJudul] = useState('');
  const [editTanggal, setEditTanggal] = useState('');
  const [editWaktuMulai, setEditWaktuMulai] = useState('');
  const [editWaktuSelesai, setEditWaktuSelesai] = useState('');
  const [editPasscode, setEditPasscode] = useState('');
  const [editWaitingRoom, setEditWaitingRoom] = useState(false);
  const [editJoinBeforeHost, setEditJoinBeforeHost] = useState(true);
  const [editHostKey, setEditHostKey] = useState('');
  const [editZoomLink, setEditZoomLink] = useState('');
  const [editMeetingId, setEditMeetingId] = useState('');
  const [editJenisRapat, setEditJenisRapat] = useState('Peminjaman Zoom');
  const [editNotes, setEditNotes] = useState('');
  const [syncZoomApi, setSyncZoomApi] = useState(true);
  const [resendEmail, setResendEmail] = useState(true);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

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
    History: requests.filter(r => r.status === 'Approved' || r.status === 'Rejected').length,
  }), [requests]);

  const filteredRequests = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = requests.filter(r => {
      if (statusFilter === 'History') {
        if (r.status !== 'Approved' && r.status !== 'Rejected') return false;
      } else if (statusFilter !== 'All' && r.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        r.judul.toLowerCase().includes(term) ||
        r.namaPemohon.toLowerCase().includes(term) ||
        r.emailPemohon.toLowerCase().includes(term) ||
        r.noHp.toLowerCase().includes(term) ||
        r.unitKerja.toLowerCase().includes(term)
      );
    });

    if (statusFilter === 'History') {
      return [...list].sort((a, b) => {
        const ta = new Date(a.reviewedAt || a.updatedAt || a.createdAt).getTime();
        const tb = new Date(b.reviewedAt || b.updatedAt || b.createdAt).getTime();
        return tb - ta;
      });
    }
    return list;
  }, [requests, statusFilter, searchTerm]);

  const formatTimestamp = (iso?: string | null) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const handleCopyPortal = () => {
    navigator.clipboard.writeText(publicPortalUrl);
    setCopiedPortal(true);
    setTimeout(() => setCopiedPortal(false), 2000);
  };

  const formatWaUrl = (noHp: string) => {
    const digits = noHp.replace(/\D/g, '');
    if (!digits) return '';
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('62') ? digits : `62${digits}`;
    return `https://wa.me/${normalized}`;
  };

  const handleCopyZoomInfo = (req: ZoomRequest) => {
    const text = [
      `*Detail Zoom Meeting — YANTI (Layanan TI)*`,
      `Topik: ${req.judul}`,
      `Tanggal: ${req.tanggal}`,
      `Waktu: ${req.waktuMulai} - ${req.waktuSelesai} WIB`,
      req.zoomLink ? `Link Zoom: ${req.zoomLink}` : null,
      req.meetingId ? `Meeting ID: ${req.meetingId}` : null,
      req.passcode ? `Passcode: ${req.passcode}` : null,
      req.hostKey ? `Host Key (Claim Host): ${req.hostKey}` : null,
    ].filter(Boolean).join('\n');
    navigator.clipboard.writeText(text);
    setCopiedReqId(req.id);
    setTimeout(() => setCopiedReqId(null), 2000);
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
    setApproveJudul(req.judul);
    setCustomPasscode('');
    setApproveWaitingRoom(false);
    setApproveJoinBeforeHost(true);
    setApproveJenisRapat(req.jenisRapat || 'Peminjaman Zoom');
    setApproveNotes('');
  };

  const openEditModal = (req: ZoomRequest) => {
    setActionError(null);
    setEditingReq(req);
    setEditJudul(req.judul);
    setEditTanggal(req.tanggal);
    setEditWaktuMulai(req.waktuMulai);
    setEditWaktuSelesai(req.waktuSelesai);
    setEditPasscode(req.passcode || '');
    setEditWaitingRoom(Boolean(req.waitingRoom));
    setEditJoinBeforeHost(req.joinBeforeHost ?? true);
    setEditHostKey(req.hostKey || '');
    setEditZoomLink(req.zoomLink || '');
    setEditMeetingId(req.meetingId || '');
    setEditJenisRapat(req.jenisRapat || 'Peminjaman Zoom');
    setEditNotes(req.catatanEditor || '');
    setSyncZoomApi(Boolean(req.meetingId));
    setResendEmail(true);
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
        judul: approveJudul.trim() || approvingReq.judul,
        waitingRoom: approveWaitingRoom,
        joinBeforeHost: approveJoinBeforeHost,
        customPasscode: customPasscode.trim(),
        jenisRapat: approveJenisRapat,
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

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq) return;
    setActionError(null);

    if (!editJudul.trim() || !editTanggal || !editWaktuMulai || !editWaktuSelesai) {
      setActionError('Judul, tanggal, dan waktu wajib diisi.');
      return;
    }

    setIsSubmittingEdit(true);
    try {
      const res = await zoomService.updateApprovedRequest({
        requestId: editingReq.id,
        judul: editJudul.trim(),
        tanggal: editTanggal,
        waktuMulai: editWaktuMulai,
        waktuSelesai: editWaktuSelesai,
        passcode: editPasscode.trim(),
        waitingRoom: editWaitingRoom,
        joinBeforeHost: editJoinBeforeHost,
        hostKey: editHostKey.trim(),
        zoomLink: editZoomLink.trim(),
        meetingId: editMeetingId.trim(),
        catatanEditor: editNotes.trim(),
        jenisRapat: editJenisRapat,
        syncZoomApi,
        resendEmail,
      });

      showNotification?.(
        'Meeting Diperbarui',
        resendEmail
          ? res.emailSent
            ? `Perubahan disimpan dan email pembaruan terkirim ke ${editingReq.emailPemohon}.`
            : `Perubahan disimpan (${res.emailError || 'email belum terkirim'}).`
          : 'Perubahan meeting berhasil disimpan.',
        'success'
      );
      setEditingReq(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Gagal memperbarui meeting.');
    } finally {
      setIsSubmittingEdit(false);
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
          {(['Pending', 'Approved', 'Rejected', 'History', 'All'] as const).map((status) => {
            const labelMap = {
              Pending: 'Menunggu',
              Approved: 'Disetujui',
              Rejected: 'Ditolak',
              History: 'Riwayat',
              All: 'Semua',
            };
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {status === 'History' && <History size={13} />}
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
      ) : statusFilter === 'History' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Waktu Diproses</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Kegiatan &amp; Jadwal</th>
                  <th className="py-3 px-4">Pemohon &amp; Satker</th>
                  <th className="py-3 px-4">Detail Zoom / Catatan</th>
                  {canEdit && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                      <div className="font-medium text-slate-800">{formatTimestamp(req.reviewedAt || req.updatedAt)}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Diajukan: {formatTimestamp(req.createdAt)}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {req.status === 'Approved' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {req.status === 'Approved' ? 'Disetujui' : 'Ditolak'}
                      </span>
                      <div className="mt-1 text-[11px] text-slate-500">{req.kapasitas} Peserta</div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <div className="font-semibold text-slate-900">{req.judul}</div>
                      <div className="text-slate-600 mt-0.5">{req.tanggal} &bull; {req.waktuMulai}-{req.waktuSelesai} WIB</div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[190px]">
                      <div className="font-medium text-slate-800">{req.namaPemohon}</div>
                      <div className="text-slate-500">{req.emailPemohon}</div>
                      {req.noHp && <div className="text-slate-500">{req.noHp}</div>}
                      <div className="text-slate-600 mt-0.5 font-medium">{req.unitKerja}</div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[220px] space-y-1">
                      {req.status === 'Approved' && req.zoomLink && (
                        <>
                          <a href={req.zoomLink} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline break-all block">
                            {req.zoomLink}
                          </a>
                          <div className="text-slate-600">
                            {req.meetingId && <>ID: <strong>{req.meetingId}</strong> &bull; </>}
                            {req.passcode && <>Pass: <strong>{req.passcode}</strong> &bull; </>}
                            {req.hostKey && <>Host Key: <strong>{req.hostKey}</strong></>}
                          </div>
                        </>
                      )}
                      {req.catatanEditor && (
                        <div className="text-slate-600 italic">Catatan: {req.catatanEditor}</div>
                      )}
                    </td>
                    {canEdit && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {req.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => openEditModal(req)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold transition-colors"
                          >
                            <Edit3 size={13} />
                            Edit
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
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

                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      req.jenisRapat === 'Pendampingan Zoom'
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      {req.jenisRapat || 'Peminjaman Zoom'}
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
                      <div className="flex items-center gap-2">
                        <Phone size={14} className="text-slate-400 shrink-0" />
                        <span>{req.noHp}</span>
                        {formatWaUrl(req.noHp) && (
                          <a
                            href={formatWaUrl(req.noHp)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold transition-colors"
                          >
                            Chat WA
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {req.catatanPemohon && (
                    <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700">
                      <span className="font-semibold text-slate-800">Catatan Pemohon:</span> {req.catatanPemohon}
                    </div>
                  )}

                  {req.status === 'Approved' && req.zoomLink && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs space-y-1.5">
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
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap gap-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                            req.waitingRoom ? 'bg-amber-100 text-amber-800' : 'bg-white/80 text-slate-600 border border-emerald-200'
                          }`}>
                            <Shield size={11} />
                            Ruang Tunggu: {req.waitingRoom ? 'Aktif' : 'Nonaktif'}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                            (req.joinBeforeHost ?? true) ? 'bg-blue-100 text-blue-800' : 'bg-white/80 text-slate-600 border border-emerald-200'
                          }`}>
                            Gabung Kapan Saja: {(req.joinBeforeHost ?? true) ? 'Ya' : 'Tidak'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyZoomInfo(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold transition-colors"
                        >
                          {copiedReqId === req.id ? <Check size={12} /> : <Copy size={12} />}
                          {copiedReqId === req.id ? 'Tersalin' : 'Salin Info Zoom'}
                        </button>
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

                {canEdit && req.status === 'Approved' && (
                  <div className="flex sm:flex-row lg:flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(req)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <Edit3 size={15} />
                      Edit Meeting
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
                  Nama / Judul Rapat Zoom
                </label>
                <input
                  type="text"
                  value={approveJudul}
                  onChange={(e) => setApproveJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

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

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jenis Rapat (untuk Jadwal &amp; Kalender)
                    </label>
                    <select
                      value={approveJenisRapat}
                      onChange={(e) => setApproveJenisRapat(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    >
                      {meetingTypeOptions.map(type => (
                        <option key={type} value={type}>{type}</option>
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

              {autoCreateZoom && (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <Shield size={14} className="text-blue-600" />
                    Pengaturan Keamanan &amp; Peserta Zoom
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Custom Password / Passcode (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={customPasscode}
                      onChange={(e) => setCustomPasscode(e.target.value)}
                      placeholder="Kosongkan agar dibuat otomatis oleh Zoom (maks 10 karakter)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={approveWaitingRoom}
                      onChange={(e) => setApproveWaitingRoom(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Aktifkan Ruang Tunggu (Waiting Room)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={approveJoinBeforeHost}
                      onChange={(e) => setApproveJoinBeforeHost(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Izinkan peserta bergabung kapan saja (Join Before Host)</span>
                  </label>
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

      {/* Modal Edit Approved Meeting */}
      {editingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit Meeting Zoom (Sudah Di-ACC)</h3>
                <p className="text-xs text-slate-500 mt-0.5">{editingReq.namaPemohon} &bull; {editingReq.unitKerja}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmEdit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {actionError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama / Judul Rapat Zoom *</label>
                <input
                  type="text"
                  required
                  value={editJudul}
                  onChange={(e) => setEditJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mulai *</label>
                  <input
                    type="time"
                    required
                    value={editWaktuMulai}
                    onChange={(e) => setEditWaktuMulai(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Selesai *</label>
                  <input
                    type="time"
                    required
                    value={editWaktuSelesai}
                    onChange={(e) => setEditWaktuSelesai(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Shield size={14} className="text-blue-600" />
                  Keamanan &amp; Opsi Peserta
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Password / Passcode</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={editPasscode}
                      onChange={(e) => setEditPasscode(e.target.value)}
                      placeholder="Passcode Zoom"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Host Key (Claim Host)</label>
                    <input
                      type="text"
                      value={editHostKey}
                      onChange={(e) => setEditHostKey(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editWaitingRoom}
                    onChange={(e) => setEditWaitingRoom(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Aktifkan Ruang Tunggu (Waiting Room)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editJoinBeforeHost}
                    onChange={(e) => setEditJoinBeforeHost(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Izinkan peserta bergabung kapan saja (Join Before Host)</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Meeting ID</label>
                  <input
                    type="text"
                    value={editMeetingId}
                    onChange={(e) => setEditMeetingId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Link Zoom</label>
                  <input
                    type="url"
                    value={editZoomLink}
                    onChange={(e) => setEditZoomLink(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Rapat (untuk Jadwal &amp; Kalender)</label>
                <select
                  value={editJenisRapat}
                  onChange={(e) => setEditJenisRapat(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {meetingTypeOptions.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Editor</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-2 pt-1">
                {editMeetingId && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncZoomApi}
                      onChange={(e) => setSyncZoomApi(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Sinkronkan perubahan langsung ke Zoom API (nama, jadwal, password, ruang tunggu, gabung kapan saja)</span>
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resendEmail}
                    onChange={(e) => setResendEmail(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Kirim ulang email pembaruan ke pemohon ({editingReq.emailPemohon})</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingReq(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold"
                >
                  {isSubmittingEdit ? <Loader2 size={15} className="animate-spin" /> : <Edit3 size={15} />}
                  {isSubmittingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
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
