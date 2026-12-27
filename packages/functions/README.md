# スプレッドシートとの受け渡し

Claudeはスプレッドシートだけを読み書きし、Firestoreには触れません。

## 下書き（シート → Web）

スクショなどからClaudeがシートに積んだ下書きを、Webの「下書き」画面に出します。
Firestoreに書くのは、Webで内容を確認して保存したときだけです。

- `listSnapshotDrafts`: シートの未確定の下書きを返す
- `resolveSnapshotDraft`: 保存・破棄した下書きの「状態」をシートに書き戻す

シートの列と検証は `packages/core/src/util/draft-sheet.ts` にあります。

## 書き出し（Firestore → シート）

下書きと同じスプレッドシートに、口座一覧・カード一覧・カード引き落とし・残高予測・予定・ログ・明細・更新情報のタブを書き出します。
タブはなければ作られ、毎回丸ごと置き換わります。手で書き足した内容は消えます。

- `exportOnWrite`: 自分のデータが更新されるたびに書き出す
- `exportDaily`: 毎日0:07に書き出す（予測の起点になる日付を進めるため）

タブの中身は `packages/core/src/util/export-sheet.ts`、予測の計算はWebと共通の `packages/core/src/util/simulator.ts` にあります。

デプロイ直後にすぐ書き出すには、次を実行します。

```bash
gcloud scheduler jobs run firebase-schedule-exportDaily-asia-northeast1 \
  --location asia-northeast1 --project m-visioning
```

ログに `PERMISSION_DENIED` が出てFirestoreを読めないときは、Functionsの実行サービスアカウントに `roles/datastore.viewer` を付けてください。

## 初回セットアップ

Blazeプランが必要です。

1. Google Sheets APIを有効にする

   ```bash
   gcloud services enable sheets.googleapis.com --project m-visioning
   ```

2. `.env.example` を `.env.m-visioning` にコピーして値を入れる（コミットしない）
   - `OWNER_UID`: Firebase ConsoleのAuthenticationにある自分のUID
   - `DRAFT_SPREADSHEET_ID`: シートのURLの `/d/` と `/edit` の間
3. リポジトリのルートからデプロイする

   ```bash
   pnpm install
   node packages/functions/scripts/build.mjs
   ./node_modules/.bin/firebase deploy --project m-visioning --only functions
   ```

   predeployではpnpmを使わない。Node同梱の古いCorepackがpnpm 12を起動できず、
   `Cannot find module .../bin/pnpm.cjs` で止まることがあるため。

4. Functionsの実行サービスアカウントに、シートの編集権限を付ける（シートの共有画面にメールアドレスを入れる）

   ```bash
   gcloud functions describe listSnapshotDrafts --gen2 --region asia-northeast1 \
     --project m-visioning --format='value(serviceConfig.serviceAccountEmail)'
   ```

GitHub Actionsの `prod-build` はhostingとfirestoreだけをデプロイします。Functionsは含まれません。
