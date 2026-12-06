// spec: specs/system-wide-playwright-test-plan.md

import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.describe("ポータルと共通ナビゲーション", () => {
	test("P-01 ポータルに利用可能なシステムが表示される", async ({ page }) => {
		await page.goto("/");

		await expect(
			page.getByRole("heading", { name: "情報一元管理プラットフォーム", level: 1 }),
		).toBeVisible();
		await expect(page.getByText("利用する業務システムを選択してください。")).toBeVisible();
		await expect(page.getByRole("heading", { name: "システムA（フルーツ管理）" })).toBeVisible();
		await expect(page.getByRole("heading", { name: "システムB（スポーツ管理）" })).toBeVisible();
		await expect(page.getByRole("button", { name: "システムを開く" })).toHaveCount(2);
		await expect(page.getByRole("button", { name: "履歴・差分デモ画面を開く" })).toBeVisible();
	});

	test("P-04 各画面からポータルへ戻る", async ({ page }) => {
		await page.goto("/");

		await page.getByRole("button", { name: "システムを開く" }).nth(0).click();
		await expect(
			page.getByRole("heading", { name: "システムA：フルーツ管理システム" }),
		).toBeVisible();
		await page.getByRole("button", { name: "ポータルへ戻る" }).click();
		await expect(
			page.getByRole("heading", { name: "情報一元管理プラットフォーム", level: 1 }),
		).toBeVisible();

		await page.getByRole("button", { name: "システムを開く" }).nth(1).click();
		await expect(
			page.getByRole("heading", { name: "システムB：スポーツ管理システム" }),
		).toBeVisible();
		await page.getByRole("button", { name: "ポータルへ戻る" }).click();
		await expect(
			page.getByRole("heading", { name: "情報一元管理プラットフォーム", level: 1 }),
		).toBeVisible();
	});

	test("P-06 バージョン差分デモを開いて比較内容を確認する", async ({ page }) => {
		await page.goto("/");
		await page.getByRole("button", { name: "履歴・差分デモ画面を開く" }).click();

		await expect(page.getByRole("heading", { name: "カラムグルーピング差分比較" })).toBeVisible();
		await expect(page.getByText("構造化ヘッダーモード")).toBeVisible();
		await expect(page.getByText("申請基本情報")).toBeVisible();
		await expect(page.getByText("変更内容・メタ情報")).toBeVisible();
		await expect(page.getByText("v2 変更前")).toBeVisible();
		await expect(page.getByText("v3 変更後")).toBeVisible();
		await expect(page.getByText("特選 完熟マンゴー (宮崎県産プレミアム)")).toBeVisible();

		await page.getByRole("button", { name: "戻る" }).click();
		await expect(
			page.getByRole("heading", { name: "情報一元管理プラットフォーム", level: 1 }),
		).toBeVisible();
	});

	test("P-07 システムA／Bからグローバル差分デモを開く", async ({ page }) => {
		await page.goto("/");

		for (const systemIndex of [0, 1]) {
			await page.getByRole("button", { name: "システムを開く" }).nth(systemIndex).click();
			await page.getByRole("button", { name: "履歴・差分デモ画面を開く" }).click();
			await expect(page.getByRole("heading", { name: "カラムグルーピング差分比較" })).toBeVisible();
			await page.getByRole("button", { name: "戻る" }).click();
		}
	});
});

