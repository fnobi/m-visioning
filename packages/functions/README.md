# 下書きの受け渡し

スクショなどからClaudeがスプレッドシートに積んだ下書きを、Webの「下書き」画面に出すためのFunctionsです。
ClaudeはFirestoreに触れません。Firestoreに書くのは、Webで内容を確認して保存したときだけです。

- `listSnapshotDrafts`: シートの未確定の下書きを返す
- `resolveSnapshotDraft`: 保存・破棄した下書きの「状態」をシートに書き戻す

シートの列と検証は `packages/core/src/util/draft-sheet.ts` にあります。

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
