import type { GroupRole } from "../types.ts";

export const PERM_CAN_PIN = 1 << 0; // 1
export const PERM_CAN_DELETE_OTHERS = 1 << 1; // 2
export const PERM_CAN_MANAGE_TOPICS = 1 << 2; // 4
export const PERM_CAN_SPEAK_IN_VOICE = 1 << 3; // 8
export const PERM_CAN_MANAGE_ROLES = 1 << 4; // 16
export const PERM_CAN_ADD_MEMBERS = 1 << 5; // 32

export const PERM_ALL =
  PERM_CAN_PIN |
  PERM_CAN_DELETE_OTHERS |
  PERM_CAN_MANAGE_TOPICS |
  PERM_CAN_SPEAK_IN_VOICE |
  PERM_CAN_MANAGE_ROLES |
  PERM_CAN_ADD_MEMBERS;

export const PERMISSION_DEFINITIONS = [
  { bit: PERM_CAN_PIN, key: "can_pin", label: "Fikso mesazhe (can_pin)" },
  { bit: PERM_CAN_DELETE_OTHERS, key: "can_delete_others", label: "Fshi mesazhet e të tjerëve (can_delete_others)" },
  { bit: PERM_CAN_MANAGE_TOPICS, key: "can_manage_topics", label: "Menaxho temat & dhomat e zërit (can_manage_topics)" },
  { bit: PERM_CAN_SPEAK_IN_VOICE, key: "can_speak_in_voice", label: "Flit në kanalet zanore (can_speak_in_voice)" },
  { bit: PERM_CAN_ADD_MEMBERS, key: "can_add_members", label: "Shto anëtarë të rinj në grup (can_add_members)" },
  { bit: PERM_CAN_MANAGE_ROLES, key: "can_manage_roles", label: "Menaxho rolet dhe lejet (can_manage_roles)" },
] as const;

export function createDefaultGroupRoles(): GroupRole[] {
  return [
    {
      id: "admin",
      name: "Admin",
      color: "#d97706",
      permissions: PERM_ALL,
    },
    {
      id: "moderator",
      name: "Moderator",
      color: "#0284c7",
      permissions:
        PERM_CAN_PIN |
        PERM_CAN_DELETE_OTHERS |
        PERM_CAN_MANAGE_TOPICS |
        PERM_CAN_SPEAK_IN_VOICE |
        PERM_CAN_ADD_MEMBERS,
    },
    {
      id: "vip",
      name: "VIP",
      color: "#7c3aed",
      permissions: PERM_CAN_PIN | PERM_CAN_SPEAK_IN_VOICE,
    },
    {
      id: "support",
      name: "Mbështetje",
      color: "#059669",
      permissions: PERM_CAN_PIN | PERM_CAN_MANAGE_TOPICS | PERM_CAN_SPEAK_IN_VOICE,
    },
    {
      id: "member",
      name: "Anëtar",
      color: "#64748b",
      permissions: PERM_CAN_SPEAK_IN_VOICE,
    },
  ];
}

export const DEFAULT_GROUP_TOPICS: Array<{ topicId: string; name: string }> = [
  { topicId: "general", name: "Të Përgjithshme" },
  { topicId: "media", name: "Media" },
  { topicId: "announcements", name: "Njoftime" },
  { topicId: "support", name: "Mbështetje" },
];

export function hasBitmaskPermission(mask: number, permBit: number): boolean {
  return (mask & permBit) === permBit;
}

export function getUserRoleInChat(
  chat: {
    isGroup?: boolean;
    createdBy?: string;
    roles?: GroupRole[];
    memberRoles?: Record<string, string>;
  } | null | undefined,
  username: string
): GroupRole | null {
  if (!chat || !chat.isGroup) return null;
  const roles = chat.roles && chat.roles.length > 0 ? chat.roles : createDefaultGroupRoles();
  const assignedId = chat.memberRoles?.[username];
  if (assignedId) {
    const found = roles.find((r) => r.id === assignedId);
    if (found) return found;
  }
  if (chat.createdBy === username) {
    return roles.find((r) => r.id === "admin") || roles[0] || null;
  }
  return roles.find((r) => r.id === "member") || {
    id: "member",
    name: "Anëtar",
    color: "#64748b",
    permissions: PERM_CAN_SPEAK_IN_VOICE,
  };
}

export function hasGroupPermission(
  chat: {
    isGroup?: boolean;
    createdBy?: string;
    roles?: GroupRole[];
    memberRoles?: Record<string, string>;
  } | null | undefined,
  username: string,
  permBit: number,
  isDeveloper = false
): boolean {
  if (isDeveloper) return true;
  if (!chat) return false;
  if (!chat.isGroup) return permBit === PERM_CAN_PIN || permBit === PERM_CAN_SPEAK_IN_VOICE;
  if (chat.createdBy === username) return true;
  const role = getUserRoleInChat(chat, username);
  if (!role) return permBit === PERM_CAN_SPEAK_IN_VOICE;
  if (role.id === "admin") return true;
  // Backward compatibility for unmodified legacy moderator preset persisted before PERM_CAN_ADD_MEMBERS (bit 32)
  if (permBit === PERM_CAN_ADD_MEMBERS && role.id === "moderator" && role.permissions === 15) {
    return true;
  }
  return hasBitmaskPermission(role.permissions, permBit);
}

export type MediaPermissionState = "granted" | "denied" | "prompt" | "unsupported";

export async function queryMediaPermissionState(
  name: "microphone" | "camera"
): Promise<MediaPermissionState> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices) {
    return "unsupported";
  }
  if (!navigator.permissions?.query) {
    return "prompt";
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
      return status.state;
    }
    return "prompt";
  } catch {
    return "prompt";
  }
}

export function describeMediaPermissionError(
  err: unknown,
  kind: "audio" | "video" | "camera" | "screen"
): string {
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    if (kind === "screen") {
      return "Ndarja e ekranit u anulua ose nuk u lejua nga shfletuesi.";
    }
    if (kind === "camera" || kind === "video") {
      return "Leja për kamerën/mikrofonin u refuzua. Hape te cilësimet e shfletuesit dhe provo përsëri.";
    }
    return "Leja për mikrofonin u refuzua. Mund të vazhdosh si dëgjues ose lejo mikrofonin te shfletuesi.";
  }

  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return kind === "camera" || kind === "video"
      ? "Nuk u gjet asnjë kamerë e lidhur në këtë pajisje."
      : "Nuk u gjet asnjë mikrofon në këtë pajisje. Po vazhdon në modalitetin dëgjues.";
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Pajisja (mikrofoni ose kamera) po përdoret nga një aplikacion tjetër.";
  }

  if (name === "SecurityError" || (typeof window !== "undefined" && !window.isSecureContext)) {
    return "Kërkohet lidhje e sigurt HTTPS për të hapur mikrofonin ose kamerën.";
  }

  return kind === "screen"
    ? "Ndarja e ekranit nuk u nis dot në këtë pajisje."
    : "Nuk u hap dot pajisja audio/video. Kontrollo lejet e shfletuesit.";
}

