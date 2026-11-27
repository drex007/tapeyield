import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const XLAYER_RIG_VOUCHER = "0x9cfc959cd42B2e1d39a0d850c528210E818AE520";

export default buildModule("TapeYield", (m) => {
  const deployer = m.getAccount(0);

  const finalOwner = m.getParameter("finalOwner");
  const feeRecipient = m.getParameter("feeRecipient");
  const allocator = m.getParameter("allocator");
  const vaultAsset = m.getParameter("vaultAsset");
  const paymentToken = m.getParameter("paymentToken");
  const rigVoucher = m.getParameter("rigVoucher", XLAYER_RIG_VOUCHER);
  const marketplaceFeeBps = m.getParameter("marketplaceFeeBps", 150);
  const performanceFeeBps = m.getParameter("performanceFeeBps", 750);
  const minimumIdleBps = m.getParameter("minimumIdleBps", 1_000);

  const rigAdapter = m.contract("TapeOutRigAdapter", [rigVoucher]);

  // The deployer owns setup only long enough to configure the payment allowlist.
  const marketplace = m.contract("TapeYieldMarketplace", [
    deployer,
    rigAdapter,
    feeRecipient,
    marketplaceFeeBps
  ]);
  const allowPaymentToken = m.call(
    marketplace,
    "setPaymentTokenAllowed",
    [paymentToken, true],
    { id: "AllowMarketplacePaymentToken", from: deployer }
  );
  m.call(marketplace, "transferOwnership", [finalOwner], {
    id: "TransferMarketplaceOwnership",
    from: deployer,
    after: [allowPaymentToken]
  });

  const vault = m.contract("TapeYieldVault", [
    vaultAsset,
    deployer,
    allocator,
    feeRecipient,
    performanceFeeBps,
    minimumIdleBps
  ]);
  m.call(vault, "transferOwnership", [finalOwner], {
    id: "TransferVaultOwnership",
    from: deployer
  });

  return { rigAdapter, marketplace, vault };
});
