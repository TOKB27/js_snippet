import { expect, test } from "@playwright/test";

test("seed: ポータルを初期状態として表示する", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "情報一元管理プラットフォーム" }),
  ).toBeVisible();
});
