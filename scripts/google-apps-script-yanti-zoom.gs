/**
 * Google Apps Script — YANTI (Layanan TI KemenPPPA) Mailer
 * Deploy menggunakan akun: pro.kpppa1@gmail.com
 *
 * Cara Setup:
 * 1. Buka https://script.google.com dengan akun pro.kpppa1@gmail.com
 * 2. Buat New Project, paste seluruh isi file ini ke Code.gs
 * 3. Buka Project Settings (ikon gerigi) -> Script Properties -> Tambahkan:
 *      Property: APPS_SCRIPT_SECRET
 *      Value:    <buat password/token acak yang sama dengan GOOGLE_SCRIPT_SECRET di Supabase>
 * 4. Klik Deploy -> New deployment -> Type: Web app
 *      - Execute as: Me (pro.kpppa1@gmail.com)
 *      - Who has access: Anyone
 * 5. Copy Web app URL, lalu simpan ke Supabase Edge Function secret GOOGLE_SCRIPT_EMAIL_URL
 */

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function wrapLayout(title, badgeText, badgeColor, bodyHtml) {
  return (
    '<div style="font-family: Arial, Helvetica, sans-serif; background:#f8fafc; padding:24px; color:#0f172a;">' +
      '<div style="max-width:620px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden;">' +
        '<div style="background:#0f172a; color:#ffffff; padding:20px 24px;">' +
          '<div style="font-size:12px; letter-spacing:1px; text-transform:uppercase; color:#94a3b8;">YANTI &bull; Layanan TI</div>' +
          '<h2 style="margin:6px 0 0; font-size:20px;">' + escapeHtml(title) + '</h2>' +
        '</div>' +
        '<div style="padding:24px;">' +
          '<div style="display:inline-block; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:bold; background:' + badgeColor + '; color:#ffffff; margin-bottom:16px;">' +
            escapeHtml(badgeText) +
          '</div>' +
          bodyHtml +
        '</div>' +
        '<div style="background:#f1f5f9; padding:14px 24px; font-size:12px; color:#64748b; border-top:1px solid #e2e8f0;">' +
          'Email ini dikirim otomatis oleh sistem YANTI (Layanan TI) &mdash; Pulse PPA.' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

function buildDetailTable(data) {
  return (
    '<table style="width:100%; border-collapse:collapse; margin:14px 0; font-size:14px;">' +
      '<tr><td style="padding:8px 0; color:#64748b; width:160px;">Judul Kegiatan</td><td style="padding:8px 0; font-weight:bold;">' + escapeHtml(data.judul) + '</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">Tanggal</td><td style="padding:8px 0;">' + escapeHtml(data.tanggal) + '</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">Waktu</td><td style="padding:8px 0;">' + escapeHtml(data.waktuMulai) + ' - ' + escapeHtml(data.waktuSelesai) + ' WIB</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">Pemohon</td><td style="padding:8px 0;">' + escapeHtml(data.namaPemohon) + ' (' + escapeHtml(data.emailPemohon) + ')</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">No. HP / WhatsApp</td><td style="padding:8px 0;">' + escapeHtml(dataOrDash(data.noHp)) + '</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">Satker / Unit</td><td style="padding:8px 0;">' + escapeHtml(data.unitKerja) + '</td></tr>' +
      '<tr><td style="padding:8px 0; color:#64748b;">Kapasitas Peserta</td><td style="padding:8px 0;">' + escapeHtml(data.kapasitas) + ' Peserta</td></tr>' +
      (data.jenisRapat
        ? '<tr><td style="padding:8px 0; color:#64748b;">Jenis Layanan</td><td style="padding:8px 0;">' + escapeHtml(data.jenisRapat) + '</td></tr>'
        : '') +
      (data.catatanPemohon && data.catatanPemohon !== '-'
        ? '<tr><td style="padding:8px 0; color:#64748b;">Catatan Pemohon</td><td style="padding:8px 0;">' + escapeHtml(data.catatanPemohon) + '</td></tr>'
        : '') +
    '</table>'
  );
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET') || '';
    if (expectedSecret && payload.secret !== expectedSecret) {
      return jsonOut({ ok: false, error: 'Unauthorized secret' });
    }

    var adminEmail = payload.adminEmail || 'h3iryans@gmail.com';
    var type = payload.type;

    if (type === 'new_request') {
      // 1. Email ke Admin/Editor (h3iryans@gmail.com)
      var adminBody =
        '<p>Ada permintaan link Zoom baru melalui portal <strong>YANTI (Layanan TI)</strong> yang menunggu persetujuan di menu <strong>Pelayanan Zoom</strong>:</p>' +
        buildDetailTable(payload) +
        '<p style="margin-top:16px;"><a href="https://pulse-ppa.vercel.app" style="display:inline-block; background:#2563eb; color:#ffffff; padding:10px 18px; border-radius:8px; text-decoration:none; font-weight:bold;">Buka Pulse PPA &rarr; Pelayanan Zoom</a></p>';

      MailApp.sendEmail({
        to: adminEmail,
        subject: '[YANTI - Request Zoom Baru] ' + payload.judul,
        htmlBody: wrapLayout('Permintaan Link Zoom Baru', 'MENUNGGU PERSETUJUAN', '#d97706', adminBody),
        name: 'YANTI - Layanan TI KPPPA'
      });

      // 2. Email konfirmasi ke Pemohon
      if (payload.emailPemohon) {
        var userBody =
          '<p>Halo <strong>' + escapeHtml(payload.namaPemohon) + '</strong>,</p>' +
          '<p>Permintaan link Zoom Anda telah kami terima dan sedang menunggu verifikasi dari tim Pelayanan Zoom. Berikut ringkasan permintaan Anda:</p>' +
          buildDetailTable(payload) +
          '<p style="color:#475569; font-size:13px;">Anda akan menerima email lanjutan setelah permintaan ini disetujui atau ditolak oleh editor.</p>';

        MailApp.sendEmail({
          to: payload.emailPemohon,
          subject: '[YANTI - Layanan TI] Permintaan Zoom Diterima: ' + payload.judul,
          htmlBody: wrapLayout('Permintaan Link Zoom Diterima', 'MENUNGGU VERIFIKASI', '#2563eb', userBody),
          name: 'YANTI - Layanan TI KPPPA'
        });
      }

      return jsonOut({ ok: true });
    }

    if (type === 'approved') {
      var claimHostBox =
        '<div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:16px; margin:16px 0;">' +
          '<div style="font-weight:bold; color:#166534; margin-bottom:8px;">Detail Akses Zoom Meeting</div>' +
          '<table style="width:100%; border-collapse:collapse; font-size:14px;">' +
            '<tr><td style="padding:6px 0; color:#475569; width:140px;">Akun Zoom</td><td style="padding:6px 0;">' + escapeHtml(dataOrDash(payload.zoomAccountName)) + '</td></tr>' +
            '<tr><td style="padding:6px 0; color:#475569;">Link Zoom</td><td style="padding:6px 0;"><a href="' + escapeHtml(payload.zoomLink) + '" style="color:#2563eb; word-break:break-all;">' + escapeHtml(payload.zoomLink) + '</a></td></tr>' +
            '<tr><td style="padding:6px 0; color:#475569;">Meeting ID</td><td style="padding:6px 0; font-weight:bold;">' + escapeHtml(dataOrDash(payload.meetingId)) + '</td></tr>' +
            '<tr><td style="padding:6px 0; color:#475569;">Passcode</td><td style="padding:6px 0; font-weight:bold;">' + escapeHtml(dataOrDash(payload.passcode)) + '</td></tr>' +
            '<tr><td style="padding:6px 0; color:#475569;">Host Key (Claim Host)</td><td style="padding:6px 0; font-weight:bold; color:#15803d;">' + escapeHtml(dataOrDash(payload.hostKey)) + '</td></tr>' +
          '</table>' +
          '<div style="margin-top:10px; font-size:12px; color:#166534; background:#dcfce7; padding:10px; border-radius:8px;">' +
            '<strong>Cara Claim Host saat rapat:</strong> Masuk ke Zoom Meeting &rarr; klik menu <strong>Participants</strong> &rarr; klik tombol <strong>Claim Host</strong> di bagian bawah &rarr; masukkan <strong>Host Key</strong> di atas.' +
          '</div>' +
        '</div>';

      var editorNotesHtml = (payload.catatanEditor && payload.catatanEditor !== '-')
        ? '<div style="background:#f8fafc; border-left:4px solid #2563eb; padding:12px 14px; margin:14px 0; font-size:14px;"><strong>Catatan Editor:</strong><br/>' + escapeHtml(payload.catatanEditor) + '</div>'
        : '';

      var approvedBody =
        '<p>Halo <strong>' + escapeHtml(payload.namaPemohon) + '</strong>,</p>' +
        '<p>Permintaan link Zoom Anda telah <strong>DISETUJUI</strong>. Berikut detail jadwal dan akses ruang Zoom Anda:</p>' +
        buildDetailTable(payload) +
        claimHostBox +
        editorNotesHtml;

      MailApp.sendEmail({
        to: payload.emailPemohon,
        cc: adminEmail,
        subject: '[YANTI - Disetujui] Link Zoom: ' + payload.judul,
        htmlBody: wrapLayout('Permintaan Link Zoom Disetujui', 'DISETUJUI', '#16a34a', approvedBody),
        name: 'YANTI - Layanan TI KPPPA'
      });

      return jsonOut({ ok: true });
    }

    if (type === 'rejected') {
      var rejectNotesHtml =
        '<div style="background:#fef2f2; border-left:4px solid #dc2626; padding:12px 14px; margin:14px 0; font-size:14px;">' +
          '<strong>Catatan / Alasan Penolakan:</strong><br/>' +
          escapeHtml(dataOrDash(payload.catatanEditor)) +
        '</div>';

      var rejectedBody =
        '<p>Halo <strong>' + escapeHtml(payload.namaPemohon) + '</strong>,</p>' +
        '<p>Mohon maaf, permintaan link Zoom Anda <strong>BELUM DAPAT DISETUJUI</strong> pada jadwal tersebut:</p>' +
        buildDetailTable(payload) +
        rejectNotesHtml +
        '<p style="color:#475569; font-size:13px;">Silakan ajukan ulang dengan jadwal alternatif atau hubungi tim Layanan TI.</p>';

      MailApp.sendEmail({
        to: payload.emailPemohon,
        cc: adminEmail,
        subject: '[YANTI - Ditolak] Permintaan Zoom: ' + payload.judul,
        htmlBody: wrapLayout('Permintaan Link Zoom Ditolak', 'DITOLAK', '#dc2626', rejectedBody),
        name: 'YANTI - Layanan TI KPPPA'
      });

      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: 'Unknown email type: ' + type });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function dataOrDash(val) {
  return (val !== null && val !== undefined && String(val).trim() !== '') ? String(val) : '-';
}
