import { useMemo, useState } from "react";
import { useAuthorizedUser } from "~/common/firebase-auth-tools";
import { type TypedCollectionList } from "@m-visioning/core/util/DataStoreAgent";
import {
  calcCardTermStart,
  splitDuplicatedDetail
} from "@m-visioning/core/util/draft-reconcile";
import type SnapshotDraft from "@m-visioning/core/schema/SnapshotDraft";
import { type SnapshotDraftDetail } from "@m-visioning/core/schema/SnapshotDraft";
import type MoneyBankAccount from "@m-visioning/core/schema/MoneyBankAccount";
import type MoneyCardAccount from "@m-visioning/core/schema/MoneyCardAccount";
import { type AppErrorParameter } from "~/feature/AppErrorParameter";
import { useBankSnapshotList } from "~/feature/bank-snapshot-database";
import { useCardSnapshotList } from "~/feature/card-snapshot-database";
import BankSnapshotFormPopup from "~/components/BankSnapshotPopup";
import CardSnapshotFormPopup from "~/components/CardSnapshotPopup";
import SnapshotDraftRow from "~/components/SnapshotDraftRow";

// 重複を探す範囲。前回ログより前の明細もスクショに写り込むため、数回分を見る
const RECENT_SNAPSHOT_COUNT = 10;

type CommonProps = {
  draft: SnapshotDraft;
  onError: (e: AppErrorParameter) => void;
  /** 保存してから下書きを確定にする */
  onSave: (id: string, save: () => Promise<unknown>) => void;
  onDiscard: (id: string) => void;
};

// 保存後の確定に失敗してもう一度保存しても、ログが二重にならないようにする
const snapshotIdFromDraft = (draft: SnapshotDraft) => `draft-${draft.id}`;

const useDraftAccount = (
  draft: SnapshotDraft,
  list: TypedCollectionList<{ label: string }>
) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const matched = list.filter(({ data }) => data.label === draft.accountLabel);
  return {
    accountId: selectedId ?? (matched.length === 1 ? matched[0].id : ""),
    setAccountId: setSelectedId,
    accountOptions: list.map(({ id, data }) => ({
      value: id,
      label: data.label
    }))
  };
};

const useSplitDetail = (
  draft: SnapshotDraft,
  savedList: { data: { detail: { date: number; price: number }[] } }[]
) =>
  useMemo(
    () =>
      splitDuplicatedDetail(
        draft.detail,
        savedList.map(s => s.data.detail).flat()
      ),
    [draft.detail, savedList]
  );

export const BankSnapshotDraftItem = ({
  draft,
  bankList,
  onError,
  onSave,
  onDiscard
}: CommonProps & { bankList: TypedCollectionList<MoneyBankAccount> }) => {
  const { myId } = useAuthorizedUser();
  const [detail, setDetail] = useState<SnapshotDraftDetail[] | null>(null);
  const { accountId, setAccountId, accountOptions } = useDraftAccount(
    draft,
    bankList
  );
  const { bankSnapshotList, writeBankSnapshot } = useBankSnapshotList({
    userId: accountId ? myId : null,
    bankId: accountId,
    maxTimestamp: draft.timestamp,
    limit: RECENT_SNAPSHOT_COUNT,
    onError
  });
  const snapshotId = snapshotIdFromDraft(draft);
  const savedList = useMemo(
    () => (bankSnapshotList || []).filter(s => s.id !== snapshotId),
    [bankSnapshotList, snapshotId]
  );
  const { fresh, duplicated } = useSplitDetail(draft, savedList);

  return (
    <>
      <SnapshotDraftRow
        draft={draft}
        accountId={accountId}
        accountOptions={accountOptions}
        previous={bankSnapshotList ? savedList[0]?.data ?? null : undefined}
        fresh={fresh}
        duplicated={duplicated}
        onChangeAccount={setAccountId}
        onConfirm={setDetail}
        onDiscard={() => onDiscard(draft.id)}
      />
      {detail ? (
        <BankSnapshotFormPopup
          defaultValue={{
            bankId: accountId,
            timestamp: draft.timestamp,
            amount: draft.amount,
            detail: detail.map(({ label, price, date }) => ({
              label,
              price,
              date
            }))
          }}
          onClose={() => setDetail(null)}
          onSubmit={v => {
            setDetail(null);
            onSave(draft.id, () => writeBankSnapshot(snapshotId, v));
          }}
        />
      ) : null}
    </>
  );
};

export const CardSnapshotDraftItem = ({
  draft,
  cardList,
  onError,
  onSave,
  onDiscard
}: CommonProps & { cardList: TypedCollectionList<MoneyCardAccount> }) => {
  const { myId } = useAuthorizedUser();
  const [detail, setDetail] = useState<SnapshotDraftDetail[] | null>(null);
  const { accountId, setAccountId, accountOptions } = useDraftAccount(
    draft,
    cardList
  );
  const { cardSnapshotList, writeCardSnapshot } = useCardSnapshotList({
    userId: accountId ? myId : null,
    cardId: accountId,
    maxTimestamp: draft.timestamp,
    limit: RECENT_SNAPSHOT_COUNT,
    onError
  });
  const snapshotId = snapshotIdFromDraft(draft);
  const savedList = useMemo(
    () => (cardSnapshotList || []).filter(s => s.id !== snapshotId),
    [cardSnapshotList, snapshotId]
  );
  const { fresh, duplicated } = useSplitDetail(draft, savedList);

  // カードの金額は締め期間ごとの累計なので、同じ期間のログとだけ比べる
  const previous = useMemo(() => {
    const account = cardList.find(c => c.id === accountId);
    if (!cardSnapshotList || !account) {
      return undefined;
    }
    const termStart = calcCardTermStart(draft.timestamp, account.data.startDay);
    return savedList.find(s => s.data.timestamp >= termStart)?.data ?? null;
  }, [accountId, cardList, cardSnapshotList, draft.timestamp, savedList]);

  return (
    <>
      <SnapshotDraftRow
        draft={draft}
        accountId={accountId}
        accountOptions={accountOptions}
        previous={previous}
        fresh={fresh}
        duplicated={duplicated}
        onChangeAccount={setAccountId}
        onConfirm={setDetail}
        onDiscard={() => onDiscard(draft.id)}
      />
      {detail ? (
        <CardSnapshotFormPopup
          defaultValue={{
            cardId: accountId,
            timestamp: draft.timestamp,
            amount: draft.amount,
            detail
          }}
          onClose={() => setDetail(null)}
          onSubmit={v => {
            setDetail(null);
            onSave(draft.id, () => writeCardSnapshot(snapshotId, v));
          }}
        />
      ) : null}
    </>
  );
};
