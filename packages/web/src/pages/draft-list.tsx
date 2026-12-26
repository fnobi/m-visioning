import useMyMoneyStore from "~/feature/useMyMoneyStore";
import MockLoadingScene from "~/components/MockLoadingScene";
import MVisionFrame from "~/components/MVisionFrame";
import SnapshotDraftListScene from "~/components/_provider/SnapshotDraftListScene";

const DraftListSceneContainer = () => {
  const { bankAccountList, cardAccountList } = useMyMoneyStore();

  if (!bankAccountList || !cardAccountList) {
    return <MockLoadingScene />;
  }

  return (
    <SnapshotDraftListScene
      bankList={bankAccountList}
      cardList={cardAccountList}
    />
  );
};

const PageDraftList = () => (
  <MVisionFrame>
    <DraftListSceneContainer />
  </MVisionFrame>
);

export default PageDraftList;
