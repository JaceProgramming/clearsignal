// Upload parser (D7). Runs in the browser. JSON array of LogEvent, or CSV with header
// ts,ip,user,method,path,status,bytes,ua (+ optional apiKey,role,sessionId). 2 MB cap.
// Throws an Error with a one-line message on bad input; never returns partial garbage.
import type { HttpMethod, LogEvent, ParseUploadFn } from "@/types";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const ROLES = ["user", "admin", "service"] as const;
const REQUIRED_CSV = ["ts", "ip", "user", "method", "path", "status", "bytes", "ua"];

type Row = Record<string, unknown>;

const autoId = (i: number) => `U-${String(i + 1).padStart(6, "0")}`;

function str(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
}

function toEvent(row: Row, i: number, where: string): LogEvent {
  const ts = str(row.ts);
  if (!ts || Number.isNaN(Date.parse(ts))) throw new Error(`${where}: invalid or missing ts`);
  const ip = str(row.ip);
  if (!ip) throw new Error(`${where}: missing ip`);
  const method = str(row.method)?.toUpperCase() as HttpMethod | undefined;
  if (!method || !METHODS.includes(method)) throw new Error(`${where}: method must be one of ${METHODS.join(", ")}`);
  const path = str(row.path);
  if (!path) throw new Error(`${where}: missing path`);
  const status = Number(str(row.status));
  if (!Number.isInteger(status) || status < 100 || status > 599) throw new Error(`${where}: invalid status`);
  const bytesRaw = str(row.bytes);
  const bytes = bytesRaw === undefined ? 0 : Number(bytesRaw);
  if (!Number.isFinite(bytes) || bytes < 0) throw new Error(`${where}: invalid bytes`);
  const role = str(row.role);
  if (role !== undefined && !(ROLES as readonly string[]).includes(role)) throw new Error(`${where}: role must be user, admin or service`);

  const e: LogEvent = { id: str(row.id) ?? autoId(i), ts: new Date(Date.parse(ts)).toISOString(), ip, method, path, status, bytes };
  const user = str(row.user);
  const apiKey = str(row.apiKey);
  const sessionId = str(row.sessionId);
  const ua = str(row.ua);
  if (user) e.user = user;
  if (apiKey) e.apiKey = apiKey;
  if (sessionId) e.sessionId = sessionId;
  if (role) e.role = role as LogEvent["role"];
  if (ua) e.ua = ua;
  return e;
}

/** RFC 4180-ish: quoted fields, doubled quotes, commas and newlines inside quotes. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (quoted) throw new Error("CSV: unterminated quoted field");
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

function parseCsv(text: string): LogEvent[] {
  const rows = csvRows(text);
  if (rows.length === 0) throw new Error("CSV is empty");
  const header = rows[0].map((h) => h.trim());
  const missing = REQUIRED_CSV.filter((h) => !header.includes(h));
  if (missing.length) throw new Error(`CSV header is missing: ${missing.join(", ")}`);
  return rows.slice(1).map((cells, i) => {
    const row: Row = {};
    header.forEach((h, k) => (row[h] = cells[k]));
    return toEvent(row, i, `CSV line ${i + 2}`);
  });
}

function parseJson(text: string): LogEvent[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("File is not valid JSON");
  }
  if (!Array.isArray(data)) throw new Error("JSON must be an array of log events");
  return data.map((x, i) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error(`JSON item ${i + 1}: not an object`);
    return toEvent(x as Row, i, `JSON item ${i + 1}`);
  });
}

export const parseUpload: ParseUploadFn = (text, filename) => {
  if (new TextEncoder().encode(text).length > MAX_UPLOAD_BYTES) throw new Error("File is larger than 2 MB");
  const body = text.replace(/^﻿/, "");
  if (body.trim() === "") throw new Error("File is empty");
  const lower = filename.toLowerCase();
  const looksJson = lower.endsWith(".json") || (!lower.endsWith(".csv") && /^\s*\[/.test(body));
  const events = looksJson ? parseJson(body) : parseCsv(body);
  if (events.length === 0) throw new Error("File has no log events");
  const ids = new Set<string>();
  for (const e of events) {
    if (ids.has(e.id)) throw new Error(`Duplicate event id: ${e.id}`);
    ids.add(e.id);
  }
  return events;
};
