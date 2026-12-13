import { identityCodecs } from "./identity.js";
import type { SupportedFile } from "./schema.js";

export interface CellCodec {
  decode(raw: string): unknown;
  encode(value: unknown): string;
}

const text: CellCodec = {
  decode: (raw) => raw || undefined,
  encode: (value) => String(value ?? "")
};

const codecs: Record<SupportedFile, Record<string, CellCodec>> = {
  ...identityCodecs,
  "orgs.csv": {}
};

function codec(name: SupportedFile, field: string) {
  return codecs[name][field] ?? text;
}

export function decodeRow(name: SupportedFile, values: Record<string, string>) {
  return Object.fromEntries(Object.entries(values).map(([key, raw]) => [key, codec(name, key).decode(raw)]));
}

export function encodeRow(name: SupportedFile, values: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, codec(name, key).encode(value)])
  );
}
