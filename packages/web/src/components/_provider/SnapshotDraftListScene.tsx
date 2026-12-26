import { useCallback, useState } from "react";
import { type TypedCollectionList } from "@m-visioning/core/util/DataStoreAgent";
import type MoneyBankAccount from "@m-visioning/core/schema/MoneyBankAccount";
import type MoneyCardAccount from "@m-visioning/core/schema/MoneyCardAccount";
import { type AppErrorParameter } from "~/feature/AppErrorParameter";
import useAsyncHandler from "~/feature/useAsyncHandler";
import useSnapshotDraftStore from "~/feature/useSnapshotDraftStore";
import ErrorPopup from "~/components/ErrorPopup";
import MockActionButton from "~/components/MockActionButton";
import MockLoadingPopup from "~/components/MockLoadingPopup";
import {
  BankSnapshotDraftItem,
  CardSnapshotDraftItem
} from "~/components/_provider/SnapshotDraftItem";

const SnapshotDraftListScene = ({
  bankList,
  cardList
}: {
  bankList: TypedCollectionList<MoneyBankAccount>;
  cardList: TypedCollectionList<MoneyCardAccount>;
}) => {
  const {
    draftList,
    loadError,
    isLoading: isDraftLoading,
    reloadDraftList,
    resolveDraft
  } = useSnapshotDraftStore();
  const [operationError, setOperationError] =
    useState<AppErrorParameter | null>(null);
  const { isLoading, runAsyncHandler } = useAsyncHandler({
    onError: setOperationError
  });

  const handleSave = (id: string, save: () => Promise<unknown>) =>
    runAsyncHandler(async () => {
      await save();
      await resolveDraft(id, "confirmed");
    });

  const handleDiscard = (id: string) => {
    // eslint-disable-next-line no-alert
    if (window.confirm("この下書きを破棄しますか？")) {
      runAsyncHandler(() => resolveDraft(id, "discarded"));
    }
  };

  const handleSnapshotError = useCallback(
    (e: AppErrorParameter) => setOperationError(e),
    []
  );

  const isEmpty =
    draftList && !draftList.drafts.length && !draftList.invalidDrafts.length;

  return (
    <>
      <p>
        <MockActionButton
          action={
            isDraftLoading ? null : { type: "button", onClick: reloadDraftList }
          }
        >
          {isDraftLoading ? "読み込み中..." : "シートから読み直す"}
        </MockActionButton>
      </p>
      {loadError ? (
        <p>下書きを読み込めませんでした（{JSON.stringify(loadError)}）</p>
      ) : null}
      {isEmpty ? <p>下書きはありません</p> : null}
      {draftList?.invalidDrafts.length ? (
        <ul>
          {draftList.invalidDrafts.map(({ id, rowNumber, messages }) => (
            <li key={rowNumber}>
              シート{rowNumber}行目 {id || "（IDなし）"}: {messages.join("、")}
            </li>
          ))}
        </ul>
      ) : null}
      <ul>
        {(draftList?.drafts || []).map(draft =>
          draft.target === "card" ? (
            <CardSnapshotDraftItem
              key={draft.id}
              draft={draft}
              cardList={cardList}
              onError={handleSnapshotError}
              onSave={handleSave}
              onDiscard={handleDiscard}
            />
          ) : (
            <BankSnapshotDraftItem
              key={draft.id}
              draft={draft}
              bankList={bankList}
              onError={handleSnapshotError}
              onSave={handleSave}
              onDiscard={handleDiscard}
            />
          )
        )}
      </ul>
      {isLoading ? <MockLoadingPopup /> : null}
      {operationError ? (
        <ErrorPopup
          error={operationError}
          onClose={() => setOperationError(null)}
        />
      ) : null}
    </>
  );
};

export default SnapshotDraftListScene;
