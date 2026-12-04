import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("TapeYieldRemediation", (m) => {
  const finalOwner = m.getParameter("finalOwner");
  const allocator = m.getParameter("allocator");
  const lossReporter = m.getParameter("lossReporter");
  const feeRecipient = m.getParameter("feeRecipient");
  const vaultAsset = m.getParameter("vaultAsset");
  const marketplace = m.getParameter("marketplace");
  const rigAdapter = m.getParameter("rigAdapter");
  const performanceFeeBps = m.getParameter("performanceFeeBps", 750);
  const minimumIdleBps = m.getParameter("minimumIdleBps", 1_000);
  const maxTotalAllocationBps = m.getParameter("maxTotalAllocationBps", 8_000);
  const maxMinerAllocationBps = m.getParameter("maxMinerAllocationBps", 2_500);
  const governanceDelay = m.getParameter("governanceDelay", 86_400);

  const rentalGate = m.contract("TapeYieldRentalGate", [
    finalOwner,
    marketplace,
    rigAdapter
  ]);

  const vaultV2 = m.contract("TapeYieldVaultV2", [
    vaultAsset,
    finalOwner,
    allocator,
    lossReporter,
    feeRecipient,
    performanceFeeBps,
    minimumIdleBps,
    maxTotalAllocationBps,
    maxMinerAllocationBps,
    governanceDelay
  ]);

  return { rentalGate, vaultV2 };
});
