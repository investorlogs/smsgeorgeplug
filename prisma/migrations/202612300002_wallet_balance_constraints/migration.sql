ALTER TABLE "User"
  ADD CONSTRAINT "User_walletBalanceKobo_nonnegative_check"
  CHECK ("walletBalanceKobo" >= 0) NOT VALID;

ALTER TABLE "WalletTransaction"
  ADD CONSTRAINT "WalletTransaction_amountKobo_positive_check"
  CHECK ("amountKobo" > 0) NOT VALID;

ALTER TABLE "NumberOrder"
  ADD CONSTRAINT "NumberOrder_amounts_positive_check"
  CHECK (
    "vendorCostNgnKobo" > 0
    AND "profitKobo" >= 0
    AND "totalChargedKobo" > 0
  ) NOT VALID;
