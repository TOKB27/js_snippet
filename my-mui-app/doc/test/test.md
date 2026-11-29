# UIリファクタリング（jQuery → React/MUI）テスト計画・自動化概要仕様書

---

## 1. はじめに・テストの目的

本ドキュメントは、フロントエンドのレガシー資産（jQuery）からモダンスタック（React + TypeScript + Material UI + Biome）へのリファクタリングに伴い、**「リファクタリング前後で既存機能・挙動に一切のデグレーション（機能破壊・先祖返り）がないこと」**を機械的かつ高速に保証するためのテスト方針・自動化アーキテクチャを定義するものです。

### 達成目標
1. **振る舞いの等価性保証**: jQuery実装とReact実装に対し、同一のユーザー操作シナリオ・アサーションを適用して同一結果を得ること。
2. **高速フィードバックループの確立**: Biome + Vitest + MSW による高速な実行基盤により、ミリ秒〜数秒でテストを完了させ、開発速度を最大化する。
3. **AWSインフラ非依存の隔離テスト**: API Gateway / Python Lambda / RDS PostgreSQL をモック（MSW）化し、認証（Cognito / Lambda@Edge）やDBに依存せずローカルおよびCI環境で安定動作させる。

---

## 2. システム前提アーキテクチャとテスト境界

本システム全体のアーキテクチャと、今回のUIテスト自動化がカバーする境界を以下に示します。

```
【本番システム全体像】
[ユーザー / ブラウザ]
       │
       ▼ (CloudFront + Lambda@Edge: Cognito Token検証)
[S3: Static Hosting (React / MUI App)]
       │
       ▼ (HTTPS / Cognito Bearer Auth)
[Amazon API Gateway]
       │
       ▼
[AWS Lambda (Python 3.12)] ── (Secrets Managerで認証情報取得)
       │
       ▼ (VPC / EC2 Bastion経由運用)
[Amazon RDS for PostgreSQL]

──────────────────────────────────────────────────────────────────

【UI結合テスト実行時（Vitest + RTL + MSW）のテスト境界】
┌──────────────────────────────────────────────────────────────┐
│ JSDOM 実行環境 (Vitest)                                      │
│                                                              │
│  [テストシナリオ (User Scenarios)]                           │
│     │ (クリック・入力・表示確認)                             │
│     ▼                                                        │
│  [対象UI (jQuery HTML or React/MUI Component)]               │
│     │ (HTTP Request: /api/v1/...)                            │
│     ▼                                                        │
│  [MSW (Mock Service Worker)] <─── API Gateway/Lambdaの身代わり │
│     │ (モックJSONレスポンス返却)                             │
│     ▼                                                        │
│  [画面へのデータ反映・トースト表示の自動検証]                │
└──────────────────────────────────────────────────────────────┘
```

---

## 3. テスト技術スタック選定理由

| ツール / ライブラリ | 役割 | 選定理由・技術的メリット |
| :--- | :--- | :--- |
| **Vitest** | テストランナー / アサーション | Vite / Biome との親和性が極めて高く、Jestと比べて起動・実行速度が圧倒的に高速。ESMネイティブ対応。 |
| **@testing-library/dom<br>& @testing-library/react** | ユーザー操作シミュレーション / DOM検証 | 実装詳細（内部Stateやプライベート変数）ではなく、アクセシビリティ（Role, Label, Text）を基準としたテストが可能。 |
| **MSW (Mock Service Worker)** | ネットワーク層モック (API Gateway代行) | Service Worker / Node.js通信層でリクエストを横取り。jQuery (`$.ajax`) でも React (`fetch` / `axios`) でも同一のモックハンドラーを共用可能。 |
| **Biome** | 静的解析 (Lint / Format) | テストコード自体の品質保持・型チェックと連携した高速な静的検証の実行。 |

---

## 4. テスト共通化アーキテクチャ（jQuery ⇄ React）

リファクタリング前後の安全性を証明するため、テスト資産を以下の3層構造に分離・共通化します。

```
                    ┌───────────────────────────────┐
                    │ 1. API Mock層 (MSW Handlers) │
                    │    /api/v1/items などの定義    │
                    └───────────────┬───────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    │ 2. 共通ユーザーシナリオ層     │
                    │    runItemManagerScenario()   │
                    │    (アクセシビリティ操作・検証) │
                    └───────┬───────────────┬───────┘
                            │               │
            ┌───────────────┴───┐       ┌───┴───────────────┐
            ▼                   │       │                   ▼
  【jQuery検証テスト】          │       │         【React/MUI検証テスト】
  ・DOM生成 & $.ajax 実行       │       │         ・RTL render(<ItemManager/>)
  ・共通シナリオの呼び出し      │       │         ・共通シナリオの呼び出し
            │                   │       │                   │
            └───────────────┬───┘       └───┬───────────────┘
                            ▼               ▼
                 [ Vitest による並列高速自動判定 (All Pass) ]
```