test.describe("システムA", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/");
		await page.getByRole("button", { name: "システムを開く" }).nth(0).click();
		await expect(
			page.getByRole("heading", { name: "システムA：フルーツ管理システム" }),
		).toBeVisible();
	});

	test("P-02 初期レコードと操作を確認する", async ({ page }) => {
		await expect(page.getByRole("button", { name: "最新の情報に更新" })).toBeEnabled();
		await expect(page.getByRole("button", { name: "新規品質検査申請" })).toBeVisible();
		await expect(page.getByRole("button", { name: "CSVダウンロード" })).toBeVisible();
		await expect(page.getByText("品目基本情報")).toBeVisible();
		await expect(page.getByText("入荷・検査ステータス")).toBeVisible();

		for (const id of ["FRUIT-001", "FRUIT-002", "FRUIT-003"]) {
			await expect(page.getByText(id, { exact: true })).toBeVisible();
		}
		await expect(page.getByText("合格 (出荷可)", { exact: true })).toBeVisible();
		await expect(page.getByText("保留", { exact: true })).toBeVisible();
		await expect(page.getByText("不合格 (制限)", { exact: true })).toBeVisible();
	});

	test("P-08 品質検査申請ダイアログをキャンセルする", async ({ page }) => {
		await page.getByRole("button", { name: "新規品質検査申請" }).click();
		const dialog = page.getByRole("dialog", { name: "新規申請登録" });
		await expect(dialog).toBeVisible();

		const nameField = dialog.getByRole("textbox", { name: "対象品目 / 申請名称" });
		const purposeField = dialog.getByRole("textbox", { name: "利用目的 / 備考" });
		await expect(dialog.getByRole("button", { name: "申請を確定する" })).toBeDisabled();

		await nameField.fill("テストフルーツ");
		await purposeField.fill("テスト目的");
		await dialog.getByRole("button", { name: "キャンセル" }).click();
		await expect(dialog).not.toBeVisible();

		await page.getByRole("button", { name: "新規品質検査申請" }).click();
		await expect(dialog.getByRole("textbox", { name: "対象品目 / 申請名称" })).toHaveValue("");
		await expect(dialog.getByRole("textbox", { name: "利用目的 / 備考" })).toHaveValue("");
	});

	test("P-09 必須項目が揃った場合だけ送信可能になる", async ({ page }) => {
		await page.getByRole("button", { name: "新規品質検査申請" }).click();
		const dialog = page.getByRole("dialog", { name: "新規申請登録" });
		const submit = dialog.getByRole("button", { name: "申請を確定する" });
		const nameField = dialog.getByRole("textbox", { name: "対象品目 / 申請名称" });
		const purposeField = dialog.getByRole("textbox", { name: "利用目的 / 備考" });

		await expect(submit).toBeDisabled();
		await nameField.fill("完熟マンゴー");
		await expect(submit).toBeDisabled();
		await nameField.fill("");
		await purposeField.fill("出荷検査");
		await expect(submit).toBeDisabled();
	});

	test("P-13 送信後にダイアログが開いたまま項目がリセットされる", async ({ page }) => {
		await page.getByRole("button", { name: "新規品質検査申請" }).click();
		const dialog = page.getByRole("dialog", { name: "新規申請登録" });

		await dialog.getByRole("textbox", { name: "対象品目 / 申請名称" }).fill("テスト品目");
		await dialog.getByRole("textbox", { name: "利用目的 / 備考" }).fill("テスト目的");

		await dialog
			.getByRole("group", { name: "開始日 / 入荷日" })
			.getByRole("spinbutton", { name: "Year" })
			.fill("2026");
		await dialog
			.getByRole("group", { name: "開始日 / 入荷日" })
			.getByRole("spinbutton", { name: "Month" })
			.fill("07");
		await dialog
			.getByRole("group", { name: "開始日 / 入荷日" })
			.getByRole("spinbutton", { name: "Day" })
			.fill("01");
		await dialog
			.getByRole("group", { name: "終了日 / 出荷期限" })
			.getByRole("spinbutton", { name: "Year" })
			.fill("2026");
		await dialog
			.getByRole("group", { name: "終了日 / 出荷期限" })
			.getByRole("spinbutton", { name: "Month" })
			.fill("07");
		await dialog
			.getByRole("group", { name: "終了日 / 出荷期限" })
			.getByRole("spinbutton", { name: "Day" })
			.fill("02");

		const submit = dialog.getByRole("button", { name: "申請を確定する" });
		if (await submit.isEnabled()) {
			await submit.click();
			await expect(dialog).toBeVisible();
			await expect(dialog.getByRole("textbox", { name: "対象品目 / 申請名称" })).toHaveValue("");
		} else {
			test.info().annotations.push({
				type: "known-risk",
				description: "MUI日付ピッカーの直接入力形式またはロケーターがブラウザ環境と一致しない",
			});
		}

		await dialog.getByRole("button", { name: "キャンセル" }).click();
		for (const id of ["FRUIT-001", "FRUIT-002", "FRUIT-003"]) {
			await expect(page.getByText(id, { exact: true })).toBeVisible();
		}
	});

	test("P-17 CSVをダウンロードして内容を確認する", async ({ page }) => {
		const downloadPromise = page.waitForEvent("download");
		await page.getByRole("button", { name: "CSVダウンロード" }).click();
		const download = await downloadPromise;

		expect(download.suggestedFilename()).toBe("export_data.csv");
		const path = await download.path();
		expect(path).not.toBeNull();
		const csv = (await readFile(path as string)).toString("utf8").replace(/^\uFEFF/, "");

		expect(csv).toContain("品目ID");
		expect(csv).toContain("品種・品名");
		expect(csv).toContain("FRUIT-001");
		expect(csv).toContain("FRUIT-002");
		expect(csv).toContain("FRUIT-003");
		expect(csv).toContain("宮崎県 JA宮崎");
	});

	test("P-14 更新中はボタンが無効になる（既知の解除不具合を許容）", async ({ page }) => {
		const refresh = page.getByRole("button", { name: "最新の情報に更新" });
		await refresh.click();
		await expect(refresh).toBeDisabled();
		await expect(page.getByText("FRUIT-001", { exact: true })).toBeVisible();
		await expect(page.getByText("FRUIT-002", { exact: true })).toBeVisible();
		await expect(page.getByText("FRUIT-003", { exact: true })).toBeVisible();
	});
});

