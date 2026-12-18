import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADMIN_NOTIFICATION_EMAIL = "h3iryans@gmail.com";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeTime(t: string): string {
  // Accept "HH:MM" or "HH:MM:SS" -> return "HH:MM"
  const parts = (t || "").trim().split(":");
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
  }
  return "09:00";
}

function toMinutes(t: string): number {
  const [h, m] = normalizeTime(t).split(":").map(Number);
  return h * 60 + m;
}

function isTimeOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const a1 = toMinutes(startA);
  const a2 = toMinutes(endA);
  const b1 = toMinutes(startB);
  const b2 = toMinutes(endB);
  return a1 < b2 && a2 > b1;
}

function formatWibDate(ms: number): string {
  const wib = new Date(ms + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatWibTime(ms: number): string {
  // Format UTC epoch ms to HH:MM in Asia/Jakarta (UTC+7)
  const wib = new Date(ms + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

async function fetchMeetingsForZoomToken(
  token: string,
  emailToCapacity: Map<string, number>,
  fixedCapacity?: number
): Promise<{
  meetings: Array<{
    meetingId: string;
    topic: string;
    joinUrl: string;
    startMs: number;
    endMs: number;
    kapasitas: number;
    hostEmail: string;
  }>;
  activeEmails: Array<{ email: string; kapasitas: number }>;
}> {
  try {
    const usersRes = await fetch(
      "https://api.zoom.us/v2/users?status=active&page_size=100",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!usersRes.ok) {
      console.warn("Zoom list users failed:", usersRes.status);
      return { meetings: [], activeEmails: [] };
    }
    const usersData = await usersRes.json();
    const users: Array<{ id: string; email?: string }> = usersData.users || [];

    const activeEmails = users.map((u) => {
      const email = (u.email || "").toLowerCase().trim();
      const cap = fixedCapacity ?? (emailToCapacity.get(email) ?? 300);
      return { email, kapasitas: cap };
    });

    const perUserMeetings = await Promise.all(
      users.map(async (u) => {
        try {
          const mRes = await fetch(
            `https://api.zoom.us/v2/users/${encodeURIComponent(u.id)}/meetings?type=upcoming&page_size=100`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (!mRes.ok) return [];
          const mData = await mRes.json();
          const hostEmail = (u.email || "").toLowerCase().trim();
          const cap = fixedCapacity ?? (emailToCapacity.get(hostEmail) ?? 300);
          return (mData.meetings || [])
            .filter((m: { start_time?: string }) => Boolean(m.start_time))
            .map((m: { id: number | string; topic?: string; join_url?: string; start_time: string; duration?: number }) => {
              const startMs = Date.parse(m.start_time);
              const endMs = startMs + (Number(m.duration) || 60) * 60 * 1000;
              return {
                meetingId: String(m.id),
                topic: m.topic || "Zoom Meeting",
                joinUrl: m.join_url || "",
                startMs,
                endMs,
                kapasitas: cap,
                hostEmail,
              };
            });
        } catch {
          return [];
        }
      })
    );

    return { meetings: perUserMeetings.flat(), activeEmails };
  } catch (err) {
    console.warn("fetchMeetingsForZoomToken error:", err);
    return { meetings: [], activeEmails: [] };
  }
}

let zoomApiCache: {
  timestamp: number;
  meetings: Array<{
    meetingId: string;
    topic: string;
    joinUrl: string;
    startMs: number;
    endMs: number;
    kapasitas: number;
    hostEmail: string;
  }>;
  activeEmails: Array<{ email: string; kapasitas: number }>;
} | null = null;

function invalidateZoomCache() {
  zoomApiCache = null;
}

async function fetchZoomApiUpcomingMeetings(
  emailToCapacity: Map<string, number> = new Map(),
  forceRefresh = false
): Promise<{
  meetings: Array<{
    meetingId: string;
    topic: string;
    joinUrl: string;
    startMs: number;
    endMs: number;
    kapasitas: number;
    hostEmail: string;
  }>;
  activeEmails: Array<{ email: string; kapasitas: number }>;
}> {
  if (!forceRefresh && zoomApiCache && Date.now() - zoomApiCache.timestamp < 20_000) {
    return {
      meetings: zoomApiCache.meetings,
      activeEmails: zoomApiCache.activeEmails,
    };
  }

  const meetings: Array<{
    meetingId: string;
    topic: string;
    joinUrl: string;
    startMs: number;
    endMs: number;
    kapasitas: number;
    hostEmail: string;
  }> = [];
  const activeEmails: Array<{ email: string; kapasitas: number }> = [];

  try {
    const primaryToken = await getZoomAccessToken(false);
    const primaryRes = await fetchMeetingsForZoomToken(primaryToken, emailToCapacity);
    meetings.push(...primaryRes.meetings);
    activeEmails.push(...primaryRes.activeEmails);
  } catch (err) {
    console.warn("Primary Zoom fetch error:", err);
  }

  // Optional second Zoom Developer Account for 1000-capacity
  if (
    Deno.env.get("ZOOM_1000_ACCOUNT_ID") &&
    Deno.env.get("ZOOM_1000_CLIENT_ID") &&
    Deno.env.get("ZOOM_1000_CLIENT_SECRET")
  ) {
    try {
      const token1000 = await getZoomAccessToken(true);
      const res1000 = await fetchMeetingsForZoomToken(token1000, emailToCapacity, 1000);
      meetings.push(...res1000.meetings);
      activeEmails.push(...res1000.activeEmails);
    } catch (err) {
      console.warn("Zoom 1000 account fetch error:", err);
    }
  }

  zoomApiCache = {
    timestamp: Date.now(),
    meetings,
    activeEmails,
  };

  return { meetings, activeEmails };
}

async function pickAvailableZoomHostEmail(
  supabaseAdmin: ReturnType<typeof createClient>,
  tanggal: string,
  waktuMulai: string,
  waktuSelesai: string
): Promise<{ email?: string; accountId?: string | null }> {
  const { data: accounts } = await supabaseAdmin
    .from("zoom_accounts")
    .select("id, email, kapasitas")
    .eq("is_active", true);

  const emailToCapacity = new Map<string, number>();
  const emailToId = new Map<string, string>();
  for (const acc of accounts || []) {
    if (acc.email) {
      const em = String(acc.email).toLowerCase().trim();
      emailToCapacity.set(em, Number(acc.kapasitas) || 300);
      emailToId.set(em, acc.id);
    }
  }

  const zoomApiRes = await fetchZoomApiUpcomingMeetings(emailToCapacity, true);
  const candidates = zoomApiRes.activeEmails.filter((u) => u.kapasitas < 500 && u.email);
  if (candidates.length === 0) return {};

  const reqStartMs = Date.parse(`${tanggal}T${normalizeTime(waktuMulai)}:00+07:00`);
  const reqEndMs = Date.parse(`${tanggal}T${normalizeTime(waktuSelesai)}:00+07:00`);

  const conflictCount = new Map<string, number>();
  for (const c of candidates) conflictCount.set(c.email, 0);

  for (const zm of zoomApiRes.meetings) {
    if (Number.isNaN(zm.startMs) || Number.isNaN(zm.endMs)) continue;
    if (reqStartMs < zm.endMs && reqEndMs > zm.startMs && conflictCount.has(zm.hostEmail)) {
      conflictCount.set(zm.hostEmail, (conflictCount.get(zm.hostEmail) || 0) + 1);
    }
  }

  // Sort by fewest conflicts on that time slot (0 conflicts first, max 1 concurrent)
  const sorted = [...candidates].sort(
    (a, b) => (conflictCount.get(a.email) || 0) - (conflictCount.get(b.email) || 0)
  );
  const chosenEmail = sorted[0].email;
  return {
    email: chosenEmail,
    accountId: emailToId.get(chosenEmail) || null,
  };
}

async function computeAvailability(
  supabaseAdmin: ReturnType<typeof createClient>,
  tanggal: string,
  waktuMulai: string,
  waktuSelesai: string
) {
  const [{ data: accounts }, { data: meetings }, { data: pendingRequests }] = await Promise.all([
    supabaseAdmin.from("zoom_accounts").select("email, kapasitas").eq("is_active", true),
    supabaseAdmin
      .from("zoom_meetings")
      .select("meeting_id, waktu_mulai, waktu_selesai, status, zoom_accounts (kapasitas)")
      .eq("tanggal", tanggal)
      .neq("status", "Cancelled"),
    supabaseAdmin
      .from("zoom_requests")
      .select("waktu_mulai, waktu_selesai, kapasitas, status")
      .eq("tanggal", tanggal)
      .eq("status", "Pending"),
  ]);

  const emailToCapacity = new Map<string, number>();
  for (const acc of accounts || []) {
    if (acc.email) {
      emailToCapacity.set(String(acc.email).toLowerCase().trim(), Number(acc.kapasitas) || 300);
    }
  }

  const reqStartMs = Date.parse(`${tanggal}T${normalizeTime(waktuMulai)}:00+07:00`);
  const reqEndMs = Date.parse(`${tanggal}T${normalizeTime(waktuSelesai)}:00+07:00`);

  let used300 = 0;
  let used500 = 0;
  let used1000 = 0;
  const conflicts300: Array<{ waktuMulai: string; waktuSelesai: string; source: string }> = [];
  const conflicts500: Array<{ waktuMulai: string; waktuSelesai: string; source: string }> = [];
  const conflicts1000: Array<{ waktuMulai: string; waktuSelesai: string; source: string }> = [];
  const seenZoomMeetingIds = new Set<string>();

  const pushConflict = (cap: number, item: { waktuMulai: string; waktuSelesai: string; source: string }) => {
    if (cap >= 1000) {
      used1000++;
      conflicts1000.push(item);
    } else if (cap >= 500) {
      used500++;
      conflicts500.push(item);
    } else {
      used300++;
      conflicts300.push(item);
    }
  };

  // 1. Live Zoom API check across ALL active users in configured Zoom accounts
  const zoomApiRes = await fetchZoomApiUpcomingMeetings(emailToCapacity);
  for (const zm of zoomApiRes.meetings) {
    if (Number.isNaN(zm.startMs) || Number.isNaN(zm.endMs)) continue;
    if (reqStartMs < zm.endMs && reqEndMs > zm.startMs) {
      if (seenZoomMeetingIds.has(zm.meetingId)) continue;
      seenZoomMeetingIds.add(zm.meetingId);
      pushConflict(zm.kapasitas, {
        waktuMulai: formatWibTime(zm.startMs),
        waktuSelesai: formatWibTime(zm.endMs),
        source: "Zoom Aktif",
      });
    }
  }

  // 2. Local zoom_meetings not already counted from Zoom API
  for (const m of meetings || []) {
    const cleanId = m.meeting_id ? String(m.meeting_id).replace(/\s+/g, "") : "";
    if (cleanId && seenZoomMeetingIds.has(cleanId)) continue;
    if (!isTimeOverlap(waktuMulai, waktuSelesai, m.waktu_mulai, m.waktu_selesai)) continue;
    const accCap = (m.zoom_accounts as { kapasitas?: number } | null)?.kapasitas ?? 300;
    pushConflict(accCap, {
      waktuMulai: normalizeTime(m.waktu_mulai),
      waktuSelesai: normalizeTime(m.waktu_selesai),
      source: "Terjadwal",
    });
  }

  // 3. Pending YANTI requests
  for (const r of pendingRequests || []) {
    if (!isTimeOverlap(waktuMulai, waktuSelesai, r.waktu_mulai, r.waktu_selesai)) continue;
    pushConflict(Number(r.kapasitas) || 300, {
      waktuMulai: normalizeTime(r.waktu_mulai),
      waktuSelesai: normalizeTime(r.waktu_selesai),
      source: "Menunggu Persetujuan",
    });
  }

  // Dynamic slot limits from active Zoom users (inactive/removed accounts are excluded)
  let count300 = 0;
  let count500 = 0;
  let count1000 = 0;
  for (const u of zoomApiRes.activeEmails) {
    if (u.kapasitas >= 1000) count1000++;
    else if (u.kapasitas >= 500) count500++;
    else count300++;
  }

  const limit300 = count300 > 0 ? count300 * 2 : 0;
  const limit500 = count500;
  const limit1000 = count1000;

  return {
    limit300,
    limit500,
    limit1000,
    used300,
    used500,
    used1000,
    remaining300: Math.max(0, limit300 - used300),
    remaining500: Math.max(0, limit500 - used500),
    remaining1000: Math.max(0, limit1000 - used1000),
    conflicts300,
    conflicts500,
    conflicts1000,
  };
}

function computeDurationMinutes(start: string, end: string): number {
  const [sh, sm] = normalizeTime(start).split(":").map(Number);
  const [eh, em] = normalizeTime(end).split(":").map(Number);
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  return diff >= 15 ? diff : 60;
}

async function getZoomAccessToken(use1000Account = false): Promise<string> {
  const accountId = use1000Account
    ? Deno.env.get("ZOOM_1000_ACCOUNT_ID")
    : Deno.env.get("ZOOM_ACCOUNT_ID");
  const clientId = use1000Account
    ? Deno.env.get("ZOOM_1000_CLIENT_ID")
    : Deno.env.get("ZOOM_CLIENT_ID");
  const clientSecret = use1000Account
    ? Deno.env.get("ZOOM_1000_CLIENT_SECRET")
    : Deno.env.get("ZOOM_CLIENT_SECRET");

  if (!accountId || !clientId || !clientSecret) {
    throw new Error(
      use1000Account
        ? "Kredensial Zoom Akun 1000 (ZOOM_1000_ACCOUNT_ID, ZOOM_1000_CLIENT_ID, ZOOM_1000_CLIENT_SECRET) belum dikonfigurasi."
        : "Zoom API credentials (ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET) belum dikonfigurasi di Supabase Edge Function Secrets."
    );
  }

  const basicAuth = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mendapatkan token Zoom OAuth (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.access_token;
}

async function createZoomMeetingViaApi(params: {
  zoomUserEmail?: string;
  topic: string;
  tanggal: string;
  waktuMulai: string;
  waktuSelesai: string;
  agenda?: string;
  password?: string;
  waitingRoom?: boolean;
  joinBeforeHost?: boolean;
  use1000Account?: boolean;
}): Promise<{
  joinUrl: string;
  meetingId: string;
  passcode: string;
  hostKey?: string;
}> {
  const token = await getZoomAccessToken(Boolean(params.use1000Account));
  const targetUser =
    params.zoomUserEmail?.trim() ||
    (params.use1000Account ? Deno.env.get("ZOOM_1000_USER_EMAIL") : undefined) ||
    Deno.env.get("ZOOM_DEFAULT_USER") ||
    "me";
  const startTime = normalizeTime(params.waktuMulai);
  const duration = computeDurationMinutes(params.waktuMulai, params.waktuSelesai);
  const joinBeforeHost = params.joinBeforeHost ?? true;
  const waitingRoom = params.waitingRoom ?? false;

  const meetingPayload: Record<string, unknown> = {
    topic: params.topic,
    type: 2, // Scheduled meeting
    start_time: `${params.tanggal}T${startTime}:00`,
    duration,
    timezone: "Asia/Jakarta",
    agenda: params.agenda || "",
    settings: {
      host_video: true,
      participant_video: true,
      join_before_host: joinBeforeHost,
      jbh_time: 0,
      waiting_room: waitingRoom,
      mute_upon_entry: true,
    },
  };

  if (params.password && params.password.trim()) {
    meetingPayload.password = params.password.trim();
  }

  const createRes = await fetch(
    `https://api.zoom.us/v2/users/${encodeURIComponent(targetUser)}/meetings`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(meetingPayload),
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Gagal membuat Zoom Meeting via API (${createRes.status}): ${errText}`);
  }

  const meetingData = await createRes.json();

  // Try fetching user's host_key for Claim Host instructions
  let hostKey: string | undefined;
  try {
    const userRes = await fetch(
      `https://api.zoom.us/v2/users/${encodeURIComponent(targetUser)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (userRes.ok) {
      const userData = await userRes.json();
      if (userData.host_key) {
        hostKey = String(userData.host_key);
      }
    }
  } catch (err) {
    console.warn("Could not fetch Zoom host_key:", err);
  }

  return {
    joinUrl: meetingData.join_url,
    meetingId: String(meetingData.id),
    passcode: meetingData.password || "",
    hostKey,
    hostEmail: (meetingData.host_email || targetUser || "").toLowerCase().trim(),
  };
}

async function updateZoomMeetingViaApi(
  meetingId: string,
  params: {
    topic: string;
    tanggal?: string;
    waktuMulai?: string;
    waktuSelesai?: string;
    password?: string;
    waitingRoom: boolean;
    joinBeforeHost: boolean;
    use1000Account?: boolean;
  }
): Promise<void> {
  const cleanMeetingId = meetingId.replace(/\s+/g, "");
  const patchPayload: Record<string, unknown> = {
    topic: params.topic,
    timezone: "Asia/Jakarta",
    settings: {
      waiting_room: params.waitingRoom,
      join_before_host: params.joinBeforeHost,
      jbh_time: 0,
    },
  };

  if (params.tanggal && params.waktuMulai && params.waktuSelesai) {
    const startTime = normalizeTime(params.waktuMulai);
    const duration = computeDurationMinutes(params.waktuMulai, params.waktuSelesai);
    patchPayload.start_time = `${params.tanggal}T${startTime}:00`;
    patchPayload.duration = duration;
  }

  if (params.password && params.password.trim()) {
    patchPayload.password = params.password.trim();
  }

  const tryPatch = async (use1000: boolean) => {
    const token = await getZoomAccessToken(use1000);
    return fetch(
      `https://api.zoom.us/v2/meetings/${encodeURIComponent(cleanMeetingId)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patchPayload),
      }
    );
  };

  const primaryUse1000 = Boolean(params.use1000Account);
  let res = await tryPatch(primaryUse1000);

  const has1000 =
    Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
    Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
    Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

  if (res.status === 404 && has1000) {
    res = await tryPatch(!primaryUse1000);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal memperbarui Zoom Meeting via API (${res.status}): ${errText}`);
  }
}

async function getZoomMeetingDetailsViaApi(
  meetingId: string,
  use1000Account = false
): Promise<{
  topic: string;
  joinUrl: string;
  passcode: string;
  waitingRoom: boolean;
  joinBeforeHost: boolean;
  startTime?: string;
  duration?: number;
}> {
  const cleanMeetingId = meetingId.replace(/\s+/g, "");
  const tryGet = async (use1000: boolean) => {
    const token = await getZoomAccessToken(use1000);
    return fetch(
      `https://api.zoom.us/v2/meetings/${encodeURIComponent(cleanMeetingId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
  };

  let res = await tryGet(use1000Account);
  const has1000 =
    Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
    Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
    Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

  if (res.status === 404 && has1000) {
    res = await tryGet(!use1000Account);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal menarik setting Zoom Meeting (${res.status}): ${errText}`);
  }
  const m = await res.json();
  return {
    topic: m.topic || "",
    joinUrl: m.join_url || "",
    passcode: m.password || "",
    waitingRoom: Boolean(m.settings?.waiting_room),
    joinBeforeHost: Boolean(m.settings?.join_before_host),
    hostEmail: (m.host_email || "").toLowerCase().trim(),
    startTime: m.start_time,
    duration: m.duration,
  };
}

async function sendEmailViaGoogleScript(payload: Record<string, unknown>): Promise<{ sent: boolean; error?: string }> {
  const scriptUrl = Deno.env.get("GOOGLE_SCRIPT_EMAIL_URL");
  const scriptSecret = Deno.env.get("GOOGLE_SCRIPT_SECRET") || "";

  if (!scriptUrl) {
    console.warn("GOOGLE_SCRIPT_EMAIL_URL is not configured; skipping email dispatch.");
    return { sent: false, error: "GOOGLE_SCRIPT_EMAIL_URL belum dikonfigurasi." };
  }

  try {
    const res = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: scriptSecret,
        adminEmail: ADMIN_NOTIFICATION_EMAIL,
        ...payload,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return { sent: false, error: `Google Script error (${res.status}): ${text}` };
    }

    const data = await res.json().catch(() => ({ ok: true }));
    if (data && data.ok === false) {
      return { sent: false, error: data.error || "Google Script returned ok=false" };
    }
    return { sent: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Failed to call Google Apps Script:", msg);
    return { sent: false, error: msg };
  }
}

async function verifyZoomEditor(
  req: Request,
  supabaseAdmin: ReturnType<typeof createClient>
): Promise<{ userId: string } | Response> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Missing Authorization header" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const authClient = createClient(supabaseUrl, supabaseAnonKey);

  const token = authHeader.replace(/^Bearer\s+/i, "");
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return jsonResponse({ error: "Unauthorized: Token tidak valid." }, 401);
  }

  const [{ data: profile }, { data: editorRow }] = await Promise.all([
    supabaseAdmin.from("profiles").select("role, divisi").eq("id", user.id).maybeSingle(),
    supabaseAdmin.from("zoom_editors").select("id").eq("user_id", user.id).maybeSingle(),
  ]);

  if (!profile || profile.role === "Nonaktif") {
    return jsonResponse({ error: "Forbidden: Akun Anda telah dinonaktifkan." }, 403);
  }

  const isAdminOrDatin =
    profile &&
    (profile.role === "Super Admin" ||
      profile.role === "Atasan" ||
      (profile.divisi || "").toLowerCase().includes("datin"));

  if (!isAdminOrDatin && !editorRow) {
    return jsonResponse({ error: "Forbidden: Anda bukan editor Pelayanan Zoom." }, 403);
  }

  return { userId: user.id };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const { action, payload } = body || {};

    if (!action) {
      return jsonResponse({ error: "Missing action parameter" }, 400);
    }

    // ------------------------------------------------------------------------
    // PUBLIC: getUnits (returns active internal & external unit lists)
    // ------------------------------------------------------------------------
    if (action === "getUnits") {
      const [internalRes, eksternalRes] = await Promise.all([
        supabaseAdmin
          .from("master_unit_internal")
          .select("name")
          .eq("is_active", true)
          .order("name", { ascending: true }),
        supabaseAdmin
          .from("master_unit_eksternal")
          .select("name")
          .eq("is_active", true)
          .order("name", { ascending: true }),
      ]);

      return jsonResponse({
        internal: (internalRes.data || []).map((r: { name: string }) => r.name),
        eksternal: (eksternalRes.data || []).map((r: { name: string }) => r.name),
      });
    }

    // ------------------------------------------------------------------------
    // PUBLIC: checkAvailability (300 = max 2 concurrent, 1000 = max 1)
    // ------------------------------------------------------------------------
    if (action === "checkAvailability") {
      const { tanggal, waktuMulai, waktuSelesai, kapasitas } = payload || {};
      if (!tanggal || !waktuMulai || !waktuSelesai) {
        return jsonResponse({ error: "Tanggal dan waktu wajib diisi." }, 400);
      }
      const avail = await computeAvailability(supabaseAdmin, tanggal, waktuMulai, waktuSelesai);
      const cap = Number(kapasitas);
      const isAvailable =
        cap === 1000
          ? avail.remaining1000 > 0
          : cap === 500
            ? avail.remaining500 > 0
            : avail.remaining300 > 0;
      return jsonResponse({
        ...avail,
        isAvailable,
      });
    }

    // ------------------------------------------------------------------------
    // PUBLIC: submitRequest (YANTI public Zoom link request form)
    // ------------------------------------------------------------------------
    if (action === "submitRequest") {
      const {
        judul,
        tanggal,
        waktuMulai,
        waktuSelesai,
        namaPemohon,
        emailPemohon,
        noHp,
        unitKerja,
        kapasitas,
        jenisRapat,
        catatanPemohon,
      } = payload || {};

      if (
        !judul?.trim() ||
        !tanggal ||
        !waktuMulai ||
        !waktuSelesai ||
        !namaPemohon?.trim() ||
        !emailPemohon?.trim() ||
        !noHp?.trim() ||
        !unitKerja?.trim()
      ) {
        return jsonResponse({ error: "Semua field wajib harus diisi." }, 400);
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailPemohon.trim())) {
        return jsonResponse({ error: "Format email tidak valid." }, 400);
      }

      const capNum = Number(kapasitas);
      if (capNum !== 300 && capNum !== 500 && capNum !== 1000) {
        return jsonResponse({ error: "Jumlah kebutuhan peserta harus 300, 500, atau 1000." }, 400);
      }

      // Server-side availability guard
      const avail = await computeAvailability(supabaseAdmin, tanggal, waktuMulai, waktuSelesai);
      if (capNum === 300 && avail.remaining300 <= 0) {
        return jsonResponse(
          { error: `Jadwal untuk kapasitas 300 peserta pada jam tersebut sudah penuh (maksimal ${avail.limit300} agenda bersamaan).` },
          409
        );
      }
      if (capNum === 500 && avail.remaining500 <= 0) {
        return jsonResponse(
          { error: "Jadwal untuk kapasitas 500 peserta pada jam tersebut sudah penuh (maksimal 1 agenda)." },
          409
        );
      }
      if (capNum === 1000 && avail.remaining1000 <= 0) {
        return jsonResponse(
          { error: "Jadwal untuk kapasitas 1000 peserta pada jam tersebut sudah penuh (maksimal 1 agenda)." },
          409
        );
      }

      // Prevent duplicate pending submission
      const { data: dupReq } = await supabaseAdmin
        .from("zoom_requests")
        .select("id")
        .eq("status", "Pending")
        .eq("tanggal", tanggal)
        .eq("waktu_mulai", normalizeTime(waktuMulai))
        .eq("email_pemohon", emailPemohon.trim().toLowerCase())
        .ilike("judul", judul.trim())
        .limit(1)
        .maybeSingle();

      if (dupReq) {
        return jsonResponse(
          { error: "Permintaan yang sama sudah terkirim dan sedang menunggu persetujuan." },
          409
        );
      }

      const validJenisRapat =
        jenisRapat === "Pendampingan Zoom" ? "Pendampingan Zoom" : "Peminjaman Zoom";

      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("zoom_requests")
        .insert({
          judul: judul.trim(),
          tanggal,
          waktu_mulai: normalizeTime(waktuMulai),
          waktu_selesai: normalizeTime(waktuSelesai),
          nama_pemohon: namaPemohon.trim(),
          email_pemohon: emailPemohon.trim().toLowerCase(),
          no_hp: noHp.trim(),
          unit_kerja: unitKerja.trim(),
          kapasitas: capNum,
          jenis_rapat: validJenisRapat,
          catatan_pemohon: catatanPemohon?.trim() || null,
          status: "Pending",
        })
        .select("*")
        .single();

      if (insertError) {
        throw insertError;
      }

      const emailResult = await sendEmailViaGoogleScript({
        type: "new_request",
        requestId: inserted.id,
        judul: inserted.judul,
        tanggal: inserted.tanggal,
        waktuMulai: inserted.waktu_mulai,
        waktuSelesai: inserted.waktu_selesai,
        namaPemohon: inserted.nama_pemohon,
        emailPemohon: inserted.email_pemohon,
        noHp: inserted.no_hp,
        unitKerja: inserted.unit_kerja,
        kapasitas: inserted.kapasitas,
        jenisRapat: inserted.jenis_rapat,
        catatanPemohon: inserted.catatan_pemohon || "-",
      });

      return jsonResponse({
        request: inserted,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
      });
    }

    // ------------------------------------------------------------------------
    // PROTECTED EDITOR ACTIONS: approveRequest / rejectRequest
    // ------------------------------------------------------------------------
    const authResult = await verifyZoomEditor(req, supabaseAdmin);
    if (authResult instanceof Response) {
      return authResult;
    }

    if (action === "approveRequest") {
      const {
        requestId,
        zoomAccountId,
        catatanEditor,
        autoCreateZoom,
        manualZoomLink,
        manualMeetingId,
        manualPasscode,
        manualHostKey,
        judul,
        waitingRoom,
        joinBeforeHost,
        customPasscode,
        jenisRapat,
      } = payload || {};

      if (!requestId) {
        return jsonResponse({ error: "requestId wajib diisi." }, 400);
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from("zoom_requests")
        .select("*")
        .eq("id", requestId)
        .single();

      if (reqErr || !reqRow) {
        return jsonResponse({ error: "Permintaan Zoom tidak ditemukan." }, 404);
      }

      if (reqRow.status === "Approved" || reqRow.zoom_meeting_id) {
        return jsonResponse(
          { error: "Permintaan ini sudah disetujui sebelumnya dan link Zoom sudah dibuat." },
          409
        );
      }

      // Atomic claim lock so concurrent editors cannot double-approve
      const { data: claimedRow } = await supabaseAdmin
        .from("zoom_requests")
        .update({
          reviewed_by: authResult.userId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .eq("status", "Pending")
        .is("reviewed_by", null)
        .select("*")
        .maybeSingle();

      if (!claimedRow) {
        return jsonResponse(
          { error: "Permintaan ini sedang diproses atau sudah disetujui oleh editor lain." },
          409
        );
      }

      try {

      let zoomAccount: { id: string; name: string; email?: string; host_key?: string } | null = null;
      if (zoomAccountId) {
        const { data: accData } = await supabaseAdmin
          .from("zoom_accounts")
          .select("id, name, email, host_key")
          .eq("id", zoomAccountId)
          .maybeSingle();
        zoomAccount = accData;
      }

      const finalJudul = judul?.trim() || reqRow.judul;
      const finalWaitingRoom = typeof waitingRoom === "boolean" ? waitingRoom : false;
      const finalJoinBeforeHost = typeof joinBeforeHost === "boolean" ? joinBeforeHost : true;
      const finalJenisRapat = jenisRapat?.trim() || reqRow.jenis_rapat || "Peminjaman Zoom";

      let zoomLink = manualZoomLink?.trim() || "";
      let meetingId = manualMeetingId?.trim() || "";
      let passcode = manualPasscode?.trim() || customPasscode?.trim() || "";
      let hostKey = manualHostKey?.trim() || zoomAccount?.host_key || Deno.env.get("ZOOM_DEFAULT_HOST_KEY") || "";
      let effectiveAccountId = zoomAccountId || null;

      if (autoCreateZoom) {
        const use1000 =
          reqRow.kapasitas === 1000 &&
          Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
          Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
          Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

        let targetEmail = zoomAccount?.email;
        if (!targetEmail && !use1000 && reqRow.kapasitas < 500) {
          const picked = await pickAvailableZoomHostEmail(
            supabaseAdmin,
            reqRow.tanggal,
            reqRow.waktu_mulai,
            reqRow.waktu_selesai
          );
          if (picked.email) targetEmail = picked.email;
          if (!effectiveAccountId && picked.accountId) effectiveAccountId = picked.accountId;
        }

        const created = await createZoomMeetingViaApi({
          zoomUserEmail: targetEmail,
          topic: finalJudul,
          tanggal: reqRow.tanggal,
          waktuMulai: reqRow.waktu_mulai,
          waktuSelesai: reqRow.waktu_selesai,
          password: customPasscode?.trim() || undefined,
          waitingRoom: finalWaitingRoom,
          joinBeforeHost: finalJoinBeforeHost,
          use1000Account: use1000,
          agenda: `Unit/Satker: ${reqRow.unit_kerja}\nPemohon: ${reqRow.nama_pemohon} (${reqRow.email_pemohon} / ${reqRow.no_hp || '-'})${
            reqRow.catatan_pemohon ? `\nCatatan: ${reqRow.catatan_pemohon}` : ""
          }`,
        });
        invalidateZoomCache();
        zoomLink = created.joinUrl;
        meetingId = created.meetingId;
        passcode = created.passcode;
        if (created.hostKey) {
          hostKey = created.hostKey;
        }
      }

      if (!zoomLink) {
        await supabaseAdmin.from("zoom_requests").update({ reviewed_by: null }).eq("id", requestId).eq("status", "Pending");
        return jsonResponse(
          { error: "Link Zoom harus diisi (atau aktifkan buat meeting otomatis via Zoom API)." },
          400
        );
      }

      const undanganText = [
        `Topik: ${finalJudul}`,
        `Tanggal: ${reqRow.tanggal}`,
        `Waktu: ${reqRow.waktu_mulai} - ${reqRow.waktu_selesai} WIB`,
        `Join Zoom Meeting: ${zoomLink}`,
        meetingId ? `Meeting ID: ${meetingId}` : null,
        passcode ? `Passcode: ${passcode}` : null,
        hostKey ? `Host Key (Claim Host): ${hostKey}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      // Insert into zoom_meetings so it appears in Jadwal & Kalender Pelayanan Zoom
      const { data: createdMeeting, error: meetingErr } = await supabaseAdmin
        .from("zoom_meetings")
        .insert({
          zoom_account_id: effectiveAccountId,
          tanggal: reqRow.tanggal,
          waktu_mulai: reqRow.waktu_mulai,
          waktu_selesai: reqRow.waktu_selesai,
          kegiatan: finalJudul,
          lokasi: "Zoom Meeting",
          unit_kerja: reqRow.unit_kerja,
          jenis_rapat: finalJenisRapat,
          status: "Scheduled",
          zoom_link: zoomLink,
          meeting_id: meetingId || null,
          passcode: passcode || null,
          undangan_text: undanganText,
        })
        .select("*")
        .single();

      if (meetingErr) {
        throw meetingErr;
      }

      const { data: updatedRequest, error: updateErr } = await supabaseAdmin
        .from("zoom_requests")
        .update({
          judul: finalJudul,
          status: "Approved",
          catatan_editor: catatanEditor?.trim() || null,
          reviewed_by: authResult.userId,
          reviewed_at: new Date().toISOString(),
          zoom_account_id: effectiveAccountId,
          zoom_meeting_id: createdMeeting.id,
          zoom_link: zoomLink,
          meeting_id: meetingId || null,
          passcode: passcode || null,
          host_key: hostKey || null,
          waiting_room: finalWaitingRoom,
          join_before_host: finalJoinBeforeHost,
          jenis_rapat: finalJenisRapat,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select("*")
        .single();

      if (updateErr) {
        throw updateErr;
      }

      const emailResult = await sendEmailViaGoogleScript({
        type: "approved",
        requestId: updatedRequest.id,
        judul: updatedRequest.judul,
        tanggal: updatedRequest.tanggal,
        waktuMulai: updatedRequest.waktu_mulai,
        waktuSelesai: updatedRequest.waktu_selesai,
        namaPemohon: updatedRequest.nama_pemohon,
        emailPemohon: updatedRequest.email_pemohon,
        noHp: updatedRequest.no_hp || "-",
        unitKerja: updatedRequest.unit_kerja,
        kapasitas: updatedRequest.kapasitas,
        zoomAccountName: zoomAccount?.name || "Zoom Pro KPPPA",
        zoomLink,
        meetingId: meetingId || "-",
        passcode: passcode || "-",
        hostKey: hostKey || "-",
        catatanEditor: catatanEditor?.trim() || "-",
      });

      return jsonResponse({
        request: updatedRequest,
        meeting: createdMeeting,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
      });
      } catch (approveErr) {
        // Release claim lock if approval failed before completion
        await supabaseAdmin
          .from("zoom_requests")
          .update({ reviewed_by: null })
          .eq("id", requestId)
          .eq("status", "Pending");
        throw approveErr;
      }
    }

    if (action === "rejectRequest") {
      const { requestId, catatanEditor } = payload || {};
      if (!requestId) {
        return jsonResponse({ error: "requestId wajib diisi." }, 400);
      }

      const { data: updatedRequest, error: updateErr } = await supabaseAdmin
        .from("zoom_requests")
        .update({
          status: "Rejected",
          catatan_editor: catatanEditor?.trim() || null,
          reviewed_by: authResult.userId,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select("*")
        .single();

      if (updateErr) {
        throw updateErr;
      }

      const emailResult = await sendEmailViaGoogleScript({
        type: "rejected",
        requestId: updatedRequest.id,
        judul: updatedRequest.judul,
        tanggal: updatedRequest.tanggal,
        waktuMulai: updatedRequest.waktu_mulai,
        waktuSelesai: updatedRequest.waktu_selesai,
        namaPemohon: updatedRequest.nama_pemohon,
        emailPemohon: updatedRequest.email_pemohon,
        noHp: updatedRequest.no_hp || "-",
        unitKerja: updatedRequest.unit_kerja,
        kapasitas: updatedRequest.kapasitas,
        catatanEditor: catatanEditor?.trim() || "-",
      });

      return jsonResponse({
        request: updatedRequest,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
      });
    }

    if (action === "updateApprovedRequest") {
      const {
        requestId,
        judul,
        tanggal,
        waktuMulai,
        waktuSelesai,
        passcode,
        waitingRoom,
        joinBeforeHost,
        hostKey,
        zoomLink,
        meetingId,
        catatanEditor,
        jenisRapat,
        syncZoomApi,
        resendEmail,
      } = payload || {};

      if (!requestId) {
        return jsonResponse({ error: "requestId wajib diisi." }, 400);
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from("zoom_requests")
        .select("*")
        .eq("id", requestId)
        .single();

      if (reqErr || !reqRow) {
        return jsonResponse({ error: "Permintaan Zoom tidak ditemukan." }, 404);
      }

      if (reqRow.status === "Approved" || reqRow.zoom_meeting_id) {
        return jsonResponse(
          { error: "Permintaan ini sudah disetujui sebelumnya dan link Zoom sudah dibuat." },
          409
        );
      }

      const finalJudul = judul?.trim() || reqRow.judul;
      const finalTanggal = tanggal || reqRow.tanggal;
      const finalMulai = waktuMulai ? normalizeTime(waktuMulai) : reqRow.waktu_mulai;
      const finalSelesai = waktuSelesai ? normalizeTime(waktuSelesai) : reqRow.waktu_selesai;
      const finalPasscode = passcode !== undefined ? passcode.trim() : (reqRow.passcode || "");
      const finalWaitingRoom = typeof waitingRoom === "boolean" ? waitingRoom : Boolean(reqRow.waiting_room);
      const finalJoinBeforeHost = typeof joinBeforeHost === "boolean" ? joinBeforeHost : (reqRow.join_before_host ?? true);
      const finalHostKey = hostKey !== undefined ? hostKey.trim() : (reqRow.host_key || "");
      const finalZoomLink = zoomLink?.trim() || reqRow.zoom_link || "";
      const finalMeetingId = meetingId !== undefined ? meetingId.trim() : (reqRow.meeting_id || "");
      const finalCatatan = catatanEditor !== undefined ? catatanEditor.trim() : (reqRow.catatan_editor || "");
      const finalJenisRapat = jenisRapat?.trim() || reqRow.jenis_rapat || "Peminjaman Zoom";

      if (syncZoomApi && finalMeetingId) {
        const use1000 =
          reqRow.kapasitas === 1000 &&
          Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
          Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
          Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));
        await updateZoomMeetingViaApi(finalMeetingId, {
          topic: finalJudul,
          tanggal: finalTanggal,
          waktuMulai: finalMulai,
          waktuSelesai: finalSelesai,
          password: finalPasscode || undefined,
          waitingRoom: finalWaitingRoom,
          joinBeforeHost: finalJoinBeforeHost,
          use1000Account: use1000,
        });
      }

      const undanganText = [
        `Topik: ${finalJudul}`,
        `Tanggal: ${finalTanggal}`,
        `Waktu: ${finalMulai} - ${finalSelesai} WIB`,
        finalZoomLink ? `Join Zoom Meeting: ${finalZoomLink}` : null,
        finalMeetingId ? `Meeting ID: ${finalMeetingId}` : null,
        finalPasscode ? `Passcode: ${finalPasscode}` : null,
        finalHostKey ? `Host Key (Claim Host): ${finalHostKey}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      if (reqRow.zoom_meeting_id) {
        await supabaseAdmin
          .from("zoom_meetings")
          .update({
            kegiatan: finalJudul,
            tanggal: finalTanggal,
            waktu_mulai: finalMulai,
            waktu_selesai: finalSelesai,
            zoom_link: finalZoomLink || null,
            meeting_id: finalMeetingId || null,
            passcode: finalPasscode || null,
            jenis_rapat: finalJenisRapat,
            undangan_text: undanganText,
            updated_at: new Date().toISOString(),
          })
          .eq("id", reqRow.zoom_meeting_id);
      }

      const { data: updatedRequest, error: updateErr } = await supabaseAdmin
        .from("zoom_requests")
        .update({
          judul: finalJudul,
          tanggal: finalTanggal,
          waktu_mulai: finalMulai,
          waktu_selesai: finalSelesai,
          zoom_link: finalZoomLink || null,
          meeting_id: finalMeetingId || null,
          passcode: finalPasscode || null,
          host_key: finalHostKey || null,
          waiting_room: finalWaitingRoom,
          join_before_host: finalJoinBeforeHost,
          jenis_rapat: finalJenisRapat,
          catatan_editor: finalCatatan || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select("*")
        .single();

      if (updateErr) {
        throw updateErr;
      }

      let emailResult: { sent: boolean; error?: string } = { sent: false };
      if (resendEmail) {
        let zoomAccountName = "Zoom Pro KPPPA";
        if (updatedRequest.zoom_account_id) {
          const { data: accData } = await supabaseAdmin
            .from("zoom_accounts")
            .select("name")
            .eq("id", updatedRequest.zoom_account_id)
            .maybeSingle();
          if (accData?.name) zoomAccountName = accData.name;
        }
        emailResult = await sendEmailViaGoogleScript({
          type: "approved",
          requestId: updatedRequest.id,
          judul: updatedRequest.judul,
          tanggal: updatedRequest.tanggal,
          waktuMulai: updatedRequest.waktu_mulai,
          waktuSelesai: updatedRequest.waktu_selesai,
          namaPemohon: updatedRequest.nama_pemohon,
          emailPemohon: updatedRequest.email_pemohon,
          noHp: updatedRequest.no_hp || "-",
          unitKerja: updatedRequest.unit_kerja,
          kapasitas: updatedRequest.kapasitas,
          zoomAccountName,
          zoomLink: finalZoomLink,
          meetingId: finalMeetingId || "-",
          passcode: finalPasscode || "-",
          hostKey: finalHostKey || "-",
          catatanEditor: finalCatatan || "-",
        });
      }

      return jsonResponse({
        request: updatedRequest,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
      });
    }

    if (action === "syncZoomMeetings") {
      const [{ data: accounts }, { data: existingMeetings }] = await Promise.all([
        supabaseAdmin.from("zoom_accounts").select("id, name, email, kapasitas").eq("is_active", true),
        supabaseAdmin
          .from("zoom_meetings")
          .select("id, meeting_id, tanggal, waktu_mulai, waktu_selesai, kegiatan, zoom_link, status, zoom_account_id"),
      ]);

      const emailToCapacity = new Map<string, number>();
      const emailToAccount = new Map<string, { id: string; name: string }>();
      const syncedAccountIds = new Set<string>();
      for (const acc of accounts || []) {
        if (acc.email) {
          const emailLower = String(acc.email).toLowerCase().trim();
          emailToCapacity.set(emailLower, Number(acc.kapasitas) || 300);
          emailToAccount.set(emailLower, {
            id: acc.id,
            name: acc.name || acc.email,
          });
          syncedAccountIds.add(acc.id);
        }
      }

      const zoomApiRes = await fetchZoomApiUpcomingMeetings(emailToCapacity, true);
      const zoomApiMeetings = zoomApiRes.meetings;

      const todayWib = formatWibDate(Date.now());
      const existingByKey = new Map<string, any>();
      const existingByMeetingId = new Map<string, any[]>();
      for (const m of existingMeetings || []) {
        if (m.meeting_id) {
          const cleanId = String(m.meeting_id).replace(/\s+/g, "");
          existingByKey.set(`${cleanId}__${m.tanggal}__${normalizeTime(m.waktu_mulai)}`, m);
          const list = existingByMeetingId.get(cleanId) || [];
          list.push(m);
          existingByMeetingId.set(cleanId, list);
        }
      }

      const activeZoomIds = new Set<string>();
      const toInsert: Array<Record<string, unknown>> = [];
      let updatedCount = 0;
      let cancelledCount = 0;
      let skippedCount = 0;

      for (const zm of zoomApiMeetings) {
        if (Number.isNaN(zm.startMs) || Number.isNaN(zm.endMs)) continue;
        activeZoomIds.add(zm.meetingId);
        const tanggal = formatWibDate(zm.startMs);
        const waktuMulai = formatWibTime(zm.startMs);
        const waktuSelesai = formatWibTime(zm.endMs);
        const key = `${zm.meetingId}__${tanggal}__${waktuMulai}`;
        const matchedAccount = emailToAccount.get(zm.hostEmail);

        const exactMatch = existingByKey.get(key);
        if (exactMatch) {
          // Check if topic, end time, or join link changed in Zoom
          const newTopic = zm.topic || "Zoom Meeting";
          const newLink = zm.joinUrl || exactMatch.zoom_link;
          if (
            exactMatch.status === "Scheduled" &&
            (exactMatch.kegiatan !== newTopic ||
              normalizeTime(exactMatch.waktu_selesai) !== waktuSelesai ||
              (newLink && exactMatch.zoom_link !== newLink))
          ) {
            await supabaseAdmin
              .from("zoom_meetings")
              .update({
                kegiatan: newTopic,
                waktu_selesai: waktuSelesai,
                zoom_link: newLink,
                updated_at: new Date().toISOString(),
              })
              .eq("id", exactMatch.id);
            updatedCount++;
          } else {
            skippedCount++;
          }
          continue;
        }

        // If single-occurrence meeting was rescheduled in Zoom (same meeting_id, different date/time)
        const sameIdRows = existingByMeetingId.get(zm.meetingId) || [];
        if (sameIdRows.length === 1 && sameIdRows[0].status === "Scheduled" && sameIdRows[0].tanggal >= todayWib) {
          const row = sameIdRows[0];
          await supabaseAdmin
            .from("zoom_meetings")
            .update({
              tanggal,
              waktu_mulai: waktuMulai,
              waktu_selesai: waktuSelesai,
              kegiatan: zm.topic || row.kegiatan,
              zoom_link: zm.joinUrl || row.zoom_link,
              updated_at: new Date().toISOString(),
            })
            .eq("id", row.id);
          updatedCount++;
          existingByKey.set(key, row);
          continue;
        }

        existingByKey.set(key, { id: "new" });
        toInsert.push({
          zoom_account_id: matchedAccount?.id || null,
          tanggal,
          waktu_mulai: waktuMulai,
          waktu_selesai: waktuSelesai,
          kegiatan: zm.topic || "Zoom Meeting",
          lokasi: "Zoom Meeting",
          unit_kerja: matchedAccount?.name || zm.hostEmail,
          jenis_rapat: "Peminjaman Zoom",
          status: "Scheduled",
          zoom_link: zm.joinUrl || null,
          meeting_id: zm.meetingId,
          undangan_text: [
            `Topik: ${zm.topic}`,
            `Tanggal: ${tanggal}`,
            `Waktu: ${waktuMulai} - ${waktuSelesai} WIB`,
            zm.joinUrl ? `Join Zoom Meeting: ${zm.joinUrl}` : null,
            `Meeting ID: ${zm.meetingId}`,
          ]
            .filter(Boolean)
            .join("\n"),
        });
      }

      let insertedCount = 0;
      if (toInsert.length > 0) {
        const { error: insertErr } = await supabaseAdmin.from("zoom_meetings").insert(toInsert);
        if (insertErr) {
          // If concurrent sync hit unique constraint, insert safely one by one ignoring 23505
          if (insertErr.code === "23505") {
            for (const row of toInsert) {
              const { error: singleErr } = await supabaseAdmin.from("zoom_meetings").insert(row);
              if (!singleErr) insertedCount++;
            }
          } else {
            throw insertErr;
          }
        } else {
          insertedCount = toInsert.length;
        }
      }

      // Mark future Scheduled meetings from synced accounts as Cancelled if deleted in Zoom
      for (const m of existingMeetings || []) {
        if (
          m.status === "Scheduled" &&
          m.tanggal >= todayWib &&
          m.meeting_id &&
          (!m.zoom_account_id || syncedAccountIds.has(m.zoom_account_id))
        ) {
          const cleanId = String(m.meeting_id).replace(/\s+/g, "");
          if (/^\d{9,12}$/.test(cleanId) && !activeZoomIds.has(cleanId)) {
            await supabaseAdmin
              .from("zoom_meetings")
              .update({ status: "Cancelled", updated_at: new Date().toISOString() })
              .eq("id", m.id);
            cancelledCount++;
          }
        }
      }

      return jsonResponse({
        importedCount: insertedCount,
        updatedCount,
        cancelledCount,
        skippedCount,
        totalFetched: zoomApiMeetings.length,
      });
    }

    if (action === "deleteDirectZoomMeeting") {
      const { meetingId, zoomAccountId } = payload || {};
      if (!meetingId?.trim()) {
        return jsonResponse({ ok: true, skipped: true });
      }

      let zoomAccount: { kapasitas?: number } | null = null;
      if (zoomAccountId) {
        const { data: accData } = await supabaseAdmin
          .from("zoom_accounts")
          .select("kapasitas")
          .eq("id", zoomAccountId)
          .maybeSingle();
        zoomAccount = accData;
      }

      const use1000 =
        (zoomAccount?.kapasitas ?? 300) >= 1000 &&
        Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

      const cleanMeetingId = meetingId.replace(/\s+/g, "");
      const tryDelete = async (u1000: boolean) => {
        const token = await getZoomAccessToken(u1000);
        return fetch(
          `https://api.zoom.us/v2/meetings/${encodeURIComponent(cleanMeetingId)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          }
        );
      };

      let res = await tryDelete(use1000);
      const has1000 =
        Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

      if (res.status === 404 && has1000) {
        res = await tryDelete(!use1000);
      }

      // 204 = deleted, 404 = already deleted on Zoom
      if (!res.ok && res.status !== 404) {
        const errText = await res.text();
        throw new Error(`Gagal menghapus meeting di Zoom (${res.status}): ${errText}`);
      }

      return jsonResponse({ ok: true });
    }

    if (action === "createDirectZoomMeeting") {
      const {
        zoomAccountId,
        kapasitas,
        kegiatan,
        tanggal,
        waktuMulai,
        waktuSelesai,
        passcode,
        waitingRoom,
        joinBeforeHost,
      } = payload || {};

      if (!kegiatan?.trim() || !tanggal || !waktuMulai || !waktuSelesai) {
        return jsonResponse({ error: "Judul, tanggal, dan waktu wajib diisi." }, 400);
      }

      // Prevent duplicate Zoom meeting creation for identical active schedule
      const { data: dupMeeting } = await supabaseAdmin
        .from("zoom_meetings")
        .select("id, meeting_id")
        .eq("tanggal", tanggal)
        .eq("waktu_mulai", normalizeTime(waktuMulai))
        .eq("waktu_selesai", normalizeTime(waktuSelesai))
        .neq("status", "Cancelled")
        .ilike("kegiatan", kegiatan.trim())
        .limit(1)
        .maybeSingle();

      if (dupMeeting) {
        return jsonResponse(
          { error: "Jadwal rapat dengan judul dan waktu yang sama sudah ada (mencegah pembuatan ganda di Zoom)." },
          409
        );
      }

      let zoomAccount: { id: string; email?: string; kapasitas?: number; host_key?: string } | null = null;
      if (zoomAccountId) {
        const { data: accData } = await supabaseAdmin
          .from("zoom_accounts")
          .select("id, email, kapasitas, host_key")
          .eq("id", zoomAccountId)
          .maybeSingle();
        zoomAccount = accData;
      }

      const targetCap = zoomAccount?.kapasitas ?? (Number(kapasitas) || 300);
      const use1000 =
        targetCap >= 1000 &&
        Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

      let targetZoomEmail = zoomAccount?.email;
      if (!targetZoomEmail && !use1000 && targetCap >= 500 && targetCap < 1000) {
        const { data: acc500 } = await supabaseAdmin
          .from("zoom_accounts")
          .select("email")
          .eq("is_active", true)
          .gte("kapasitas", 500)
          .lt("kapasitas", 1000)
          .limit(1)
          .maybeSingle();
        if (acc500?.email) targetZoomEmail = acc500.email;
      }

      if (!targetZoomEmail && !use1000 && targetCap < 500) {
        const picked = await pickAvailableZoomHostEmail(
          supabaseAdmin,
          tanggal,
          waktuMulai,
          waktuSelesai
        );
        if (picked.email) targetZoomEmail = picked.email;
      }

      const created = await createZoomMeetingViaApi({
        zoomUserEmail: targetZoomEmail,
        topic: kegiatan.trim(),
        tanggal,
        waktuMulai,
        waktuSelesai,
        password: passcode?.trim() || undefined,
        waitingRoom: typeof waitingRoom === "boolean" ? waitingRoom : false,
        joinBeforeHost: typeof joinBeforeHost === "boolean" ? joinBeforeHost : true,
        use1000Account: use1000,
      });
      invalidateZoomCache();

      let resolvedZoomAccountId: string | null = zoomAccount?.id || null;
      if (!resolvedZoomAccountId && created.hostEmail) {
        const { data: allAccs } = await supabaseAdmin
          .from("zoom_accounts")
          .select("id, email")
          .eq("is_active", true);
        const found = (allAccs || []).find(
          (a: { email?: string }) => (a.email || "").toLowerCase().trim() === created.hostEmail
        );
        if (found) resolvedZoomAccountId = found.id;
      }

      return jsonResponse({
        joinUrl: created.joinUrl,
        meetingId: created.meetingId,
        passcode: created.passcode,
        hostKey: created.hostKey || zoomAccount?.host_key || "",
        hostEmail: created.hostEmail || "",
        resolvedZoomAccountId,
      });
    }

    if (action === "updateDirectZoomMeeting") {
      const {
        meetingId,
        zoomAccountId,
        kegiatan,
        tanggal,
        waktuMulai,
        waktuSelesai,
        passcode,
        waitingRoom,
        joinBeforeHost,
      } = payload || {};

      if (!meetingId?.trim()) {
        return jsonResponse({ error: "Meeting ID wajib diisi." }, 400);
      }

      let zoomAccount: { kapasitas?: number } | null = null;
      if (zoomAccountId) {
        const { data: accData } = await supabaseAdmin
          .from("zoom_accounts")
          .select("kapasitas")
          .eq("id", zoomAccountId)
          .maybeSingle();
        zoomAccount = accData;
      }

      const use1000 =
        (zoomAccount?.kapasitas ?? 300) >= 1000 &&
        Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

      await updateZoomMeetingViaApi(meetingId, {
        topic: kegiatan?.trim() || "Zoom Meeting",
        tanggal,
        waktuMulai,
        waktuSelesai,
        password: passcode?.trim() || undefined,
        waitingRoom: typeof waitingRoom === "boolean" ? waitingRoom : false,
        joinBeforeHost: typeof joinBeforeHost === "boolean" ? joinBeforeHost : true,
        use1000Account: use1000,
      });

      return jsonResponse({ ok: true });
    }

    if (action === "getZoomMeetingSettings") {
      const { meetingId, zoomAccountId } = payload || {};
      if (!meetingId?.trim()) {
        return jsonResponse({ error: "Meeting ID wajib diisi." }, 400);
      }

      let zoomAccount: { kapasitas?: number } | null = null;
      if (zoomAccountId) {
        const { data: accData } = await supabaseAdmin
          .from("zoom_accounts")
          .select("kapasitas")
          .eq("id", zoomAccountId)
          .maybeSingle();
        zoomAccount = accData;
      }

      const use1000 =
        (zoomAccount?.kapasitas ?? 300) >= 1000 &&
        Boolean(Deno.env.get("ZOOM_1000_ACCOUNT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_ID")) &&
        Boolean(Deno.env.get("ZOOM_1000_CLIENT_SECRET"));

      const details = await getZoomMeetingDetailsViaApi(meetingId, use1000);

      let resolvedZoomAccountId: string | null = null;
      if (details.hostEmail) {
        const { data: allAccs } = await supabaseAdmin
          .from("zoom_accounts")
          .select("id, email")
          .eq("is_active", true);
        const found = (allAccs || []).find(
          (a: { email?: string }) => (a.email || "").toLowerCase().trim() === details.hostEmail
        );
        if (found) resolvedZoomAccountId = found.id;
      }

      return jsonResponse({
        ...details,
        resolvedZoomAccountId,
      });
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("yanti-zoom Edge Function error:", msg);
    return jsonResponse({ error: msg || "Internal server error" }, 500);
  }
});