### ① 共通シナリオの検証観点
* **初期ロード**: APIからのデータフェッチおよびローディング終了後のデータ一覧表示
* **ユーザー入力**: テキストフィールドへの入力、セレクトボックスの選択
* **アクション実行**: 送信ボタン押下によるPOSTリクエスト送信
* **楽観的/応答的UI更新**: リストへの新規要素追加、入力フォームの初期化
* **通知・フィードバック**: MUI Snackbar / Alert または同等の完了通知の表示
* **バリデーション**: 必須項目未入力時のボタン非活性（disabled）制御

---

## 5. ディレクトリ構成案

```
src/
├── features/
│   └── items/
│       ├── ItemManager.tsx         # [リファクタ後] React + MUI コンポーネント
│       └── ItemManager.test.tsx    # React版の自動テスト実行ファイル
├── legacy/
│   ├── jqueryApp.ts                # [リファクタ前] 既存のjQueryコード
│   └── jqueryApp.test.ts           # jQuery版の自動テスト実行ファイル
└── test/
    ├── setup.ts                    # Vitest 初期セットアップ・MSWライフサイクル設定
    ├── mocks/
    │   ├── handlers.ts             # API Gateway / Lambda 共通モック定義
    │   └── server.ts               # MSW nodeサーバーインスタンス
    └── scenarios/
        └── itemScenario.ts         # ★ jQuery / React 共用の操作・検証シナリオ関数
```

---

## 6. テスト実行 & CI/CD 自動化フロー

プルリクエスト（PR）作成時およびリファクタリング作業中のローカル環境において、以下のパイプラインを自動実行します。

1. **静的解析フェーズ (Biome / TypeScript)**
   - `npx @biomejs/biome check --apply .` (Lint & Format)
   - `npx tsc --noEmit` (型整合性チェック)
2. **UI結合テストフェーズ (Vitest + MSW)**
   - `npx vitest run`
   - jQueryレガシーテスト ＆ React新実装テストの双方が実行され、100% Pass することを確認。
3. **カバレッジ・デグレーション検証**
   - 既存仕様との差分（不一致）が発生した場合は即座にCIを落とし、デグレーションを防止。

---

## 7. 今後の拡張計画（バックエンド結合 & E2E）

フロントエンドUIの等価性検証完了後、以下のフェーズへ拡張します。

* **Phase 2 (バックエンド単体/統合テスト)**:
  - Python Lambda に対する `pytest` + `moto`（AWSリソースモック）
  - Amazon RDS PostgreSQL に対するトランザクションロールバック型統合テスト
* **Phase 3 (E2Eテスト)**:
  - Playwright による Amazon CloudFront + Cognito 認証ログインを通した本番同等ブラウザ結合テスト

---

## 8. ローカルE2Eテストの作業手順

まずは AWS やバックエンドに接続しないローカル画面の正常系を対象にします。既存のテストと同様に、利用者から見える操作・結果を検証し、固定時間の待機や実装詳細への依存を避けます。

### 8.1 作業の進め方

1. **対象フローと完了条件を確認する**
   - 対象画面、操作手順、正常終了時に利用者が確認できる結果を画面実装から確認します。
   - バックエンド未接続の機能は、永続化されたと誤認させるアサーションを置かず、現在の UI で保証できる範囲を明記します。
2. **既存テストを基準にする**
   - `e2e/system-flow.spec.ts` と `playwright.config.ts` を確認し、既存のロケーター、起動方法、タイムアウト設定に合わせます。
   - 新規作業の前に `npm run test:e2e` を実行して、既存テストの状態を記録します。
3. **正常系テストを追加する**
   - `getByRole`、`getByLabel` など利用者視点のロケーターを優先します。
   - 操作の完了だけでなく、結果画面・更新後の値・ダウンロードなど、フローごとの完了条件を検証します。
4. **対象テストと全体を実行する**
   - 個別確認: `npx playwright test e2e/system-flow.spec.ts --project=chromium`
   - 全体確認: `npm run test:e2e`
5. **差分と失敗原因を確認する**
   - 生成・修正されたコードとレポートを確認し、テストが本来の期待結果を弱めていないことを確認します。
   - 失敗時はアプリの不具合、ロケーターの不備、実行環境の問題を切り分け、根拠なく待機時間を増やす対応はしません。

### 8.2 Playwright Test Agents の利用
Playwright Test Agents は、画面を探索してテスト計画を作る Planner、計画を Playwright コードにする Generator、失敗原因を調査する Healer の3つのエージェントです。複数画面・複数シナリオをまとめて追加するときに有効です。小規模な変更では既存テストを直接拡張する方が速い場合があります。

