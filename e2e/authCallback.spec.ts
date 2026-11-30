import { expect, test, type Page } from "@playwright/test";

// 카카오 로그인 콜백 실패 `/auth/callback?error=<코드>` (USER_FLOW §4.2, SHI-230, snsg-be api-guide "로그인이 실패했을 때")

const TEMPORARY_MESSAGE =
  "지금은 로그인할 수 없어요. 잠시 후 다시 시도해 주세요.";
const FAILED_MESSAGE = "로그인하지 못했어요. 다시 시도해 주세요.";

const ok = (data: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({ isSuccess: true, data }),
});

const fail = (status: number, code: string) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify({ isSuccess: false, code, message: "" }),
});

/** 재발급은 loggedIn에 따라 성공·실패한다. 로그인 전에 보던 화면을 저장해 두고, 뜬 알림창은 모아 둔다 */
async function openCallback(
  page: Page,
  query: string,
  { loggedIn = false } = {},
) {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await page.addInitScript(() => {
    sessionStorage.setItem("loginRedirect", "/my");
  });
  await page.route("**/api/v1/**", (route) =>
    route.fulfill(fail(404, "NOT_FOUND")),
  );
  await page.route("**/api/v1/auth/tokens", (route) =>
    route.fulfill(
      loggedIn
        ? ok({ accessToken: "e2e-access-token" })
        : fail(401, "INVALID_REFRESH_TOKEN"),
    ),
  );
  await page.goto(`/auth/callback?${query}`);
  return dialogs;
}

const cases = [
  { code: "SOCIAL_USER_FETCH_FAILED", message: TEMPORARY_MESSAGE },
  { code: "INTERNAL_ERROR", message: TEMPORARY_MESSAGE },
  { code: "INVALID_OAUTH_STATE", message: FAILED_MESSAGE },
  { code: "INVALID_SOCIAL_CODE", message: FAILED_MESSAGE },
  { code: "UNSUPPORTED_SOCIAL_PROVIDER", message: FAILED_MESSAGE },
  { code: "SOMETHING_NEW", message: FAILED_MESSAGE },
];

for (const { code, message } of cases) {
  test(`${code}면 안내 토스트를 띄우고 로그인 화면으로 간다`, async ({
    page,
  }) => {
    const dialogs = await openCallback(page, `error=${code}`);

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText(message)).toHaveCount(1);
    expect(dialogs).toEqual([]);
    // 다시 로그인하면 원래 화면으로 돌아가야 하므로 복귀 경로는 남긴다
    expect(
      await page.evaluate(() => sessionStorage.getItem("loginRedirect")),
    ).toBe("/my");
  });
}

test("동의를 취소하면 알림 없이 로그인 화면으로 간다", async ({ page }) => {
  const dialogs = await openCallback(page, "error=SOCIAL_LOGIN_CANCELED");

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "카카오 로그인" }),
  ).toBeVisible();
  await expect(page.getByText(TEMPORARY_MESSAGE)).toHaveCount(0);
  await expect(page.getByText(FAILED_MESSAGE)).toHaveCount(0);
  expect(dialogs).toEqual([]);
});

test("예전 표시용 쿠키가 남아 있어도 지우고 로그인 화면에 머문다", async ({
  page,
  baseURL,
}) => {
  // 쿠키가 남으면 앱 서버(proxy.ts)가 로그인 화면 요청을 홈으로 돌려보낸다
  await page
    .context()
    .addCookies([{ name: "snsg_logged_in", value: "1", url: baseURL }]);
  await openCallback(page, "error=INVALID_OAUTH_STATE");

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "카카오 로그인" }),
  ).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.map((cookie) => cookie.name)).not.toContain("snsg_logged_in");
});

test("기존 로그인 세션이 남아 있어도 error가 있으면 성공으로 보지 않는다", async ({
  page,
}) => {
  await openCallback(page, "error=INVALID_OAUTH_STATE", { loggedIn: true });

  await expect(page.getByText(FAILED_MESSAGE)).toBeVisible();
  // 로그인 화면은 로그인한 사람을 홈으로 내보낸다. 로그인 성공 때처럼 복귀 경로(/my)로 가지 않는다
  await expect(page).toHaveURL(/\/$/);
});
