import styled from "@emotion/styled";
import { em, px } from "~/common/css-util";
import { formatDateLabel, formatDateTimeLabel } from "~/common/date-util";
import { sumBy } from "@m-visioning/core/util/array-util";
import { calcUnknownAmount } from "@m-visioning/core/util/draft-reconcile";
import type SnapshotDraft from "@m-visioning/core/schema/SnapshotDraft";
import { type SnapshotDraftDetail } from "@m-visioning/core/schema/SnapshotDraft";
import { getCategoryLabel } from "@m-visioning/core/schema/SpendingCategory";
import { THEME_COLOR } from "~/feature/emotion-mixin";
import CommonIconSvg from "~/components/CommonIconSvg";
import MockActionButton from "~/components/MockActionButton";

const Wrapper = styled.li({
  display: "flex",
  flexDirection: "column",
  gap: em(0.5),
  padding: em(1, 0),
  borderBottom: `solid ${px(1)} ${THEME_COLOR.DARK}`
});

const TitleLine = styled.p({
  display: "flex",
  alignItems: "center",
  gap: em(0.5),
  fontWeight: "bold"
});

const DetailRow = styled.li<{ dim: boolean }>(({ dim }) => ({
  display: "flex",
  gap: em(0.5),
  opacity: dim ? 0.5 : 1
}));

const ActionLine = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: em(1)
});

const AlertLine = styled.p({ color: THEME_COLOR.MINUS });

const priceLabel = (n: number) => `${n.toLocaleString("ja-JP")}円`;

const SnapshotDraftRow = ({
  draft,
  accountId,
  accountOptions,
  previous,
  duplicated,
  fresh,
  onChangeAccount,
  onConfirm,
  onDiscard
}: {
  draft: SnapshotDraft;
  accountId: string;
  accountOptions: { value: string; label: string }[];
  /** undefinedは読み込み中・口座未選択、nullは前回ログなし */
  previous: { timestamp: number; amount: number } | null | undefined;
  duplicated: SnapshotDraftDetail[];
  fresh: SnapshotDraftDetail[];
  onChangeAccount: (id: string) => void;
  onConfirm: (detail: SnapshotDraftDetail[]) => void;
  onDiscard: () => void;
}) => {
  const unknownAmount =
    previous === undefined
      ? 0
      : calcUnknownAmount({
          previousAmount: previous ? previous.amount : 0,
          amount: draft.amount,
          detail: fresh
        });
  const canConfirm = previous !== undefined;
  return (
    <Wrapper>
      <TitleLine>
        <CommonIconSvg icon={draft.target} />
        <select
          aria-label={draft.target === "card" ? "カード" : "口座"}
          value={accountId}
          onChange={e => onChangeAccount(e.target.value)}
        >
          <option value="">選択してください</option>
          {accountOptions.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span>{formatDateTimeLabel(draft.timestamp)}</span>
        <span>{priceLabel(draft.amount)}</span>
      </TitleLine>
      {accountId ? null : (
        <AlertLine>
          「{draft.accountLabel}」に一致する登録がないので、選んでください
        </AlertLine>
      )}
      {draft.note ? (
        <p style={{ whiteSpace: "pre-wrap" }}>{draft.note}</p>
      ) : null}
      <ul>
        {draft.detail.map((d, i) => (
          <DetailRow key={i} dim={duplicated.includes(d)}>
            <span>{formatDateLabel(d.date)}</span>
            <span style={{ flexGrow: 1 }}>
              {d.label}
              {draft.target === "card"
                ? `（${getCategoryLabel(d.category)}）`
                : ""}
              {duplicated.includes(d) ? " ※登録済みかも" : ""}
            </span>
            <span style={{ whiteSpace: "nowrap" }}>{priceLabel(d.price)}</span>
          </DetailRow>
        ))}
      </ul>
      {previous === undefined ? null : (
        <p>
          {previous
            ? `前回 ${formatDateLabel(previous.timestamp)} ${priceLabel(
                previous.amount
              )}`
            : "前回ログなし"}
          {` / 新しい内訳 ${priceLabel(sumBy(fresh, d => d.price))}`}
        </p>
      )}
      {unknownAmount ? (
        <AlertLine>
          内訳と金額が {priceLabel(unknownAmount)} 合いません
        </AlertLine>
      ) : null}
      <ActionLine>
        <MockActionButton
          action={
            canConfirm
              ? { type: "button", onClick: () => onConfirm(fresh) }
              : null
          }
        >
          {duplicated.length
            ? `登録済みかもしれない${duplicated.length}件を除いて確認`
            : "確認して保存"}
        </MockActionButton>
        {duplicated.length ? (
          <MockActionButton
            action={
              canConfirm
                ? { type: "button", onClick: () => onConfirm(draft.detail) }
                : null
            }
          >
            全件で確認
          </MockActionButton>
        ) : null}
        <MockActionButton action={{ type: "button", onClick: onDiscard }}>
          破棄
        </MockActionButton>
      </ActionLine>
    </Wrapper>
  );
};

export default SnapshotDraftRow;
