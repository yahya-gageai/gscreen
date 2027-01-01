import type { NetworkProvider } from "@prisma/client";
import type { MockNetworkAdapter } from "./mock-adapter";
import { ayetAdapter } from "./ayet";
import { bitlabsAdapter } from "./bitlabs";
import { cpxAdapter } from "./cpx";
import { lootablyAdapter } from "./lootably";

export const networkAdapters: Record<NetworkProvider, MockNetworkAdapter> = {
  CPX: cpxAdapter,
  AYET: ayetAdapter,
  LOOTABLY: lootablyAdapter,
  BITLABS: bitlabsAdapter,
};
