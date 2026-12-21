import jwt from "jsonwebtoken";
import TypeUZError from "./error";
import { isDevEnvironment } from "./misc";

const DEV_FALLBACK_SECRET =
  "typeuz_dev_fallback_jwt_secret_not_for_production_use";

const getSecret = (): string => {
  const secret = process.env["JWT_SECRET"];
  if (secret === undefined || secret === null || secret === "") {
    if (!isDevEnvironment()) {
      throw new Error("JWT_SECRET is required in production");
    }
    return DEV_FALLBACK_SECRET;
  }
  return secret;
};

export type JwtPayload = {
  uid: string;
  email: string;
  admin?: boolean;
  customAuth?: boolean;
  tokenVersion?: number;
  iat?: number;
  exp?: number;
};

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, getSecret(), { expiresIn: "30d" });
}

export function assertJwtConfigured(): void {
  void getSecret();
}

export function verifyToken(token: string): JwtPayload {
  try {
    return jwt.verify(token, getSecret()) as JwtPayload;
  } catch {
    throw new TypeUZError(401, "Invalid or expired token");
  }
}
