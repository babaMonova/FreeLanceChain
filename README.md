# FreeLanceChain

A blockchain-powered freelance platform that addresses real-world issues in the gig economy, such as high intermediary fees, payment delays, trust deficits, and unfair dispute resolutions. By leveraging on-chain smart contracts, FreeLanceChain enables direct peer-to-peer interactions, automated escrows, transparent reputation systems, and community-driven governance — all secured on the Stacks blockchain.

---

## Overview

FreeLanceChain consists of four main smart contracts that together create a decentralized, low-fee ecosystem for freelancers and clients:

1. **Platform Token Contract** – Issues and manages the native token for payments, staking, and incentives.
2. **Job Marketplace Contract** – Facilitates job postings, bidding, and contract agreements.
3. **Escrow and Payment Contract** – Handles secure fund escrows, milestones, and automated releases.
4. **Reputation and Dispute Contract** – Tracks on-chain reputations and resolves disputes via a DAO mechanism.

---

## Features

- **Native token payments** with staking for reduced fees and priority access  
- **Decentralized job board** for transparent postings and bids  
- **Automated escrow** to ensure payments only release upon completion  
- **Milestone-based workflows** for large projects  
- **On-chain reputation scores** updated via verifiable reviews  
- **DAO governance** for dispute arbitration and platform upgrades  
- **Low fees** directed to stakers instead of centralized entities  
- **Oracle integration** for off-chain verification (e.g., work submission proofs)  
- **Cross-chain compatibility** for Bitcoin-secured transactions  

---

## Smart Contracts

### Platform Token Contract
- Mint, burn, and transfer native FLChain tokens
- Staking mechanisms for fee discounts and governance voting power
- Tokenomics controls like supply caps and reward distributions

### Job Marketplace Contract
- Post jobs with descriptions, budgets, and deadlines
- Accept bids from freelancers and form on-chain agreements
- Track job status updates (e.g., started, in progress, completed)

### Escrow and Payment Contract
- Lock client funds in escrow upon agreement
- Support milestone payments with conditional releases
- Automatic refunds or payouts based on contract fulfillment

### Reputation and Dispute Contract
- Update reputation scores based on post-job reviews and verifications
- Initiate disputes with evidence submission
- DAO voting for resolution, with token-weighted participation

---

## Installation

1. Install [Clarinet CLI](https://docs.hiro.so/clarinet/getting-started)
2. Clone this repository:
   ```bash
   git clone https://github.com/yourusername/freelancechain.git
   ```
3. Run tests:
    ```bash
    npm test
    ```
4. Deploy contracts:
    ```bash
    clarinet deploy
    ```

## Usage

Each smart contract can be interacted with independently but integrates seamlessly for a full freelance experience. Refer to individual contract documentation for function calls, parameters, and Clarity code examples.

## License

MIT License