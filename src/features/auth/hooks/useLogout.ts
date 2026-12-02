import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deleteTokens } from "../api/logout";
import { clearSession } from "../lib/clearSession";

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteTokens,
    // 서버가 세션을 끝냈다고 응답했을 때만 이 기기의 로그인 상태를 비운다.
    // 요청이 닿지 않았는데 화면만 비우면 HttpOnly 쿠키가 남아 새로고침 때 로그인이 돌아오고, 공용 기기에서 다음 사람이 이어 쓸 수 있다.
    // 서버는 쿠키가 없거나 이미 끝난 세션도 200으로 응답하므로(멱등) 실패는 세션이 끝났는지 알 수 없는 경우(요청이 닿지 않음, 서버 오류)다
    onSuccess: () => clearSession(queryClient),
  });
}
