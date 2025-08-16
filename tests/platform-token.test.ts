// tests/platform-token.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock block-height for testing cooldown
let mockBlockHeight = 100;

vi.mock('some-clarity-env', () => ({
  blockHeight: () => mockBlockHeight,
}));

interface MockContract {
  admin: string;
  paused: boolean;
  totalSupply: bigint;
  rewardPool: bigint;
  stakingCooldown: bigint;
  balances: Map<string, bigint>;
  allowances: Map<string, bigint>; // Key as `${owner}:${spender}`
  staked: Map<string, bigint>;
  stakingTimestamps: Map<string, bigint>;
  MAX_SUPPLY: bigint;

  isAdmin(caller: string): boolean;
  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number };
  setStakingCooldown(caller: string, newCooldown: bigint): { value: boolean } | { error: number };
  fundRewardPool(caller: string, amount: bigint): { value: boolean } | { error: number };
  mint(caller: string, recipient: string, amount: bigint): { value: boolean } | { error: number };
  burn(caller: string, amount: bigint): { value: boolean } | { error: number };
  transfer(caller: string, recipient: string, amount: bigint): { value: boolean } | { error: number };
  approve(caller: string, spender: string, amount: bigint): { value: boolean } | { error: number };
  transferFrom(caller: string, owner: string, recipient: string, amount: bigint): { value: boolean } | { error: number };
  stake(caller: string, amount: bigint): { value: boolean } | { error: number };
  unstake(caller: string, amount: bigint): { value: boolean } | { error: number };
}

const mockContract: MockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  totalSupply: 0n,
  rewardPool: 0n,
  stakingCooldown: 86400n,
  balances: new Map<string, bigint>(),
  allowances: new Map<string, bigint>(),
  staked: new Map<string, bigint>(),
  stakingTimestamps: new Map<string, bigint>(),
  MAX_SUPPLY: 100_000_000_000_000n,

  isAdmin(caller: string) {
    return caller === this.admin;
  },

  setPaused(caller: string, pause: boolean) {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.paused = pause;
    return { value: pause };
  },

  setStakingCooldown(caller: string, newCooldown: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (newCooldown <= 0n) return { error: 106 };
    this.stakingCooldown = newCooldown;
    return { value: true };
  },

  fundRewardPool(caller: string, amount: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (amount <= 0n) return { error: 106 };
    // Simulate transfer by adding to pool directly
    this.rewardPool += amount;
    return { value: true };
  },

  mint(caller: string, recipient: string, amount: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (amount <= 0n) return { error: 106 };
    if (this.totalSupply + amount > this.MAX_SUPPLY) return { error: 103 };
    this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
    this.totalSupply += amount;
    return { value: true };
  },

  burn(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    this.balances.set(caller, bal - amount);
    this.totalSupply -= amount;
    return { value: true };
  },

  transfer(caller: string, recipient: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    this.balances.set(caller, bal - amount);
    this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
    return { value: true };
  },

  approve(caller: string, spender: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    const key = `${caller}:${spender}`;
    this.allowances.set(key, amount);
    return { value: true };
  },

  transferFrom(caller: string, owner: string, recipient: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const key = `${owner}:${caller}`;
    const allowance = this.allowances.get(key) || 0n;
    if (allowance < amount) return { error: 107 };
    const ownerBal = this.balances.get(owner) || 0n;
    if (ownerBal < amount) return { error: 101 };
    this.allowances.set(key, allowance - amount);
    this.balances.set(owner, ownerBal - amount);
    this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
    return { value: true };
  },

  stake(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    if (this.stakingTimestamps.has(caller)) return { error: 110 };
    this.balances.set(caller, bal - amount);
    this.staked.set(caller, (this.staked.get(caller) || 0n) + amount);
    this.stakingTimestamps.set(caller, BigInt(mockBlockHeight));
    return { value: true };
  },

  unstake(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const stakeBal = this.staked.get(caller) || 0n;
    if (stakeBal < amount) return { error: 102 };
    const lastTime = this.stakingTimestamps.get(caller) || 0n;
    if (BigInt(mockBlockHeight) - lastTime < this.stakingCooldown) return { error: 108 };
    this.staked.set(caller, stakeBal - amount);
    this.balances.set(caller, (this.balances.get(caller) || 0n) + amount);
    this.stakingTimestamps.delete(caller);
    // Simulate reward claim (simple, assume total staked is sum of map for test)
    let totalStaked = 0n;
    for (const val of this.staked.values()) {
      totalStaked += val;
    }
    const rewardShare = (this.rewardPool * stakeBal) / (totalStaked > 0n ? totalStaked : 1n);
    if (rewardShare > 0n) {
      this.rewardPool -= rewardShare;
      this.balances.set(caller, (this.balances.get(caller) || 0n) + rewardShare);
    }
    return { value: true };
  },
};

