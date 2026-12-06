// Upload parser (D7). Runs in the browser. JSON array of LogEvent, or CSV with header
// ts,ip,user,method,path,status,bytes,ua (+ optional apiKey,role,sessionId), or an Nginx/Apache
// combined or common access log (detected by content, H6). 2 MB cap.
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

// ---- Nginx/Apache access logs (H6) ----
// combined: ip ident user [08/Dec/2026:09:30:00 +0000] "GET /path HTTP/1.1" 200 1234 "referer" "ua"
// common:   the same without the two trailing quoted fields.
const ACCESS_LINE =
  /^(\S+) \S+ (\S+) \[([^\]]+)\] "((?:[^"\\]|\\.)*)" (\d{3}) (\S+)(?: "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)")?\s*$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CLF_TIME = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))? ([+-])(\d{2})(\d{2})$/;

function clfToIso(s: string): string | undefined {
  const m = CLF_TIME.exec(s);
  if (!m) return undefined;
  const mon = MONTHS.indexOf(m[2][0].toUpperCase() + m[2].slice(1).toLowerCase());
  if (mon < 0) return undefined;
  const ms = m[7] ? Number(m[7].padEnd(3, "0")) : 0;
  const local = Date.UTC(Number(m[3]), mon, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]), ms);
  const offset = (m[8] === "-" ? -1 : 1) * (Number(m[9]) * 60 + Number(m[10])) * 60_000;
  const t = local - offset;
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

const unescapeLog = (s: string) =>
  s.replace(/\\x([0-9a-fA-F]{2})|\\(.)/g, (_, hex: string | undefined, ch: string | undefined) =>
    hex ? String.fromCharCode(parseInt(hex, 16)) : (ch as string),
  );
const escapeLog = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

function firstLine(text: string): string {
  for (const line of text.split(/\r?\n/)) if (line.trim() !== "") return line.trim();
  return "";
}

const looksLikeAccessLog = (text: string) => ACCESS_LINE.test(firstLine(text));

function accessLine(line: string): Omit<LogEvent, "id"> | undefined {
  const m = ACCESS_LINE.exec(line.trim());
  if (!m) return undefined;
  const [, ip, remoteUser, time, request, statusRaw, bytesRaw, , uaRaw] = m;
  const ts = clfToIso(time);
  if (!ts) return undefined;
  const req = unescapeLog(request);
  const sp = req.indexOf(" ");
  if (sp < 0) return undefined;
  const method = req.slice(0, sp) as HttpMethod;
  if (!METHODS.includes(method)) return undefined;
  const path = req.slice(sp + 1).replace(/ HTTP\/[\d.]+$/, "");
  if (!path) return undefined;
  const status = Number(statusRaw);
  const bytes = bytesRaw === "-" ? 0 : Number(bytesRaw);
  if (!Number.isInteger(bytes) || bytes < 0) return undefined;
  const e: Omit<LogEvent, "id"> = { ts, ip, method, path, status, bytes };
  if (remoteUser !== "-") e.user = unescapeLog(remoteUser);
  const ua = uaRaw === undefined ? undefined : unescapeLog(uaRaw);
  if (ua && ua !== "-") e.ua = ua;
  return e;
}

function parseAccessLog(text: string): LogEvent[] {
  const out: LogEvent[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const e = accessLine(line);
    if (e) out.push({ id: `L-${String(out.length + 1).padStart(6, "0")}`, ...e });
  }
  if (out.length === 0) throw new Error("No valid access-log lines found");
  return out;
}

function toClfTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`;
}

/** Nginx/Apache combined log format, user in $remote_user. API key, role and session are not representable. */
export function toAccessLog(events: LogEvent[]): string {
  return events
    .map((e) => {
      const user = e.user ? e.user.replace(/\s/g, "_") : "-";
      const ua = e.ua ? escapeLog(e.ua) : "-";
      return `${e.ip} - ${user} [${toClfTime(e.ts)}] "${e.method} ${escapeLog(e.path)} HTTP/1.1" ${e.status} ${e.bytes} "-" "${ua}"`;
    })
    .join("\n") + (events.length ? "\n" : "");
}

export const parseUpload: ParseUploadFn = (text, filename) => {
  if (new TextEncoder().encode(text).length > MAX_UPLOAD_BYTES) throw new Error("File is larger than 2 MB");
  const body = text.replace(/^﻿/, "");
  if (body.trim() === "") throw new Error("File is empty");
  const lower = filename.toLowerCase();
  const looksJson = lower.endsWith(".json") || (!lower.endsWith(".csv") && /^\s*\[/.test(body));
  const events = looksLikeAccessLog(body) ? parseAccessLog(body) : looksJson ? parseJson(body) : parseCsv(body);
  if (events.length === 0) throw new Error("File has no log events");
  const ids = new Set<string>();
  for (const e of events) {
    if (ids.has(e.id)) throw new Error(`Duplicate event id: ${e.id}`);
    ids.add(e.id);
  }
  return events;
};
