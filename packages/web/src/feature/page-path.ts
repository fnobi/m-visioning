import PageEntry from "~/common/PageEntry";
import { BASE_URL } from "~/common/constants";

const PAGE_ROOT = new PageEntry<
  string,
  { bank: string; month: string; period: string; graph: string }
>(BASE_URL);

export const PAGE_TOP = PAGE_ROOT;
export const PAGE_PLAN_LIST = PAGE_ROOT.child("plan-list");
export const PAGE_CARD_SNAPSHOT_LIST = PAGE_ROOT.child<
  never,
  { card: string; month: string }
>("card-snapshot-list");
export const PAGE_DRAFT_LIST = PAGE_ROOT.child("draft-list");
