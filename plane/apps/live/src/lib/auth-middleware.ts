/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { Request, Response, NextFunction } from "express";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { logger } from "@plane/logger";
import { env } from "@/env";

const HMAC_TIMESTAMP_HEADER = "x-plane-live-timestamp";
const HMAC_SIGNATURE_HEADER = "x-plane-live-signature";
const HMAC_CLOCK_SKEW_MS = 5 * 60 * 1000;

const stableStringify = (value: unknown): string => {
  if (value === undefined || value === null) return "";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
};

export const getLiveRequestBodyHash = (body: unknown): string =>
  createHash("sha256").update(stableStringify(body)).digest("hex");

export const getLiveRequestSignaturePayload = ({
  bodyHash,
  method,
  path,
  timestamp,
}: {
  bodyHash: string;
  method: string;
  path: string;
  timestamp: string;
}) => [method.toUpperCase(), path, timestamp, bodyHash].join("\n");

export const createLiveRequestSignature = ({
  body,
  method,
  path,
  secret,
  timestamp,
}: {
  body: unknown;
  method: string;
  path: string;
  secret: string;
  timestamp: string;
}) =>
  createHmac("sha256", secret)
    .update(
      getLiveRequestSignaturePayload({
        bodyHash: getLiveRequestBodyHash(body),
        method,
        path,
        timestamp,
      })
    )
    .digest("hex");

const safeCompare = (left: string, right: string): boolean => {
  try {
    const leftBuffer = Buffer.from(left, "hex");
    const rightBuffer = Buffer.from(right, "hex");
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
  } catch {
    return false;
  }
};

export const validateLiveRequestSignature = ({
  body,
  method,
  path,
  secret,
  signature,
  timestamp,
}: {
  body: unknown;
  method: string;
  path: string;
  secret: string;
  signature?: string | string[];
  timestamp?: string | string[];
}) => {
  const timestampValue = Array.isArray(timestamp) ? timestamp[0] : timestamp;
  const signatureValue = Array.isArray(signature) ? signature[0] : signature;

  if (!timestampValue || !signatureValue) return false;

  const timestampMs = Number(timestampValue);
  if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > HMAC_CLOCK_SKEW_MS) {
    return false;
  }

  const expectedSignature = createLiveRequestSignature({
    body,
    method,
    path,
    secret,
    timestamp: timestampValue,
  });

  return safeCompare(signatureValue, expectedSignature);
};

/**
 * Express middleware to verify authentication for protected live endpoints.
 *
 * Preferred authentication uses a timestamped HMAC signature over method, path,
 * timestamp, and a canonical request body hash. The old static secret header is
 * accepted temporarily for rollout compatibility.
 */
export const requireSecretKey = (req: Request, res: Response, next: NextFunction): void => {
  const secretKey = req.headers["live-server-secret-key"] || req.headers["x-admin-secret-key"];
  const path = req.originalUrl || req.url || req.path;
  const hasValidSignature = validateLiveRequestSignature({
    body: req.body,
    method: req.method,
    path,
    secret: env.LIVE_SERVER_SECRET_KEY,
    signature: req.headers[HMAC_SIGNATURE_HEADER],
    timestamp: req.headers[HMAC_TIMESTAMP_HEADER],
  });
  const hasValidLegacySecret = secretKey === env.LIVE_SERVER_SECRET_KEY;

  if (!hasValidSignature && !hasValidLegacySecret) {
    logger.warn(
      `[AUTH] Unauthorized access attempt: method=${req.method} path=${req.path} ip=${req.ip} auth=${
        req.headers[HMAC_SIGNATURE_HEADER] ? "hmac" : "legacy-or-missing"
      }`
    );

    res.status(401).json({
      error: "Unauthorized",
      status: 401,
    });
    return;
  }

  next();
};
