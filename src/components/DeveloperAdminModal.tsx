import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  FileClock,
  HardDrive,
  Headphones,
  KeyRound,
  Laptop,
  Megaphone,
  PhoneCall,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Unlock,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react";
import { apiUrl } from "../utils/apiConfig";
import { UserAvatar } from "./UserAvatar";
import type {
  ActiveCallInfoDev,
  AppSettings,
  AuditLogItem,
  DirectoryUser,
  FeedbackItem,
  GlobalAnnouncement,
  ReportItem,
  ScheduledCallItem,
  UserSession,
  VoiceChannel,
  VoiceParticipantState,
} from "../types";

interface DevOverviewData {
  analytics: {
    totalUsers: number;
    onlineUsers: number;
    bannedUsers: number;
    totalChats: number;
    totalGroups: number;
    totalVoiceChannels: number;
    totalMessages: number;
    activeCalls: number;
    stories24h: number;
    pendingReports: number;
    mediaBlobsCount: number;
    mediaTotalMb: number;
  };
  users: DirectoryUser[];
  groups: Array<{
    id: string;
    name: string;
    createdBy: string;
    participants: string[];
    pendingInviteUsers: string[];
    messagesCount: number;
    lastTime: string;
    disappearMode: string;
  }>;
  voiceChannels: VoiceChannel[];
  sessions: Array<{
    tokenHash: string;
    username: string;
    displayName: string;
    deviceId: string;
    isDeveloper: boolean;
    expiresAt?: number | null;
    createdAt?: number;
  }>;
  reports: ReportItem[];
  feedbacks: FeedbackItem[];
  auditLogs: AuditLogItem[];
  settings: AppSettings;
  globalAnnouncement: GlobalAnnouncement | null;
  activeCalls: ActiveCallInfoDev[];
}

interface DeveloperAdminModalProps {
  open: boolean;
  onClose: () => void;
  session: UserSession;
  liveActiveCalls?: ActiveCallInfoDev[];
  voiceParticipantsByChannel?: Record<string, VoiceParticipantState[]>;
  scheduledCalls?: ScheduledCallItem[];
  onObserveCall: (call: ActiveCallInfoDev) => void;
  onObserveChat?: (chatId: string) => void;
  onObserveVoiceChannel?: (chatId: string, channelId: string) => void;
  onDeleteScheduledCall?: (id: string) => Promise<void> | void;
}

type DevTab =
  | "analytics"
  | "users"
  | "calls"
  | "rtc"
  | "moderation"
  | "groups"
  | "announcements"
  | "sessions"
  | "audit"
  | "backup"
  | "settings";

