// src/components/YantiPortalPage.tsx
import React, { useState, useEffect } from 'react';
import {
  Video, Calendar, Clock, User, Mail, Phone, Building2, Users,
  FileText, Send, CheckCircle2, AlertCircle, Loader2, Sparkles, ArrowLeft
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import SearchableSelect from './SearchableSelect';

export const YantiPortalPage: React.FC = () => {
  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [waktuMulai, setWaktuMulai] = useState('09:00');
  const [waktuSelesai, setWaktuSelesai] = useState('11:00');
  const [namaPemohon, setNamaPemohon] = useState('');
  const [emailPemohon, setEmailPemohon] = useState('');
  const [noHp, setNoHp] = useState('');
  const [unitKerjaType, setUnitKerjaType] = useState<'Internal' | 'Eksternal'>('Internal');
  const [unitKerja, setUnitKerja] = useState('');
  const [kapasitas, setKapasitas] = useState<300 | 500 | 1000>(300);
  const [jenisRapat, setJenisRapat] = useState<'Peminjaman Zoom' | 'Pendampingan Zoom'>('Peminjaman Zoom');
  const [catatanPemohon, setCatatanPemohon] = useState('');

  const [unitInternalList, setUnitInternalList] = useState<string[]>([]);
  const [unitEksternalList, setUnitEksternalList] = useState<string[]>([]);
  const [isLoadingUnits, setIsLoadingUnits] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<any | null>(null);

  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [availability, setAvailability] = useState<{
    remaining300: number;
    remaining500: number;
    remaining1000: number;
    limit300: number;
    limit500: number;
    limit1000: number;
    isAvailable: boolean;
    conflicts300: Array<{ waktuMulai: string; waktuSelesai: string; source: string }>;
    conflicts500: Array<{ waktuMulai: string; waktuSelesai: string; source: string }>;
    conflicts1000: Array<{ waktuMulai: string; waktuSelesai: string; source: string }>;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadUnits = async () => {
      setIsLoadingUnits(true);
      try {
        const { data, error: fnError } = await supabase.functions.invoke('yanti-zoom', {
          body: { action: 'getUnits' },
        });
        if (fnError) throw fnError;
        if (active && data) {
          setUnitInternalList(Array.isArray(data.internal) ? data.internal : []);
          setUnitEksternalList(Array.isArray(data.eksternal) ? data.eksternal : []);
        }
      } catch (err) {
        console.error('Gagal memuat daftar unit kerja:', err);
      } finally {
        if (active) setIsLoadingUnits(false);
      }
    };
    loadUnits();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!tanggal || !waktuMulai || !waktuSelesai || waktuSelesai <= waktuMulai) {
      setAvailability(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setIsCheckingAvailability(true);
      try {
        const { data, error: fnError } = await supabase.functions.invoke('yanti-zoom', {
          body: {
            action: 'checkAvailability',
            payload: { tanggal, waktuMulai, waktuSelesai, kapasitas },
          },
        });
        if (!fnError && data && !data.error && active) {
          setAvailability(data);
          if (kapasitas === 500 && data.limit500 === 0 && data.limit300 > 0) {
            setKapasitas(300);
          }
        }
      } catch (err) {
        console.error('Gagal cek ketersediaan jadwal:', err);
      } finally {
        if (active) setIsCheckingAvailability(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tanggal, waktuMulai, waktuSelesai, kapasitas]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!judul.trim() || !tanggal || !waktuMulai || !waktuSelesai || !namaPemohon.trim() || !emailPemohon.trim() || !noHp.trim() || !unitKerja.trim()) {
      setError('Mohon lengkapi seluruh field yang wajib diisi.');
      return;
    }

    if (waktuSelesai <= waktuMulai) {
      setError('Waktu selesai harus lebih besar dari waktu mulai.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('yanti-zoom', {
        body: {
          action: 'submitRequest',
          payload: {
            judul: judul.trim(),
            tanggal,
            waktuMulai,
            waktuSelesai,
            namaPemohon: namaPemohon.trim(),
            emailPemohon: emailPemohon.trim(),
            noHp: noHp.trim(),
            unitKerja: unitKerja.trim(),
            kapasitas,
            jenisRapat,
            catatanPemohon: catatanPemohon.trim(),
          },
        },
      });

      if (fnError) {
        throw new Error(fnError.message || 'Gagal mengirim permintaan.');
      }
      if (data?.error) {
        throw new Error(data.error);
      }

      setSubmittedData(data);
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat mengirim permintaan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setJudul('');
    setCatatanPemohon('');
    setSubmittedData(null);
    setError(null);
  };

  const unitOptions = (unitKerjaType === 'Internal' ? unitInternalList : unitEksternalList).map(u => ({
    value: u,
    label: u,
  }));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Header Portal YANTI */}
        <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-xl mb-6 relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-44 h-44 bg-blue-500/20 rounded-full blur-2xl pointer-events-none" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold mb-3">
                <Sparkles size={14} />
                YANTI &bull; Layanan TI
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Permintaan Link Zoom Meeting
              </h1>
              <p className="text-slate-300 text-sm mt-1.5">
                Ajukan peminjaman ruang Zoom Pro secara online. Hasil persetujuan dan detail Claim Host akan dikirim ke email Anda.
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-4 py-3">
              <Video className="text-blue-400" size={24} />
              <div className="text-left">
                <div className="text-[11px] uppercase tracking-wider text-slate-300">Layanan Aktif</div>
                <div className="text-sm font-semibold text-white">Zoom Meeting</div>
              </div>
            </div>
          </div>
        </div>

        {/* Success Card */}
        {submittedData ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={34} />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Permintaan Berhasil Dikirim!</h2>
            <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto">
              Permintaan Anda telah masuk ke antrean <strong>Pelayanan Zoom</strong> dan notifikasi email telah dikirim ke{' '}
              <span className="font-semibold text-slate-800">{emailPemohon}</span> serta tim Layanan TI.
            </p>

            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-sm space-y-2 max-w-lg mx-auto">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Judul Kegiatan</span>
                <span className="font-semibold text-slate-900 text-right">{judul}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Tanggal & Waktu</span>
                <span className="font-medium text-slate-800 text-right">{tanggal} ({waktuMulai} - {waktuSelesai} WIB)</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">No. HP / WhatsApp</span>
                <span className="font-medium text-slate-800 text-right">{noHp}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Satker / Unit</span>
                <span className="font-medium text-slate-800 text-right">{unitKerja}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Jenis Layanan</span>
                <span className="font-medium text-slate-800 text-right">{jenisRapat}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Kebutuhan Peserta</span>
                <span className="font-medium text-slate-800 text-right">{kapasitas} Peserta</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Status</span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  Menunggu Persetujuan
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
              >
                <ArrowLeft size={16} />
                Ajukan Permintaan Lain
              </button>
            </div>
          </div>
        ) : (
          /* Request Form */
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Judul */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Judul Rapat / Kegiatan <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <FileText size={17} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Rapat Koordinasi Evaluasi Program Triwulan IV"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Tanggal & Waktu */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Tanggal <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar size={17} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Waktu Mulai <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Clock size={17} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                  <input
                    type="time"
                    required
                    value={waktuMulai}
                    onChange={(e) => setWaktuMulai(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Waktu Selesai <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Clock size={17} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                  <input
                    type="time"
                    required
                    value={waktuSelesai}
                    onChange={(e) => setWaktuSelesai(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Nama, Email, & No. HP */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Nama Pemohon <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User size={17} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={namaPemohon}
                    onChange={(e) => setNamaPemohon(e.target.value)}
                    placeholder="Nama lengkap pemohon"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Email Pemohon <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail size={17} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={emailPemohon}
                    onChange={(e) => setEmailPemohon(e.target.value)}
                    placeholder="nama@kemenpppa.go.id"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  No. HP / WhatsApp <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone size={17} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="081234567890"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Satker / Unit Kerja */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-sm font-semibold text-slate-700">
                  Satker / Unit Kerja <span className="text-rose-500">*</span>
                </label>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setUnitKerjaType('Internal');
                      setUnitKerja('');
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      unitKerjaType === 'Internal'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Unit Internal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUnitKerjaType('Eksternal');
                      setUnitKerja('');
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      unitKerjaType === 'Eksternal'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Unit Eksternal
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Building2 size={17} className="text-slate-400 shrink-0" />
                <div className="flex-1">
                  <SearchableSelect
                    options={unitOptions}
                    value={unitKerja}
                    onChange={setUnitKerja}
                    disabled={isLoadingUnits}
                    placeholder={
                      isLoadingUnits
                        ? 'Memuat daftar satker/unit...'
                        : unitKerjaType === 'Internal'
                          ? 'Cari unit internal...'
                          : 'Cari unit eksternal...'
                    }
                    emptyOption={
                      unitKerjaType === 'Internal'
                        ? '-- Pilih Satker / Unit Internal --'
                        : '-- Pilih Unit Eksternal --'
                    }
                  />
                </div>
              </div>
            </div>

            {/* Jenis Layanan Zoom */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Jenis Layanan Zoom <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    value: 'Peminjaman Zoom' as const,
                    title: 'Peminjaman Zoom',
                    desc: 'Hanya membutuhkan link ruang Zoom (mandiri dengan Claim Host)',
                  },
                  {
                    value: 'Pendampingan Zoom' as const,
                    title: 'Butuh Pendampingan Zoom',
                    desc: 'Membutuhkan link Zoom beserta operator pendamping dari tim TI',
                  },
                ].map((opt) => {
                  const selected = jenisRapat === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setJenisRapat(opt.value)}
                      className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                        selected
                          ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-semibold">{opt.title}</div>
                      <div className={`text-xs mt-0.5 ${selected ? 'text-blue-700' : 'text-slate-500'}`}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jumlah Kebutuhan Peserta */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Jumlah Kebutuhan Peserta <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {([300, 500, 1000] as const).map((cap) => {
                  const selected = kapasitas === cap;
                  const rem = availability
                    ? cap === 300
                      ? availability.remaining300
                      : cap === 500
                        ? availability.remaining500
                        : availability.remaining1000
                    : null;
                  const lim = availability
                    ? cap === 300
                      ? availability.limit300
                      : cap === 500
                        ? availability.limit500
                        : availability.limit1000
                    : cap === 300
                      ? 8
                      : 1;
                  const isInactive = availability !== null && lim === 0;
                  return (
                    <button
                      key={cap}
                      type="button"
                      disabled={isInactive}
                      onClick={() => setKapasitas(cap)}
                      className={`flex flex-col items-center justify-center gap-1 p-3.5 rounded-xl border-2 text-sm font-semibold transition-all ${
                        isInactive
                          ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed opacity-70'
                          : selected
                            ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Users size={18} className={isInactive ? 'text-slate-300' : selected ? 'text-blue-600' : 'text-slate-400'} />
                        <span>{cap} Peserta</span>
                      </div>
                      {rem !== null && (
                        <span className={`text-[11px] font-medium ${
                          isInactive ? 'text-slate-400' : rem > 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}>
                          {isInactive ? 'Tidak Aktif' : rem > 0 ? `Tersedia (${rem}/${lim} slot)` : `Penuh (0/${lim} slot)`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Availability Status */}
            {waktuSelesai > waktuMulai && (
              <div className={`rounded-xl border p-3.5 text-xs ${
                isCheckingAvailability
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : availability?.isAvailable === false
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                {isCheckingAvailability ? (
                  <div className="flex items-center gap-2">
                    <Loader2 size={15} className="animate-spin" />
                    <span>Mengecek ketersediaan jadwal Zoom...</span>
                  </div>
                ) : availability ? (
                  availability.isAvailable ? (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
                      <div>
                        <div className="font-semibold">
                          Jadwal tersedia untuk kapasitas {kapasitas} peserta!
                        </div>
                        <div className="text-emerald-700 mt-0.5">
                          300: {availability.remaining300}/{availability.limit300} slot &bull; 500: {availability.remaining500}/{availability.limit500} slot &bull; 1000: {availability.remaining1000}/{availability.limit1000} slot pada jam {waktuMulai} - {waktuSelesai} WIB.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                      <div>
                        <div className="font-semibold">
                          Jadwal penuh untuk kapasitas {kapasitas} peserta pada jam {waktuMulai} - {waktuSelesai} WIB.
                        </div>
                        <div className="mt-1">
                          {(kapasitas === 1000
                            ? availability.conflicts1000
                            : kapasitas === 500
                              ? availability.conflicts500
                              : availability.conflicts300
                          ).map((c, idx) => (
                            <span key={idx} className="inline-block mr-2 mb-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-medium">
                              {c.waktuMulai}-{c.waktuSelesai} ({c.source})
                            </span>
                          ))}
                        </div>
                        <div className="text-rose-700 mt-0.5">
                          Silakan pilih jam lain atau ubah kapasitas peserta jika slot lain masih tersedia.
                        </div>
                      </div>
                    </div>
                  )
                ) : null}
              </div>
            )}

            {/* Catatan Lain */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Catatan Lain (Opsional)
              </label>
              <textarea
                rows={3}
                value={catatanPemohon}
                onChange={(e) => setCatatanPemohon(e.target.value)}
                placeholder="Tambahkan catatan khusus, misalnya kebutuhan breakout room, live streaming, atau info narahubung..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-slate-900"
              />
            </div>

            {/* Submit */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting || isCheckingAvailability || availability?.isAvailable === false}
                className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold text-sm shadow-sm transition-colors"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Mengirim Permintaan...
                  </>
                ) : (
                  <>
                    <Send size={18} />
                    Kirim Permintaan Link Zoom
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default YantiPortalPage;