describe("FreeLanceChain Platform Token", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.paused = false;
    mockContract.totalSupply = 0n;
    mockContract.rewardPool = 0n;
    mockContract.stakingCooldown = 86400n;
    mockContract.balances = new Map();
    mockContract.allowances = new Map();
    mockContract.staked = new Map();
    mockContract.stakingTimestamps = new Map();
    mockBlockHeight = 100;
  });

  it("should mint tokens when called by admin", () => {
    const result = mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 1000n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(1000n);
    expect(mockContract.totalSupply).toBe(1000n);
  });

  it("should prevent minting over max supply", () => {
    const result = mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 200_000_000_000_000n);
    expect(result).toEqual({ error: 103 });
  });

  it("should burn tokens", () => {
    mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 500n);
    const result = mockContract.burn("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 200n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(300n);
    expect(mockContract.totalSupply).toBe(300n);
  });

  it("should transfer tokens", () => {
    mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 500n);
    const result = mockContract.transfer("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", "ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 200n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(300n);
    expect(mockContract.balances.get("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP")).toBe(200n);
  });

  it("should approve and transfer from", () => {
    mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 500n);
    mockContract.approve("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", "ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 300n);
    const result = mockContract.transferFrom("ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", "ST1SJ3DTEQQ24Q4FWJ94X5JNZT4FKX0KQF9H2EJT4", 200n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(300n);
    expect(mockContract.balances.get("ST1SJ3DTEQQ24Q4FWJ94X5JNZT4FKX0KQF9H2EJT4")).toBe(200n);
    expect(mockContract.allowances.get(`${"ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM"}:${"ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP"}`)).toBe(100n);
  });

  it("should stake tokens", () => {
    mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 500n);
    const result = mockContract.stake("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 200n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(300n);
    expect(mockContract.staked.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(200n);
    expect(mockContract.stakingTimestamps.get("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM")).toBe(100n);
  });

  it("should not unstake before cooldown", () => {
    mockContract.mint(mockContract.admin, "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 500n);
    mockContract.stake("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 200n);
    mockBlockHeight = 100 + Number(mockContract.stakingCooldown) - 1;
    const result = mockContract.unstake("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 100n);
    expect(result).toEqual({ error: 108 });
  });

  it("should not allow actions when paused", () => {
    mockContract.setPaused(mockContract.admin, true);
    const transferResult = mockContract.transfer("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", "ST3NBRSFKX28FQ2ZJ1MAKX58HKHSDGNV5N7R21XCP", 10n);
    expect(transferResult).toEqual({ error: 104 });
    const stakeResult = mockContract.stake("ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6RF0VLGJXBM", 10n);
    expect(stakeResult).toEqual({ error: 104 });
  });

  it("should fund reward pool by admin", () => {
    const result = mockContract.fundRewardPool(mockContract.admin, 1000n);
    expect(result).toEqual({ value: true });
    expect(mockContract.rewardPool).toBe(1000n);
  });
});