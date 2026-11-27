import { describe, expect, it } from "vitest";
import {
  createDefaultGroupRoles,
  describeMediaPermissionError,
  getUserRoleInChat,
  hasBitmaskPermission,
  hasGroupPermission,
  PERM_ALL,
  PERM_CAN_ADD_MEMBERS,
  PERM_CAN_DELETE_OTHERS,
  PERM_CAN_MANAGE_ROLES,
  PERM_CAN_MANAGE_TOPICS,
  PERM_CAN_PIN,
  PERM_CAN_SPEAK_IN_VOICE,
} from "../utils/permissions.ts";

describe("Group RBAC Permissions & Bitmasks", () => {
  it("evaluates bitmask permissions accurately", () => {
    const modMask = PERM_CAN_PIN | PERM_CAN_DELETE_OTHERS | PERM_CAN_SPEAK_IN_VOICE;
    expect(hasBitmaskPermission(modMask, PERM_CAN_PIN)).toBe(true);
    expect(hasBitmaskPermission(modMask, PERM_CAN_DELETE_OTHERS)).toBe(true);
    expect(hasBitmaskPermission(modMask, PERM_CAN_MANAGE_ROLES)).toBe(false);
    expect(hasBitmaskPermission(PERM_ALL, PERM_CAN_MANAGE_ROLES)).toBe(true);
  });

  it("enforces creator, member, and developer bypass rules in groups", () => {
    const roles = createDefaultGroupRoles();
    const group = {
      isGroup: true,
      createdBy: "@owner",
      roles,
      memberRoles: {
        "@owner": "admin",
        "@mod": "moderator",
        "@regular": "member",
      },
    };

    expect(getUserRoleInChat(group, "@owner")?.id).toBe("admin");
    expect(getUserRoleInChat(group, "@mod")?.id).toBe("moderator");
    expect(getUserRoleInChat(group, "@unknown")?.id).toBe("member");

    expect(hasGroupPermission(group, "@owner", PERM_CAN_MANAGE_ROLES)).toBe(true);
    expect(hasGroupPermission(group, "@owner", PERM_CAN_ADD_MEMBERS)).toBe(true);
    expect(hasGroupPermission(group, "@mod", PERM_CAN_MANAGE_TOPICS)).toBe(true);
    expect(hasGroupPermission(group, "@mod", PERM_CAN_ADD_MEMBERS)).toBe(true);
    expect(hasGroupPermission(group, "@mod", PERM_CAN_MANAGE_ROLES)).toBe(false);
    expect(hasGroupPermission(group, "@regular", PERM_CAN_SPEAK_IN_VOICE)).toBe(true);
    expect(hasGroupPermission(group, "@regular", PERM_CAN_DELETE_OTHERS)).toBe(false);
    expect(hasGroupPermission(group, "@regular", PERM_CAN_ADD_MEMBERS)).toBe(false);

    // Legacy unmodified moderator role (bitmask 15) retains PERM_CAN_ADD_MEMBERS
    const legacyGroup = {
      isGroup: true,
      createdBy: "@owner",
      roles: [
        { id: "admin", name: "Admin", color: "#008069", permissions: 31 },
        { id: "moderator", name: "Moderator", color: "#0284c7", permissions: 15 },
        { id: "member", name: "Anëtar", color: "#64748b", permissions: 8 },
      ],
      memberRoles: { "@owner": "admin", "@mod": "moderator", "@regular": "member" },
    };
    expect(hasGroupPermission(legacyGroup, "@mod", PERM_CAN_ADD_MEMBERS)).toBe(true);
    expect(hasGroupPermission(legacyGroup, "@regular", PERM_CAN_ADD_MEMBERS)).toBe(false);

    // Explicitly customized moderator role without PERM_CAN_ADD_MEMBERS is denied
    const restrictedModGroup = {
      isGroup: true,
      createdBy: "@owner",
      roles: [
        { id: "moderator", name: "Moderator", color: "#0284c7", permissions: PERM_CAN_PIN },
      ],
      memberRoles: { "@mod": "moderator" },
    };
    expect(hasGroupPermission(restrictedModGroup, "@mod", PERM_CAN_ADD_MEMBERS)).toBe(false);

    // @developer bypasses group locks for moderation/audit
    expect(hasGroupPermission(group, "@developer", PERM_CAN_MANAGE_ROLES, true)).toBe(true);
  });

  it("maps WebRTC media permission errors to clear Albanian guidance", () => {
    expect(describeMediaPermissionError({ name: "NotAllowedError" }, "screen")).toContain(
      "Ndarja e ekranit"
    );
    expect(describeMediaPermissionError({ name: "NotFoundError" }, "camera")).toContain(
      "kamerë"
    );
    expect(describeMediaPermissionError({ name: "NotReadableError" }, "audio")).toContain(
      "aplikacion tjetër"
    );
  });
});