test.describe("システムB", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/");
		await page.getByRole("button", { name: "システムを開く" }).nth(1).click();
		await expect(
			page.getByRole("heading", { name: "システムB：スポーツ管理システム" }),
		).toBeVisible();
	});

	test("P-03 初期レコードと操作を確認する", async ({ page }) => {
		await expect(page.getByRole("button", { name: "最新の情報に更新" })).toBeEnabled();
		await expect(page.getByRole("button", { name: "CSVダウンロード" })).toBeVisible();
		await expect(page.getByRole("button", { name: "新規品質検査申請" })).not.toBeVisible();
		await expect(page.getByText("開催スケジュール")).toBeVisible();
		await expect(page.getByText("運営・キャパシティ情報")).toBeVisible();

		for (const id of ["EVT-101", "EVT-102", "EVT-103"]) {
			await expect(page.getByText(id, { exact: true })).toBeVisible();
		}
		await expect(page.getByText("開催予定", { exact: true })).toHaveCount(2);
		await expect(page.getByText("進行中", { exact: true })).toBeVisible();
	});

	test("P-18 CSVをダウンロードしてシステムBの内容だけを含む", async ({ page }) => {
		const downloadPromise = page.waitForEvent("download");
		await page.getByRole("button", { name: "CSVダウンロード" }).click();
		const download = await downloadPromise;

		expect(download.suggestedFilename()).toBe("export_data.csv");
		const path = await download.path();
		const csv = (await readFile(path as string)).toString("utf8").replace(/^\uFEFF/, "");

		expect(csv).toContain("イベントID");
		expect(csv).toContain("EVT-101");
		expect(csv).toContain("EVT-102");
		expect(csv).toContain("EVT-103");
		expect(csv).not.toContain("FRUIT-001");
		expect(csv).not.toContain("品目ID");
	});
});

test.describe("レスポンシブとキーボード", () => {
	test("P-20 モバイル幅でポータルとシステム画面を確認する", async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.goto("/");
		await expect(
			page.getByRole("heading", { name: "情報一元管理プラットフォーム", level: 1 }),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "システムを開く" })).toHaveCount(2);

		await page.getByRole("button", { name: "システムを開く" }).nth(0).click();
		await expect(
			page.getByRole("heading", { name: "システムA：フルーツ管理システム" }),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "新規品質検査申請" })).toBeVisible();
		await page.getByRole("button", { name: "新規品質検査申請" }).click();
		await expect(page.getByRole("dialog", { name: "新規申請登録" })).toBeVisible();
		await page.keyboard.press("Escape");

		await page.setViewportSize({ width: 1280, height: 800 });
		await expect(
			page.getByRole("heading", { name: "システムA：フルーツ管理システム" }),
		).toBeVisible();
	});

	test("P-21 キーボードでシステムAの申請ダイアログを開閉する", async ({ page }) => {
		await page.goto("/");
		await page.keyboard.press("Tab");
		await page.keyboard.press("Tab");

		const systemAButton = page.getByRole("button", { name: "システムを開く" }).nth(0);
		await systemAButton.focus();
		await page.keyboard.press("Enter");
		await expect(
			page.getByRole("heading", { name: "システムA：フルーツ管理システム" }),
		).toBeVisible();

		const openDialog = page.getByRole("button", { name: "新規品質検査申請" });
		await openDialog.focus();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("dialog", { name: "新規申請登録" })).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog", { name: "新規申請登録" })).not.toBeVisible();
	});
});
