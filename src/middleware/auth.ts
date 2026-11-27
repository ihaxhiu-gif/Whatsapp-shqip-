import type { Request, Response, NextFunction } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth } from "../lib/firebase-admin.ts";
import {
  deleteAuthSessionByToken,
  findAuthSessionByToken,
  hashSessionToken,
  type AuthSessionRecord,
} from "../db/repository.ts";

export interface AuthenticatedRequest extends Request {
  authSession?: AuthSessionRecord;
  firebaseUser?: DecodedIdToken;
}

export function createRequireAuth(
  activeTokens: Map<string, AuthSessionRecord>,
  ensureStoreLoaded: () => Promise<void>,
  getBanStatus?: (username: string) => { isBanned: boolean; banReason?: string | null } | null
) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      await ensureStoreLoaded();
    } catch {
      res.status(503).json({ error: "Baza e të dhënave nuk është gati për momentin." });
      return;
    }

    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      res.status(401).json({ error: "Sesioni nuk është i autorizuar." });
      return;
    }

    const firebaseHeader = String(req.headers["x-firebase-token"] || "").trim();
    if (firebaseHeader) {
      try {
        req.firebaseUser = await adminAuth.verifyIdToken(firebaseHeader);
      } catch {
        // Optional Firebase identity link header ignored if expired/invalid when session token is valid
      }
    }

    const hashedToken = hashSessionToken(token);
    let session = activeTokens.get(hashedToken) || activeTokens.get(token);

    if (session && session.expiresAt && session.expiresAt <= Date.now()) {
      activeTokens.delete(hashedToken);
      activeTokens.delete(token);
      void deleteAuthSessionByToken(hashedToken).catch(() => {});
      session = undefined;
    }

    if (!session) {
      try {
        const dbSession = await findAuthSessionByToken(token);
        if (dbSession) {
          activeTokens.set(dbSession.token, dbSession);
          session = dbSession;
        }
      } catch {
        res.status(500).json({ error: "Gabim gjatë verifikimit të sesionit." });
        return;
      }
    }

    if (!session) {
      // Allow direct Firebase ID token verification if passed as Bearer token
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        req.firebaseUser = decoded;
        for (const s of activeTokens.values()) {
          if (s.firebaseUid && s.firebaseUid === decoded.uid) {
            if (!s.expiresAt || s.expiresAt > Date.now()) {
              session = s;
              break;
            }
          }
        }
      } catch {
        // Not a Firebase ID token
      }
    }

    if (!session) {
      res.status(401).json({ error: "Sesioni nuk është i autorizuar." });
      return;
    }

    if (!session.isDeveloper && getBanStatus) {
      const ban = getBanStatus(session.username);
      if (ban?.isBanned) {
        res.status(403).json({
          banned: true,
          reason: ban.banReason || "",
          error: `Llogaria jote (${session.username}) është bllokuar nga administratori.${
            ban.banReason ? ` Arsyeja: ${ban.banReason}` : ""
          }`,
        });
        return;
      }
    }

    req.authSession = session;
    next();
  };
}

export async function verifyOptionalFirebaseToken(
  idToken?: string
): Promise<DecodedIdToken | null> {
  if (!idToken || typeof idToken !== "string") return null;
  try {
    return await adminAuth.verifyIdToken(idToken.trim());
  } catch {
    return null;
  }
}