**利用前提:** `--loop=vscode` で作成した Agent 定義を実行するには、VS Code 上で GitHub Copilot Chat の Agent 機能を利用でき、ワークスペースの `.github/agents/` が読み込まれている必要があります。Agent 定義は Copilot に Planner / Generator / Healer の手順と Playwright MCP ツールを与えるもので、初期化コマンドだけで Agent が実行されるわけではありません。Playwright MCP サーバーの起動と `npx` の実行も必要です。

Copilot が利用できない場合でも、Playwright テスト自体は実行できます。`npm run test:e2e` は Copilot に依存せず、テストコードを直接作成・実行できます。別の AI クライアントで Agent を使う場合は、そのクライアント向けの loop を指定して Agent 定義を生成します。

VS Code で Agent 定義を初期化する場合は、`my-mui-app` ディレクトリで次を実行します（Playwright の案内では VS Code 1.105 以降が必要です）。

```bash
npx playwright init-agents --loop=vscode
```

#### 生成されたファイルの役割

| ファイル | 役割 | 次にすること |
| :--- | :--- | :--- |
| `.github/agents/playwright-test-planner.agent.md` | ブラウザーで画面を調査し、シナリオと期待結果を `specs/` にまとめる Agent 定義 | Copilot Chat で Planner を選び、対象フローを指定する |
| `.github/agents/playwright-test-generator.agent.md` | 承認した計画に沿って画面を操作し、Playwright テストを生成する Agent 定義 | Generator に計画ファイル、テスト名、出力先を指定する |
| `.github/agents/playwright-test-healer.agent.md` | 失敗テストの実行・調査・修正を支援する Agent 定義 | 失敗時だけ使い、原因と修正差分を確認する。テストを `fixme` にして隠さない |
| `e2e/seed.spec.ts` | Agent が操作を始める前に実行する初期状態のテスト。現状はポータルを開いて見出しを確認する | ログイン、データ準備などの前提が増えた場合にここへ追加する |
| `specs/README.md` | Planner が作成するテスト計画を置くディレクトリの説明 | Planner の出力計画をレビューして保存する |
| `.github/workflows/copilot-setup-steps.yml` | GitHub Copilot coding agent 用の環境セットアップ例。通常のローカル E2E 実行には不要 | 現在は `my-mui-app/.github/workflows/` 配下なので、リポジトリルートの GitHub Actions としては自動実行されない。使う場合はルートの `.github/workflows/` に配置し、`my-mui-app` を作業ディレクトリに設定して `npm run build` などを確認する |

#### Agent を使った作業手順

1. VS Code の Copilot Chat で **Playwright Test Planner** を選びます。例: 「`e2e/seed.spec.ts` を初期状態として使い、ローカルアプリの正常系フローを調査して `specs/system-happy-paths.md` に計画を作成してください。バックエンド未接続の機能は永続化を期待結果に含めないでください。」
2. 生成された `specs/system-happy-paths.md` を読み、手順・期待結果が実際の画面動作と合っていることを確認します。誤った前提があれば、Generator に渡す前に計画を直します。
3. **Playwright Test Generator** を選び、計画ファイル、対象シナリオ、出力先（例: `e2e/<scenario>.spec.ts`）を指定します。生成コードは追加前後に読み、既存テストと同じくユーザー視点のロケーターと結果アサーションを使っているか確認します。
4. `npm run test:e2e` を実行します。失敗した場合だけ **Playwright Test Healer** に失敗ログと対象ファイルを渡し、原因調査を依頼します。テストを通すためだけの `test.fixme()`、待機時間の追加、期待結果の弱体化は受け入れません。
5. 最後に差分をレビューし、テストが画面の正常な完了を検証していること、計画や生成ファイルに不要な変更がないことを確認します。

エージェントが Copilot Chat の選択肢に表示されない場合は、`my-mui-app` を VS Code のワークスペースとして開いて Agent 定義を認識させます。

### 8.3 完了条件

- 正常系シナリオの操作が最後まで完了し、利用者にとって意味のある結果を検証している。
- 既存テストを含め `npm run test:e2e` が成功する。
- 認証・API・DB など未接続の機能を、テストが実際に保証しているかのように記述しない。

## 9. ローカル正常系シナリオと現在のカバレッジ

| シナリオ | 完了条件 | テスト |
| :--- | :--- | :--- |
| ポータルからシステムAを開く | システムAの見出しが表示される | `e2e/system-flow.spec.ts` |
| システムAの申請フォームを送信する | 必須項目入力後に送信でき、フォーム項目がリセットされる | `e2e/system-flow.spec.ts` |
| システムBの一覧・フィルターを操作する | 一覧の初期データとフィルターメニューが表示される | `e2e/system-flow.spec.ts` |
| システムBのCSVをダウンロードする | ダウンロードイベントが発生し、CSVファイル名が返る | `e2e/system-flow.spec.ts` |

必須項目不足時に送信できないテストも同ファイルにあり、これは正常系ではなく入力制御の確認です。
