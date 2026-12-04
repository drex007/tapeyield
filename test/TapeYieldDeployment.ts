import assert from "node:assert/strict";
import { it } from "node:test";

import { network } from "hardhat";

import TapeYieldModule from "../ignition/modules/TapeYield.js";
import TapeYieldRemediationModule from "../ignition/modules/TapeYieldRemediation.js";

const FINAL_OWNER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const FEE_RECIPIENT = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const ALLOCATOR = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
const VAULT_ASSET = "0x1000000000000000000000000000000000000001";
const PAYMENT_TOKEN = "0x2000000000000000000000000000000000000002";
const RIG_VOUCHER = "0x3000000000000000000000000000000000000003";
const LOSS_REPORTER = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65";

it("deploys and configures the complete TapeYield system", async () => {
  const connection = await network.create();
  const { rigAdapter, marketplace, vault } = await connection.ignition.deploy(
    TapeYieldModule,
    {
      parameters: {
        TapeYield: {
          finalOwner: FINAL_OWNER,
          feeRecipient: FEE_RECIPIENT,
          allocator: ALLOCATOR,
          vaultAsset: VAULT_ASSET,
          paymentToken: PAYMENT_TOKEN,
          rigVoucher: RIG_VOUCHER,
          marketplaceFeeBps: 150,
          performanceFeeBps: 750,
          minimumIdleBps: 1_000
        }
      }
    }
  );

  assert.equal((await rigAdapter.read.rigVoucher()).toLowerCase(), RIG_VOUCHER.toLowerCase());

  assert.equal((await marketplace.read.owner()).toLowerCase(), FINAL_OWNER.toLowerCase());
  assert.equal(
    (await marketplace.read.ownershipVerifier()).toLowerCase(),
    rigAdapter.address.toLowerCase()
  );
  assert.equal(
    (await marketplace.read.feeRecipient()).toLowerCase(),
    FEE_RECIPIENT.toLowerCase()
  );
  assert.equal(await marketplace.read.platformFeeBps(), 150);
  assert.equal(await marketplace.read.allowedPaymentTokens([PAYMENT_TOKEN]), true);

  assert.equal((await vault.read.owner()).toLowerCase(), FINAL_OWNER.toLowerCase());
  assert.equal((await vault.read.asset()).toLowerCase(), VAULT_ASSET.toLowerCase());
  assert.equal((await vault.read.allocator()).toLowerCase(), ALLOCATOR.toLowerCase());
  assert.equal((await vault.read.feeRecipient()).toLowerCase(), FEE_RECIPIENT.toLowerCase());
  assert.equal(await vault.read.performanceFeeBps(), 750);
  assert.equal(await vault.read.minimumIdleBps(), 1_000);
});

it("deploys the rental gate and hardened vault remediation", async () => {
  const connection = await network.create();
  const { rentalGate, vaultV2 } = await connection.ignition.deploy(
    TapeYieldRemediationModule,
    {
      parameters: {
        TapeYieldRemediation: {
          finalOwner: FINAL_OWNER,
          allocator: ALLOCATOR,
          lossReporter: LOSS_REPORTER,
          feeRecipient: FEE_RECIPIENT,
          vaultAsset: VAULT_ASSET,
          marketplace: PAYMENT_TOKEN,
          rigAdapter: RIG_VOUCHER,
          performanceFeeBps: 750,
          minimumIdleBps: 1_000,
          maxTotalAllocationBps: 8_000,
          maxMinerAllocationBps: 2_500,
          governanceDelay: 86_400
        }
      }
    }
  );

  assert.equal((await rentalGate.read.owner()).toLowerCase(), FINAL_OWNER.toLowerCase());
  assert.equal((await rentalGate.read.rentalRights()).toLowerCase(), PAYMENT_TOKEN.toLowerCase());
  assert.equal((await rentalGate.read.ownershipVerifier()).toLowerCase(), RIG_VOUCHER.toLowerCase());

  assert.equal((await vaultV2.read.owner()).toLowerCase(), FINAL_OWNER.toLowerCase());
  assert.equal((await vaultV2.read.allocator()).toLowerCase(), ALLOCATOR.toLowerCase());
  assert.equal((await vaultV2.read.lossReporter()).toLowerCase(), LOSS_REPORTER.toLowerCase());
  assert.equal((await vaultV2.read.maxTotalAllocationBps()), 8_000);
  assert.equal((await vaultV2.read.maxMinerAllocationBps()), 2_500);
  assert.equal((await vaultV2.read.governanceDelay()), 86_400n);
  assert.equal(await vaultV2.read.bootstrapFinalized(), false);
});