export const DeveloperAdminModal: React.FC<DeveloperAdminModalProps> = ({
  open,
  onClose,
  session,
  liveActiveCalls,
  voiceParticipantsByChannel = {},
  scheduledCalls = [],
  onObserveCall,
  onObserveChat,
  onObserveVoiceChannel,
  onDeleteScheduledCall,
}) => {
  const [tab, setTab] = useState<DevTab>("analytics");
  const [data, setData] = useState<DevOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Announcement state
  const [annTitle, setAnnTitle] = useState("Njoftim i Rëndësishëm");
  const [annMessage, setAnnMessage] = useState("");
  const [annSeverity, setAnnSeverity] = useState<"info" | "warning" | "critical">("info");

  // App config draft
  const [settingsDraft, setSettingsDraft] = useState<AppSettings>({
    maintenanceMode: false,
    allowNewRegistrations: true,
    maxMediaSizeMb: 25,
    mediaRetentionDays: 30,
    maxGroupCallParticipants: 20,
  });

  // WebRTC / TURN config state
  const [rtcStatus, setRtcStatus] = useState<{
    hasCloudflareTurn: boolean;
    cfSource: string;
    cfTurnKeyIdMasked: string;
    turnUrls: string;
    sfuUrl: string;
    hasTurnSecret: boolean;
    turnSecretSource: string;
    turnSecretMasked: string;
    ephemeralTurn: boolean;
    hasRelayServer: boolean;
    iceServersCount: number;
    cfLiveError: string | null;
  } | null>(null);
  const [cfAccountId, setCfAccountId] = useState("");
  const [cfAdminToken, setCfAdminToken] = useState("");
  const [manualCfKeyId, setManualCfKeyId] = useState("");
  const [manualCfToken, setManualCfToken] = useState("");
  const [manualTurnUrls, setManualTurnUrls] = useState("");
  const [manualSfuUrl, setManualSfuUrl] = useState("");
  const [generatedTurnSecret, setGeneratedTurnSecret] = useState<string | null>(null);
  const [coturnSnippet, setCoturnSnippet] = useState<string | null>(null);
  const [rtcBusy, setRtcBusy] = useState(false);

  const loadRtcStatus = async () => {
    try {
      const resp = await fetch(apiUrl("/api/dev/rtc/status"), {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) return;
      const json = await resp.json();
      setRtcStatus(json);
      setManualTurnUrls(json.turnUrls || "");
      setManualSfuUrl(json.sfuUrl || "");
    } catch {
      // ignore
    }
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const resp = await fetch(apiUrl("/api/dev/overview"), {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = (await resp.json()) as DevOverviewData & { error?: string };
      if (!resp.ok) throw new Error(json.error || "Ngarkimi dështoi.");
      setData(json);
      setSettingsDraft(json.settings);
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Nuk u ngarkuan të dhënat.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && session.isDeveloper) {
      void loadOverview();
      void loadRtcStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session.isDeveloper]);

  // Security guard: strictly @developer only
  if (!open || !session.isDeveloper) return null;

  const activeCallsList =
    liveActiveCalls && liveActiveCalls.length > 0 ? liveActiveCalls : data?.activeCalls || [];

  const handleBanToggle = async (u: DirectoryUser) => {
    const endpoint = u.isBanned
      ? `/api/dev/users/${encodeURIComponent(u.username)}/unban`
      : `/api/dev/users/${encodeURIComponent(u.username)}/ban`;
    try {
      const resp = await fetch(apiUrl(endpoint), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          reason: u.isBanned ? "" : "Bllokuar nga konsola administrative @developer",
        }),
      });
      if (!resp.ok) throw new Error("Operacioni dështoi.");
      setStatusMsg({
        ok: true,
        text: u.isBanned ? `U hoq bllokimi për ${u.username}` : `U bllokua ${u.username}`,
      });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Veprimi mbi përdoruesin dështoi." });
    }
  };

  const handleResetDevice = async (username: string) => {
    try {
      const resp = await fetch(
        apiUrl(`/api/dev/users/${encodeURIComponent(username)}/reset-device`),
        {
          method: "POST",
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: `U lirua pajisja për ${username}` });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Lirimi i pajisjes dështoi." });
    }
  };

  const handleDeleteUser = async (username: string) => {
    try {
      const resp = await fetch(apiUrl(`/api/dev/users/${encodeURIComponent(username)}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: `Përdoruesi ${username} u fshi plotësisht.` });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Fshirja e përdoruesit dështoi." });
    }
  };

  const handleResolveReport = async (id: string, status: "resolved" | "dismissed") => {
    try {
      const resp = await fetch(apiUrl(`/api/dev/reports/${encodeURIComponent(id)}`), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: "Raportimi u përditësua." });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Përditësimi i raportimit dështoi." });
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    try {
      const resp = await fetch(apiUrl(`/api/dev/groups/${encodeURIComponent(groupId)}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: "Grupi u fshi." });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Fshirja e grupit dështoi." });
    }
  };

  const handleDeleteVoiceChannel = async (vcId: string) => {
    try {
      const resp = await fetch(
        apiUrl(`/api/dev/voice-channels/${encodeURIComponent(vcId)}`),
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: "Dhoma e zërit u fshi." });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Fshirja e dhomës së zërit dështoi." });
    }
  };

  const handleSendAnnouncement = async (clear = false) => {
    try {
      const resp = await fetch(apiUrl("/api/dev/announcements"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(
          clear
            ? { clear: true }
            : { title: annTitle, message: annMessage, severity: annSeverity }
        ),
      });
      if (!resp.ok) throw new Error();
      setStatusMsg({
        ok: true,
        text: clear ? "Njoftimi global u hoq." : "Njoftimi global u dërgua te të gjithë!",
      });
      if (!clear) setAnnMessage("");
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Veprimi mbi njoftimin dështoi." });
    }
  };

  const handleRevokeSession = async (tokenHash: string) => {
    try {
      const resp = await fetch(
        apiUrl(`/api/dev/sessions/${encodeURIComponent(tokenHash)}`),
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: "Sesioni i pajisjes u revokua." });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Revokimi dështoi." });
    }
  };

  const handleMediaCleanup = async () => {
    try {
      const resp = await fetch(apiUrl("/api/dev/media/cleanup"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ retentionDays: settingsDraft.mediaRetentionDays }),
      });
      const json = (await resp.json()) as { deletedCount?: number; freedBytes?: number };
      if (!resp.ok) throw new Error();
      setStatusMsg({
        ok: true,
        text: `Pastrimi u krye: ${json.deletedCount || 0} skedarë të vjetër u fshinë (${(
          (json.freedBytes || 0) /
          (1024 * 1024)
        ).toFixed(2)} MB).`,
      });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Pastrimi i mediave dështoi." });
    }
  };

  const handleExportBackup = async () => {
    try {
      const resp = await fetch(apiUrl("/api/dev/backup"), {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) throw new Error();
      const json = await resp.json();
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `whatsapp-shqip-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({ ok: true, text: "Backup JSON u shkarkua." });
    } catch {
      setStatusMsg({ ok: false, text: "Eksportimi dështoi." });
    }
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const resp = await fetch(apiUrl("/api/dev/restore"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(parsed),
      });
      const json = (await resp.json()) as {
        restoredUsers?: number;
        restoredChats?: number;
        error?: string;
      };
      if (!resp.ok) throw new Error(json.error);
      setStatusMsg({
        ok: true,
        text: `U rikthyen ${json.restoredUsers || 0} përdorues dhe ${json.restoredChats || 0} biseda.`,
      });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Rikthimi i backup-it dështoi." });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const resp = await fetch(apiUrl("/api/dev/settings"), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(settingsDraft),
      });
      if (!resp.ok) throw new Error();
      setStatusMsg({ ok: true, text: "Konfigurimet globale u ruajtën!" });
      void loadOverview();
    } catch {
      setStatusMsg({ ok: false, text: "Ruajtja e konfigurimeve dështoi." });
    }
  };

  const filteredUsers = (data?.users || []).filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const handleProvisionCloudflareTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    setRtcBusy(true);
    try {
      const resp = await fetch(apiUrl("/api/dev/rtc/cloudflare-provision"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ accountId: cfAccountId.trim(), apiToken: cfAdminToken.trim() }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        keyIdMasked?: string;
        iceServersCount?: number;
      };
      if (!resp.ok || !json.ok) {
        setStatusMsg({ ok: false, text: json.error || "Krijimi i Cloudflare TURN dështoi." });
      } else {
        setCfAdminToken("");
        setStatusMsg({
          ok: true,
          text: `Cloudflare TURN u gjenerua dhe u aktivizua (${json.keyIdMasked}, ${json.iceServersCount} servera ICE)!`,
        });
        void loadRtcStatus();
      }
    } catch {
      setStatusMsg({ ok: false, text: "Gabim rrjeti gjatë lidhjes me Cloudflare." });
    } finally {
      setRtcBusy(false);
    }
  };

  const handleGenerateTurnSecret = async () => {
    setRtcBusy(true);
    try {
      const resp = await fetch(apiUrl("/api/dev/rtc/generate-turn-secret"), {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        turnSecret?: string;
        coturnSnippet?: string;
        error?: string;
      };
      if (!resp.ok || !json.ok) throw new Error(json.error || "Dështoi");
      setGeneratedTurnSecret(json.turnSecret || null);
      setCoturnSnippet(json.coturnSnippet || null);
      setStatusMsg({ ok: true, text: "TURN_SECRET i ri 256-bit u gjenerua dhe u ruajt i enkriptuar!" });
      void loadRtcStatus();
    } catch {
      setStatusMsg({ ok: false, text: "Gjenerimi i TURN_SECRET dështoi." });
    } finally {
      setRtcBusy(false);
    }
  };

  const handleSaveManualRtc = async (e: React.FormEvent) => {
    e.preventDefault();
    setRtcBusy(true);
    try {
      const resp = await fetch(apiUrl("/api/dev/rtc/save-manual"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          ...(manualCfKeyId.trim() ? { cfTurnKeyId: manualCfKeyId.trim() } : {}),
          ...(manualCfToken.trim() ? { cfTurnApiToken: manualCfToken.trim() } : {}),
          turnUrls: manualTurnUrls.trim(),
          sfuUrl: manualSfuUrl.trim(),
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        hasRelayServer?: boolean;
        iceServersCount?: number;
        cfLiveError?: string | null;
      };
      if (!resp.ok || !json.ok) {
        setStatusMsg({ ok: false, text: json.error || "Ruajtja dështoi." });
      } else {
        setManualCfToken("");
        setStatusMsg({
          ok: true,
          text: json.cfLiveError
            ? `U ruajt, por Cloudflare ktheu: ${json.cfLiveError}`
            : `Konfigurimi WebRTC u ruajt (${json.iceServersCount} ICE servera, Relay: ${json.hasRelayServer ? "AKTIV" : "Fallback WebSocket"}).`,
        });
        void loadRtcStatus();
      }
    } catch {
      setStatusMsg({ ok: false, text: "Ruajtja e konfigurimit TURN dështoi." });
    } finally {
      setRtcBusy(false);
    }
  };

  const handleTestRtcLive = async () => {
    setRtcBusy(true);
    try {
      const resp = await fetch(apiUrl("/api/dev/rtc/test"), {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        latencyMs?: number;
        ephemeralTurn?: boolean;
        hasRelayServer?: boolean;
        iceServersCount?: number;
        cfLiveError?: string | null;
      };
      if (resp.ok && json.ok) {
        setStatusMsg({
          ok: !json.cfLiveError,
          text: json.cfLiveError
            ? `Testi u krye (${json.latencyMs}ms) me gabim Cloudflare: ${json.cfLiveError}`
            : `Testi WebRTC kaloi me sukses (${json.latencyMs}ms): ${json.iceServersCount} servera ICE, TURN Relay ${json.hasRelayServer ? "AKTIV" : "JO AKTIV (STUN + WS Relay)"}.`,
        });
        void loadRtcStatus();
      }
    } catch {
      setStatusMsg({ ok: false, text: "Testi i serverëve RTC dështoi." });
    } finally {
      setRtcBusy(false);
    }
  };

  const navItems: Array<{ id: DevTab; label: string; icon: React.ReactNode }> = [
    { id: "analytics", label: "Analitika", icon: <Activity className="w-4 h-4" /> },
    { id: "users", label: "Përdoruesit", icon: <Users className="w-4 h-4" /> },
    { id: "calls", label: `Thirrjet (${activeCallsList.length})`, icon: <PhoneCall className="w-4 h-4" /> },
    { id: "rtc", label: "WebRTC & TURN", icon: <Radio className="w-4 h-4" /> },
    { id: "moderation", label: "Moderimi", icon: <AlertTriangle className="w-4 h-4" /> },
    { id: "groups", label: "Grupet & Zëri", icon: <Database className="w-4 h-4" /> },
    { id: "announcements", label: "Njoftim Global", icon: <Megaphone className="w-4 h-4" /> },
    { id: "sessions", label: "Pajisjet & Sesionet", icon: <Laptop className="w-4 h-4" /> },
    { id: "audit", label: "Audit Log", icon: <FileClock className="w-4 h-4" /> },
    { id: "backup", label: "Backup & Media", icon: <HardDrive className="w-4 h-4" /> },
    { id: "settings", label: "Konfigurimi", icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 md:p-6">
      <div className="w-full max-w-6xl h-[92vh] bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Admin Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base leading-tight">
                Konsola Administrative · @developer
              </h2>
              <p className="text-xs text-slate-400">
                Menaxhim i plotë i sistemit, moderim, vëzhgim i fshehtë dhe konfigurime
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Rifresko
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`px-5 py-2 text-xs font-medium flex items-center justify-between ${
              statusMsg.ok
                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
            }`}
          >
            <span>{statusMsg.text}</span>
            <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Sidebar Navigation */}
          <nav className="md:w-56 shrink-0 bg-slate-50 dark:bg-[#111827] border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 p-2 flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 whitespace-nowrap transition cursor-pointer ${
                  tab === item.id
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Main Workspace */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-slate-100">
            {tab === "analytics" && data && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {[
                    { label: "Përdorues Total", val: data.analytics.totalUsers, sub: `${data.analytics.onlineUsers} në linjë tani` },
                    { label: "Biseda & Grupe", val: data.analytics.totalChats, sub: `${data.analytics.totalGroups} grupe, ${data.analytics.totalVoiceChannels} dhoma zëri` },
                    { label: "Mesazhe Totale", val: data.analytics.totalMessages, sub: `${data.analytics.stories24h} story (24h)` },
                    { label: "Media në Databazë", val: `${data.analytics.mediaTotalMb} MB`, sub: `${data.analytics.mediaBlobsCount} skedarë të deduplifikuar` },
                    { label: "Thirrje Aktive", val: activeCallsList.length, sub: "Gati për vëzhgim të fshehtë" },
                    { label: "Raportime në Pritje", val: data.analytics.pendingReports, sub: `${data.feedbacks.length} feedback gjithsej` },
                    { label: "Përdorues të Bllokuar", val: data.analytics.bannedUsers, sub: "Llogari me BAN aktiv" },
                    { label: "Sesione Aktive", val: data.sessions.length, sub: "Pajisje të autentifikuara" },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                      <div className="text-2xl font-bold mt-1 tabular-nums">{kpi.val}</div>
                      <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "users" && (
              <div className="space-y-4">
                <div className="relative max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Kërko përdorues sipas emrit ose @username..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm outline-none"
                  />
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 uppercase">
                      <tr>
                        <th className="p-3">Përdoruesi</th>
                        <th className="p-3">Statusi</th>
                        <th className="p-3">Pajisja</th>
                        <th className="p-3 text-right">Veprime</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredUsers.map((u) => (
                        <tr key={u.username} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                          <td className="p-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                name={u.name}
                                initials={u.initials}
                                color={u.color}
                                avatarUrl={u.avatarUrl}
                                size="sm"
                                online={u.online}
                              />
                              <div>
                                <div className="font-semibold">{u.name}</div>
                                <div className="text-slate-500">{u.username}</div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            {u.isBanned ? (
                              <span className="text-rose-500 font-semibold">Bllokuar (BAN)</span>
                            ) : u.online ? (
                              <span className="text-emerald-600 font-semibold">Në linjë</span>
                            ) : (
                              <span className="text-slate-500">{u.lastSeen || "Jashtë linje"}</span>
                            )}
                          </td>
                          <td className="p-3 font-mono text-[11px] text-slate-500">
                            {u.deviceId ? u.deviceId.slice(0, 12) + "..." : "E lirë"}
                          </td>
                          <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void handleResetDevice(u.username)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs cursor-pointer"
                            >
                              Liro Pajisjen
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleBanToggle(u)}
                              className={`px-2.5 py-1 rounded-lg text-xs text-white cursor-pointer ${
                                u.isBanned
                                  ? "bg-emerald-600 hover:bg-emerald-700"
                                  : "bg-amber-600 hover:bg-amber-700"
                              }`}
                            >
                              {u.isBanned ? "Hiq BAN" : "BAN"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u.username)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
                            >
                              Fshi
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "calls" && (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                  Vëzhgimi i fshehtë lejon @developer të dëgjojë dhe shikojë telefonatat aktive në kohë reale. Asnjë pjesëmarrës nuk sheh praninë tuaj; mikrofoni dhe kamera juaj qëndrojnë të çaktivizuara.
                </div>
                {activeCallsList.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    Nuk ka asnjë telefonatë aktive në këtë moment.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeCallsList.map((call) => (
                      <div
                        key={call.callId}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-emerald-600/15 text-emerald-600 flex items-center justify-center">
                            {call.callType === "video" ? (
                              <Video className="w-5 h-5" />
                            ) : (
                              <PhoneCall className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-sm">{call.chatName}</div>
                            <div className="text-xs text-slate-500">
                              Nisi: {call.fromName} ({call.fromUsername}) · Pjesëmarrës aktivë:{" "}
                              {call.joinedParticipants.length}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onObserveCall(call);
                            onClose();
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-90 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          Vëzhgo Fshehtas
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <CalendarClock className="w-4 h-4 text-emerald-600" />
                    Thirrjet e Planifikuara ({scheduledCalls.length})
                  </div>
                  {scheduledCalls.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nuk ka thirrje të planifikuara me link.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {scheduledCalls.map((sc) => (
                        <div
                          key={sc.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold">
                              {sc.title} ·{" "}
                              <span className="font-mono text-emerald-600">{sc.code}</span>
                            </div>
                            <div className="text-slate-500">
                              {new Date(sc.scheduledFor).toLocaleString("sq-AL")} · nga {sc.createdBy} (
                              {sc.callType === "video" ? "Video" : "Audio"})
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {onObserveChat && (
                              <button
                                type="button"
                                onClick={() => {
                                  onObserveChat(sc.chatId);
                                  onClose();
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                              >
                                Hap bisedën
                              </button>
                            )}
                            {onDeleteScheduledCall && (
                              <button
                                type="button"
                                onClick={() => void onDeleteScheduledCall(sc.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs cursor-pointer"
                              >
                                Anulo
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "moderation" && data && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold mb-2">Raportimet e Përdoruesve</h3>
                  {data.reports.length === 0 ? (
                    <p className="text-xs text-slate-500">Nuk ka raportime.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.reports.map((rep) => (
                        <div
                          key={rep.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="text-xs space-y-0.5">
                            <div className="font-semibold">
                              {rep.reporterUsername} raportoi {rep.targetUsername} ·{" "}
                              <span className="text-amber-600">{rep.reason}</span>
                            </div>
                            {rep.details && <p className="text-slate-500">{rep.details}</p>}
                            <div className="text-[11px] text-slate-400">
                              Statusi: {rep.status}
                            </div>
                          </div>
                          {rep.status === "pending" && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleResolveReport(rep.id, "resolved")}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Zgjidh
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleResolveReport(rep.id, "dismissed")}
                                className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs cursor-pointer"
                              >
                                Hidh poshtë
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold mb-2">Feedback-et nga Përdoruesit</h3>
                  <div className="space-y-2">
                    {data.feedbacks.map((fb) => (
                      <div
                        key={fb.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>
                            {fb.displayName} ({fb.username}) · {fb.category}
                          </span>
                          <span className="text-slate-400 tabular-nums">{fb.time}</span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{fb.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "groups" && data && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold mb-2">Grupet Aktive</h3>
                  <div className="space-y-2">
                    {data.groups.map((g) => (
                      <div
                        key={g.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="text-xs">
                          <div className="font-semibold text-sm">{g.name}</div>
                          <div className="text-slate-500">
                            Krijuar nga {g.createdBy || "—"} · {g.participants.length} anëtarë ·{" "}
                            {g.messagesCount} mesazhe
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {onObserveChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onObserveChat(g.id);
                                onClose();
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Vëzhgo bisedën
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteGroup(g.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Fshi Grupin
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold mb-2">Dhomat e Zërit (Vëzhgim i fshehtë)</h3>
                  <div className="space-y-2">
                    {data.voiceChannels.map((vc) => {
                      const activeCount = (voiceParticipantsByChannel[vc.id] || []).length;
                      return (
                        <div
                          key={vc.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold flex items-center gap-2">
                              <span>{vc.name}</span>
                              {activeCount > 0 && (
                                <span className="rounded-md bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  {activeCount} aktivë tani
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">Grup ID: {vc.chatId}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {onObserveVoiceChannel && (
                              <button
                                type="button"
                                onClick={() => {
                                  onObserveVoiceChannel(vc.chatId, vc.id);
                                  onClose();
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Headphones className="w-3.5 h-3.5" /> Dëgjo në heshtje
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteVoiceChannel(vc.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white cursor-pointer"
                            >
                              Fshi
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === "announcements" && (
              <div className="max-w-xl space-y-4">
                <h3 className="text-sm font-bold">Njoftim Global për Të Gjithë Përdoruesit</h3>
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Titulli i njoftimit"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
                <select
                  value={annSeverity}
                  onChange={(e) =>
                    setAnnSeverity(e.target.value as "info" | "warning" | "critical")
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                >
                  <option value="info">Informacion (Blu/Smarald)</option>
                  <option value="warning">Paralajmërim (Verdhë)</option>
                  <option value="critical">Kritik / Urgjent (Kuq)</option>
                </select>
                <textarea
                  rows={4}
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  placeholder="Shkruaj mesazhin që do t'u shfaqet menjëherë të gjithë përdoruesve..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSendAnnouncement(false)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Publiko Njoftimin Global
                  </button>
                  {data?.globalAnnouncement && (
                    <button
                      type="button"
                      onClick={() => void handleSendAnnouncement(true)}
                      className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      Hiq Njoftimin Aktiv
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "sessions" && data && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold">Sesione dhe Pajisje të Autentifikuara</h3>
                {data.sessions.map((s) => (
                  <div
                    key={s.tokenHash}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold">
                        {s.displayName} ({s.username})
                      </div>
                      <div className="text-slate-500 font-mono">
                        Pajisja: {s.deviceId} · Token: {s.tokenHash.slice(0, 14)}...
                      </div>
                    </div>
                    {!s.isDeveloper && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.tokenHash)}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white cursor-pointer"
                      >
                        Revoko
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {tab === "audit" && data && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold mb-2">Regjistri i Sigurisë (Audit Log)</h3>
                {data.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between gap-4"
                  >
                    <div>
                      <span className="font-mono font-bold text-emerald-600">{log.action}</span>{" "}
                      <span className="font-semibold">{log.target}</span>
                      <div className="text-slate-500 mt-0.5">{log.details}</div>
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(log.createdAt).toLocaleString("sq-AL")}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === "backup" && data && (
              <div className="max-w-xl space-y-5">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-bold">Optimizimi i Ruajtjes së Mediave</h3>
                  <p className="text-xs text-slate-500">
                    Skedarët e rinj deduplifikohen automatikisht përmes SHA-256. Aktualisht janë{" "}
                    <strong className="tabular-nums">{data.analytics.mediaBlobsCount}</strong> skedarë
                    ({data.analytics.mediaTotalMb} MB).
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleMediaCleanup()}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Pastro Mediat më të Vjetra se {settingsDraft.mediaRetentionDays} Ditë
                  </button>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-bold">Backup & Restore i Databazës</h3>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => void handleExportBackup()}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" /> Shkarko Backup JSON
                    </button>
                    <label className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-4 h-4" /> Ngarko & Rikthe JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleRestoreBackup(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {tab === "rtc" && (
              <div className="max-w-2xl space-y-5">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">Statusi i WebRTC, TURN & Audio/Video Relay</h3>
                      <p className="text-xs text-slate-500">
                        {rtcStatus?.hasRelayServer
                          ? "TURN Relay aktiv: thirrjet kalojnë direkt nëpërmjet UDP/TLS edhe në rrjete celulare CGNAT."
                          : "Aktualisht aktiv: STUN P2P + Relay i shpejtë WebSocket (2.8s). Aktivizo Cloudflare TURN ose coturn për video HD pa vonesë në rrjete mobile."}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={rtcBusy}
                      onClick={() => void handleTestRtcLive()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Testo TURN Tani
                    </button>
                  </div>

                  {rtcStatus && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-1">
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Cloudflare TURN</div>
                        <div className="font-bold mt-0.5">
                          {rtcStatus.hasCloudflareTurn
                            ? `Aktiv (${rtcStatus.cfTurnKeyIdMasked})`
                            : "Jo i konfiguruar"}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">TURN_SECRET (Auto)</div>
                        <div className="font-bold mt-0.5 font-mono">
                          {rtcStatus.hasTurnSecret ? rtcStatus.turnSecretMasked : "Mungon"}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Servera ICE Gjithsej</div>
                        <div className="font-bold mt-0.5 tabular-nums">
                          {rtcStatus.iceServersCount} ({rtcStatus.hasRelayServer ? "TURN + STUN" : "STUN + WS"})
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Auto-provision Cloudflare TURN */}
                <form
                  onSubmit={(e) => void handleProvisionCloudflareTurn(e)}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-sm font-bold">Gjenero Automatikisht Cloudflare TURN Key</h4>
                  </div>
                  <p className="text-xs text-slate-500">
                    Vendos Account ID dhe një API Token me lejen{" "}
                    <strong>Realtime Admin</strong> (ose <strong>Realtime Calls Write</strong>). Serveri do të krijojë vetë{" "}
                    <code>CLOUDFLARE_TURN_KEY_ID</code> dhe <code>CLOUDFLARE_TURN_API_TOKEN</code> dhe do t'i ruajë të enkriptuara.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={cfAccountId}
                      onChange={(e) => setCfAccountId(e.target.value)}
                      placeholder="Cloudflare Account ID (p.sh. 87ac1232...)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      type="password"
                      value={cfAdminToken}
                      onChange={(e) => setCfAdminToken(e.target.value)}
                      placeholder="Cloudflare API Token (me Realtime Admin)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={rtcBusy || !cfAccountId.trim() || !cfAdminToken.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Gjenero & Aktivizo Cloudflare TURN
                  </button>
                </form>

                {/* Auto-generated TURN_SECRET & coturn config */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold">TURN_SECRET i Gjeneruar Automatikisht (coturn HMAC)</h4>
                      <p className="text-xs text-slate-500">
                        Gjenerohet automatikisht nga serveri për autentifikim afatshkurtër (12h) në çdo server coturn.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={rtcBusy}
                      onClick={() => void handleGenerateTurnSecret()}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Gjenero TURN_SECRET të Ri
                    </button>
                  </div>
                  {generatedTurnSecret && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[11px] break-all">
                        <span className="flex-1">{generatedTurnSecret}</span>
                        <button
                          type="button"
                          onClick={() => void navigator.clipboard?.writeText(generatedTurnSecret)}
                          className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
                          title="Kopjo"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {coturnSnippet && (
                        <pre className="p-3 rounded-lg bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto">
                          {coturnSnippet}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                {/* Manual TURN / CF Key / SFU form */}
                <form
                  onSubmit={(e) => void handleSaveManualRtc(e)}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <h4 className="text-sm font-bold">Vendosje Manuale (Cloudflare Key / coturn / LiveKit SFU)</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={manualCfKeyId}
                      onChange={(e) => setManualCfKeyId(e.target.value)}
                      placeholder="CLOUDFLARE_TURN_KEY_ID (opsionale)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      type="password"
                      value={manualCfToken}
                      onChange={(e) => setManualCfToken(e.target.value)}
                      placeholder="CLOUDFLARE_TURN_API_TOKEN (opsionale)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={manualTurnUrls}
                      onChange={(e) => setManualTurnUrls(e.target.value)}
                      placeholder="TURN_URLS (p.sh. turn:turn.domain.com:3478?transport=udp)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={manualSfuUrl}
                      onChange={(e) => setManualSfuUrl(e.target.value)}
                      placeholder="SFU_URL (p.sh. wss://livekit.domain.com)"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={rtcBusy}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Ruaj & Apliko Menjëherë
                  </button>
                </form>
              </div>
            )}

            {tab === "settings" && (
              <form onSubmit={(e) => void handleSaveSettings(e)} className="max-w-lg space-y-4">
                <h3 className="text-sm font-bold">Konfigurimi Global i Aplikacionit</h3>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium">Modaliteti Mirëmbajtje (Maintenance)</div>
                    <div className="text-xs text-slate-500">
                      Ndalo hyrjet e reja të përdoruesve gjatë mirëmbajtjes
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsDraft.maintenanceMode}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, maintenanceMode: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium">Lejo Regjistrime të Reja</div>
                    <div className="text-xs text-slate-500">
                      Përdoruesit e rinj mund të krijojnë llogari
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsDraft.allowNewRegistrations}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, allowNewRegistrations: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Maks Media (MB)</label>
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={settingsDraft.maxMediaSizeMb}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          maxMediaSizeMb: Number(e.target.value) || 25,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Mbajtja e Mediave (Ditë)</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={settingsDraft.mediaRetentionDays}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          mediaRetentionDays: Number(e.target.value) || 30,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Maks Pjesëmarrës Call</label>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={settingsDraft.maxGroupCallParticipants}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          maxGroupCallParticipants: Number(e.target.value) || 20,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Ruaj Konfigurimin
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
