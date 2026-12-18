// Validasi file upload di sisi klien sebelum dikirim ke Supabase Storage

const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
]);

const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt',
]);

const ALLOWED_TEMPLATE_EXTENSIONS = new Set([
  'pdf', 'jpg', 'jpeg', 'png', 'webp',
  'doc', 'docx', 'xls', 'xlsx',
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Memvalidasi ekstensi, MIME type, dan ukuran file upload terhadap allowlist.
 * Mengembalikan string pesan error jika tidak valid, atau null jika lolos.
 */
export function validateUploadFile(
  file: File,
  options: { maxBytes?: number; templatesOnly?: boolean } = {}
): string | null {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return `Ukuran file "${file.name}" melebihi batas maksimum ${maxMb} MB.`;
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const allowedExt = options.templatesOnly ? ALLOWED_TEMPLATE_EXTENSIONS : ALLOWED_ATTACHMENT_EXTENSIONS;
  if (!ext || !allowedExt.has(ext)) {
    return `Ekstensi file ".${ext || '?'}" tidak diizinkan. Gunakan PDF, dokumen Office, atau gambar.`;
  }

  if (file.type && !ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type)) {
    return `Tipe file "${file.type}" tidak diizinkan.`;
  }

  return null;
}
