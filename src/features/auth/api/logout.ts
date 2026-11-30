import { apiClient } from "@/shared/lib/api/client";

/** 로그아웃 — 서버의 refresh token을 지우고 쿠키를 만료시킨다. 쿠키만 있으면 되고 access token은 없거나 만료돼도 된다 (api-guide 로그아웃) */
export async function deleteTokens() {
  await apiClient.delete("/api/v1/auth/tokens");
}
