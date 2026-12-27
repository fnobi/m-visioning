import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { parseBankSnapshot } from "@m-visioning/core/schema/BankSnapshot";
import { parseCardSnapshot } from "@m-visioning/core/schema/CardSnapshot";
import { parseMoneyBankAccount } from "@m-visioning/core/schema/MoneyBankAccount";
import { parseMoneyCardAccount } from "@m-visioning/core/schema/MoneyCardAccount";
import { parseMoneyPlan } from "@m-visioning/core/schema/MoneyPlan";
import { type ExportSource } from "@m-visioning/core/util/export-sheet";

const fetchExportSource = async (userId: string): Promise<ExportSource> => {
  const [app = initializeApp()] = getApps();
  const user = getFirestore(app).collection("users").doc(userId);
  const fetchList = async <T>(name: string, parse: (src: unknown) => T) => {
    const { docs } = await user.collection(name).get();
    return docs.map(d => ({ id: d.id, data: parse(d.data()) }));
  };
  const [bankList, cardList, planList, bankSnapshotList, cardSnapshotList] =
    await Promise.all([
      fetchList("moneyBankAccounts", parseMoneyBankAccount),
      fetchList("moneyCardAccounts", parseMoneyCardAccount),
      fetchList("moneyPlans", parseMoneyPlan),
      fetchList("bankSnapshots", parseBankSnapshot),
      fetchList("cardSnapshots", parseCardSnapshot)
    ]);
  return { bankList, cardList, planList, bankSnapshotList, cardSnapshotList };
};

export default fetchExportSource;
