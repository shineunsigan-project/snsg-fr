"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { useIsLoggedIn } from "../hooks/useIsLoggedIn";
import { setAccessToken } from "@/shared/lib/api/accessToken";
import { getLoginRedirect } from "@/shared/lib/kakaoLogin";
import { PageStatus } from "@/shared/ui/PageStatus";
import { showToast } from "@/shared/ui/sonner";

/**
 * 카카오 인증을 마친 서버가 돌려보내는 화면 (USER_FLOW §4.2)
 * - 실패(`?error=<코드>`): 로그인 복구를 하지 않고 로그인 화면으로 간다. 남아 있는 세션 때문에 성공으로 넘어가지 않게 한다
 * - 신규 회원(`?signUp=true`, 가입 토큰 쿠키가 있음): 프로필 완성으로 간다
 * - 기존 회원(refresh token 쿠키가 있음): access token을 받아 원래 화면으로 돌아간다
 */
export function AuthCallback() {
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  if (errorCode !== null) return <FailedCallback errorCode={errorCode} />;
  const isSignUp = searchParams.get("signUp") === "true";
  return isSignUp ? <SignUpCallback /> : <LoginCallback />;
}

/**
 * 실패 코드별 안내. 서버는 코드만 주고 화면 문구는 FE가 정한다 (snsg-be api-guide "로그인이 실패했을 때")
 * 동의를 취소했으면 안내하지 않는다(null). 정해지지 않은 코드는 일반 실패로 안내한다
 */
function getFailureMessage(errorCode: string) {
  switch (errorCode) {
    case "SOCIAL_LOGIN_CANCELED":
      return null;
    case "SOCIAL_USER_FETCH_FAILED":
    case "INTERNAL_ERROR":
      return "지금은 로그인할 수 없어요. 잠시 후 다시 시도해 주세요.";
    default:
      return "로그인하지 못했어요. 다시 시도해 주세요.";
  }
}

function FailedCallback({ errorCode }: { errorCode: string }) {
  const router = useRouter();
  // 개발 모드에서 effect가 두 번 실행돼도 토스트는 한 번만 띄운다
  const hasHandledRef = useRef(false);

  useEffect(() => {
    if (hasHandledRef.current) return;
    hasHandledRef.current = true;
    const message = getFailureMessage(errorCode);
    if (message) showToast(message, { variant: "error" });
    // 예전 표시용 쿠키가 남아 있으면 앱 서버가 로그인 화면 대신 홈으로 보내므로 지운다 (SHI-186)
    setAccessToken(null);
    router.replace("/login");
  }, [errorCode, router]);

  return <PageStatus message="로그인 처리 중..." />;
}

function SignUpCallback() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/signup");
  }, [router]);

  return <PageStatus message="로그인 처리 중..." />;
}

function LoginCallback() {
  const router = useRouter();
  // 재발급 API(POST /api/v1/auth/tokens)로 access token을 받는다
  const isLoggedIn = useIsLoggedIn();

  useEffect(() => {
    if (isLoggedIn === undefined) return;
    if (isLoggedIn) {
      router.replace(getLoginRedirect());
      return;
    }
    // TODO(F-3): 실패 화면이 정해지면 alert를 바꾼다
    alert("로그인에 실패했습니다.");
    // 재발급이 네트워크 오류로 실패하면 표시용 쿠키가 예전 값으로 남을 수 있다. 지워야 로그인 화면이 홈으로 돌려보내지 않는다(SHI-186)
    setAccessToken(null);
    router.replace("/login");
  }, [isLoggedIn, router]);

  return <PageStatus message="로그인 처리 중..." />;
}
