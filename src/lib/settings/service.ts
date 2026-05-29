// 설정값 조회/쓰기 서비스.
//
// 캐시 정책:
//   - 프로세스 메모리에 30초 TTL.
//   - setSetting() 시 해당 키만 무효화.
//   - 동일 키 동시 호출은 inflight Promise 공유 (캐시 스탬피드 방지).
//
// 보안:
//   - DB 에는 isSecret=true 인 항목만 암호문 저장. 평문은 메모리에서만.
//   - listSettings({ revealSecrets:false }) 는 마스킹된 미리보기만 반환.

import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto";
import { getSettingDef, SETTING_CATALOG, SETTING_KEYS, type SettingDef } from "./catalog";

const TTL_MS = 30_000;

interface CacheEntry {
  value: string | null;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<string | null>>();

function readEnvFallback(def: SettingDef): string | null {
  if (!def.envFallback) return null;
  const v = process.env[def.envFallback];
  return v && v.length > 0 ? v : null;
}

async function loadFromDb(key: string): Promise<string | null> {
  const def = getSettingDef(key);
  if (!def) {
    throw new Error(`알 수 없는 설정 키: "${key}". catalog 에 등록되지 않았습니다.`);
  }

  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (row?.value) {
    return def.isSecret ? decryptSecret(row.value) : row.value;
  }
  // DB 미설정 → .env fallback → defaultValue
  return readEnvFallback(def) ?? def.defaultValue ?? null;
}

/** 단일 키 조회 (캐시 적용). 알 수 없는 키면 throw. */
export async function getSetting(key: string): Promise<string | null> {
  const cached = cache.get(key);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = loadFromDb(key)
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + TTL_MS });
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

/** API key 헬퍼 — 없으면 명시적 에러로 빠르게 죽음. */
export async function requireSetting(key: string, friendlyName?: string): Promise<string> {
  const v = await getSetting(key);
  if (!v) {
    throw new Error(
      `${friendlyName ?? key} 가 설정되지 않았습니다. 관리자 모드 > 설정 또는 .env 에서 등록하세요.`,
    );
  }
  return v;
}

export interface UpsertOptions {
  updatedBy?: string | null;
}

/** 단일 키 저장. 빈 문자열이면 삭제(=null)로 처리. */
export async function setSetting(
  key: string,
  rawValue: string,
  opts: UpsertOptions = {},
): Promise<void> {
  const def = getSettingDef(key);
  if (!def) {
    throw new Error(`알 수 없는 설정 키: "${key}".`);
  }

  const value = rawValue.trim();

  if (value.length === 0) {
    await prisma.appSetting.upsert({
      where: { key },
      create: {
        key,
        value: null,
        isSecret: def.isSecret,
        category: def.category,
        updatedBy: opts.updatedBy ?? null,
      },
      update: {
        value: null,
        isSecret: def.isSecret,
        category: def.category,
        updatedBy: opts.updatedBy ?? null,
      },
    });
  } else {
    const stored = def.isSecret ? encryptSecret(value) : value;
    await prisma.appSetting.upsert({
      where: { key },
      create: {
        key,
        value: stored,
        isSecret: def.isSecret,
        category: def.category,
        updatedBy: opts.updatedBy ?? null,
      },
      update: {
        value: stored,
        isSecret: def.isSecret,
        category: def.category,
        updatedBy: opts.updatedBy ?? null,
      },
    });
  }

  cache.delete(key);
  inflight.delete(key);
}

export interface SettingListItem {
  key: string;
  label: string;
  description: string;
  category: SettingDef["category"];
  isSecret: boolean;
  restartRequired: boolean;
  placeholder?: string;
  /** 비밀이 아닐 때만 실제 값. 비밀이면 null. */
  value: string | null;
  /** 비밀이면 마스킹된 미리보기 (예: `sk-1...x4z2`). 미설정이면 null. */
  preview: string | null;
  /** DB 에 저장돼 있는지 (값이 null/공백 아닌지). */
  hasDbValue: boolean;
  /** .env fallback 으로 값이 잡힌 상태인지. */
  fromEnvFallback: boolean;
  updatedAt: Date | null;
  updatedBy: string | null;
}

/** 전체 카탈로그 항목 + 현재값(비밀은 마스킹) 리스트. 관리자 UI 전용. */
export async function listSettings(): Promise<SettingListItem[]> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: SETTING_KEYS } },
  });
  const byKey = new Map(rows.map((r) => [r.key, r]));

  return SETTING_KEYS.map((key): SettingListItem => {
    const def = SETTING_CATALOG[key];
    const row = byKey.get(key);
    const hasDbValue = !!row?.value;
    const dbDecrypted = row?.value
      ? def.isSecret
        ? decryptSecret(row.value)
        : row.value
      : null;
    const envValue = readEnvFallback(def);
    const effective = dbDecrypted ?? envValue ?? def.defaultValue ?? null;

    return {
      key,
      label: def.label,
      description: def.description,
      category: def.category,
      isSecret: def.isSecret,
      restartRequired: def.restartRequired ?? false,
      placeholder: def.placeholder,
      value: def.isSecret ? null : effective,
      preview: def.isSecret && effective ? maskSecret(effective) : null,
      hasDbValue,
      fromEnvFallback: !hasDbValue && !!envValue,
      updatedAt: row?.updatedAt ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  });
}

/** 테스트/수동 디버깅용 — 캐시 전체 비움. */
export function invalidateAllCache(): void {
  cache.clear();
  inflight.clear();
}
