// AES-256-GCM 대칭 암호화.
//
// 마스터 키: .env 의 SETTINGS_MASTER_KEY (base64 인코딩된 32바이트).
// 생성: `openssl rand -base64 32` 또는 PowerShell:
//   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
//
// 출력 포맷: base64( iv(12B) || authTag(16B) || ciphertext )

import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

let _key: Buffer | null = null;

function masterKey(): Buffer {
  if (_key) return _key;
  const raw = process.env.SETTINGS_MASTER_KEY;
  if (!raw) {
    throw new Error(
      "SETTINGS_MASTER_KEY 환경변수가 없습니다. .env 에 32바이트 base64 키를 설정하세요.",
    );
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== KEY_LEN) {
    throw new Error(
      `SETTINGS_MASTER_KEY 길이 오류: ${buf.length}바이트 (32바이트 base64 필요).`,
    );
  }
  _key = buf;
  return buf;
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGORITHM, masterKey(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decryptSecret(encoded: string): string {
  const buf = Buffer.from(encoded, "base64");
  if (buf.length < IV_LEN + TAG_LEN + 1) {
    throw new Error("암호문이 너무 짧습니다 (손상되었거나 잘못된 포맷).");
  }
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
  const ct = buf.subarray(IV_LEN + TAG_LEN);
  const decipher = createDecipheriv(ALGORITHM, masterKey(), iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return pt.toString("utf8");
}

export function maskSecret(plaintext: string): string {
  if (!plaintext) return "";
  if (plaintext.length <= 8) return "•".repeat(plaintext.length);
  return `${plaintext.slice(0, 4)}…${plaintext.slice(-4)}`;
}
