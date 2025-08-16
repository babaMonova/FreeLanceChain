;; contracts/platform-token.clar
;; FreeLanceChain Platform Token Contract
;; Clarity v2 (assuming latest syntax as of 2025)
;; Implements SIP-010 compliant fungible token with mint, burn, transfer, approvals,
;; staking for governance and fee discounts, reward distributions, and robust admin controls.
;; Tokenomics: Capped supply, staking rewards from a pool, cooldown on unstaking.

;; Constants for errors
(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INSUFFICIENT-BALANCE u101)
(define-constant ERR-INSUFFICIENT-STAKE u102)
(define-constant ERR-MAX-SUPPLY-REACHED u103)
(define-constant ERR-PAUSED u104)
(define-constant ERR-ZERO-ADDRESS u105)
(define-constant ERR-INVALID-AMOUNT u106)
(define-constant ERR-INSUFFICIENT-ALLOWANCE u107)
(define-constant ERR-COOLDOWN-NOT-EXPIRED u108)
(define-constant ERR-REWARD-POOL-EMPTY u109)
(define-constant ERR-ALREADY-STAKED u110)

;; Token metadata (SIP-010 compliant)
(define-constant TOKEN-NAME "FreeLanceChain Token")
(define-constant TOKEN-SYMBOL "FLCT")
(define-constant TOKEN-DECIMALS u6)
(define-constant MAX-SUPPLY u100000000000000) ;; 100M tokens with 6 decimals

;; Contract state variables
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var total-supply uint u0)
(define-data-var reward-pool uint u0) ;; Pool for staking rewards
(define-data-var staking-cooldown uint u86400) ;; 1 day in seconds (for unstaking)

;; Maps for balances, allowances, stakes, and staking metadata
(define-map balances principal uint)
(define-map allowances {owner: principal, spender: principal} uint)
(define-map staked-balances principal uint)
(define-map staking-timestamps principal uint) ;; Last stake/unstake timestamp for cooldown

;; SIP-010 trait definition
(define-trait sip-010-trait
  (
    (transfer (principal uint) (response bool uint))
    (transfer-from (principal principal uint) (response bool uint))
    (get-name () (response (string-ascii 32) uint))
    (get-symbol () (response (string-ascii 32) uint))
    (get-decimals () (response uint uint))
    (get-balance (principal) (response uint uint))
    (get-total-supply () (response uint uint))
    (get-token-uri () (response (optional (string-utf8 256)) uint))
  )
)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: ensure valid address
(define-private (ensure-valid-address (addr principal))
  (asserts! (not (is-eq addr 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
)

;; Private helper: ensure positive amount
(define-private (ensure-positive-amount (amount uint))
  (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
)

;; Transfer admin rights
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (ensure-valid-address new-admin)
    (var-set admin new-admin)
    (print { event: "admin-transferred", new-admin: new-admin })
    (ok true)
  )
)

;; Pause/unpause the contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (print { event: "paused-set", paused: pause })
    (ok pause)
  )
)

;; Set staking cooldown period (admin only)
(define-public (set-staking-cooldown (new-cooldown uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (> new-cooldown u0) (err ERR-INVALID-AMOUNT))
    (var-set staking-cooldown new-cooldown)
    (print { event: "cooldown-updated", new-cooldown: new-cooldown })
    (ok true)
  )
)

;; Fund the reward pool (admin only, e.g., from fees)
(define-public (fund-reward-pool (amount uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (ensure-positive-amount amount)
    (try! (transfer (as-contract tx-sender) amount))
    (var-set reward-pool (+ (var-get reward-pool) amount))
    (print { event: "reward-pool-funded", amount: amount })
    (ok true)
  )
)

;; Mint new tokens (admin only)
(define-public (mint (recipient principal) (amount uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (ensure-valid-address recipient)
    (ensure-positive-amount amount)
    (let ((new-supply (+ (var-get total-supply) amount)))
      (asserts! (<= new-supply MAX-SUPPLY) (err ERR-MAX-SUPPLY-REACHED))
      (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
      (var-set total-supply new-supply)
      (print { event: "minted", recipient: recipient, amount: amount })
      (ok true)
    )
  )
)

;; Burn tokens
(define-public (burn (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-positive-amount amount)
    (let ((balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set balances tx-sender (- balance amount))
      (var-set total-supply (- (var-get total-supply) amount))
      (print { event: "burned", burner: tx-sender, amount: amount })
      (ok true)
    )
  )
)

;; SIP-010: Transfer tokens
(define-public (transfer (recipient principal) (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-valid-address recipient)
    (ensure-positive-amount amount)
    (let ((sender-balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= sender-balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set balances tx-sender (- sender-balance amount))
      (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
      (print { event: "transferred", from: tx-sender, to: recipient, amount: amount })
      (ok true)
    )
  )
)

;; Approve spender allowance
(define-public (approve (spender principal) (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-valid-address spender)
    (map-set allowances {owner: tx-sender, spender: spender} amount)
    (print { event: "approved", owner: tx-sender, spender: spender, amount: amount })
    (ok true)
  )
)

;; SIP-010: Transfer from (using allowance)
(define-public (transfer-from (owner principal) (recipient principal) (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-valid-address owner)
    (ensure-valid-address recipient)
    (ensure-positive-amount amount)
    (let (
      (allowance (default-to u0 (map-get? allowances {owner: owner, spender: tx-sender})))
      (owner-balance (default-to u0 (map-get? balances owner)))
    )
      (asserts! (>= allowance amount) (err ERR-INSUFFICIENT-ALLOWANCE))
      (asserts! (>= owner-balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set allowances {owner: owner, spender: tx-sender} (- allowance amount))
      (map-set balances owner (- owner-balance amount))
      (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
      (print { event: "transferred-from", from: owner, to: recipient, spender: tx-sender, amount: amount })
      (ok true)
    )
  )
)

;; Stake tokens for governance and rewards
(define-public (stake (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-positive-amount amount)
    (let ((balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (asserts! (is-none (map-get? staking-timestamps tx-sender)) (err ERR-ALREADY-STAKED)) ;; Simple check, expand if needed
      (map-set balances tx-sender (- balance amount))
      (map-set staked-balances tx-sender (+ amount (default-to u0 (map-get? staked-balances tx-sender))))
      (map-set staking-timestamps tx-sender block-height)
      (print { event: "staked", staker: tx-sender, amount: amount })
      (ok true)
    )
  )
)

;; Unstake tokens with cooldown
(define-public (unstake (amount uint))
  (begin
    (ensure-not-paused)
    (ensure-positive-amount amount)
    (let (
      (stake-balance (default-to u0 (map-get? staked-balances tx-sender)))
      (last-stake-time (default-to u0 (map-get? staking-timestamps tx-sender)))
    )
      (asserts! (>= stake-balance amount) (err ERR-INSUFFICIENT-STAKE))
      (asserts! (>= (- block-height last-stake-time) (var-get staking-cooldown)) (err ERR-COOLDOWN-NOT-EXPIRED))
      (map-set staked-balances tx-sender (- stake-balance amount))
      (map-set balances tx-sender (+ amount (default-to u0 (map-get? balances tx-sender))))
      (map-delete staking-timestamps tx-sender) ;; Reset after unstake
      (print { event: "unstaked", staker: tx-sender, amount: amount })
      ;; Distribute reward if available
      (try! (claim-staking-reward))
      (ok true)
    )
  )
)

;; Claim staking rewards (proportional to stake, simple distribution)
(define-private (claim-staking-reward)
  (let (
    (staker-stake (default-to u0 (map-get? staked-balances tx-sender)))
    (total-staked (fold + (map-get? staked-balances) u0)) ;; Approximate, in real use a var
    (reward-share (/ (* (var-get reward-pool) staker-stake) (if (> total-staked u0) total-staked u1)))
  )
    (if (> reward-share u0)
      (begin
        (asserts! (>= (var-get reward-pool) reward-share) (err ERR-REWARD-POOL-EMPTY))
        (var-set reward-pool (- (var-get reward-pool) reward-share))
        (map-set balances tx-sender (+ reward-share (default-to u0 (map-get? balances tx-sender))))
        (print { event: "reward-claimed", staker: tx-sender, amount: reward-share })
        (ok reward-share)
      )
      (ok u0)
    )
  )
)

;; Read-only: SIP-010 get name
(define-read-only (get-name)
  (ok TOKEN-NAME)
)

;; Read-only: SIP-010 get symbol
(define-read-only (get-symbol)
  (ok TOKEN-SYMBOL)
)

;; Read-only: SIP-010 get decimals
(define-read-only (get-decimals)
  (ok TOKEN-DECIMALS)
)

;; Read-only: SIP-010 get balance
(define-read-only (get-balance (account principal))
  (ok (default-to u0 (map-get? balances account)))
)

;; Read-only: SIP-010 get total supply
(define-read-only (get-total-supply)
  (ok (var-get total-supply))
)

;; Read-only: SIP-010 get token URI (optional, return none)
(define-read-only (get-token-uri)
  (ok none)
)

;; Read-only: get allowance
(define-read-only (get-allowance (owner principal) (spender principal))
  (ok (default-to u0 (map-get? allowances {owner: owner, spender: spender})))
)

;; Read-only: get staked balance
(define-read-only (get-staked (account principal))
  (ok (default-to u0 (map-get? staked-balances account)))
)

;; Read-only: get reward pool
(define-read-only (get-reward-pool)
  (ok (var-get reward-pool))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)

;; Read-only: get staking cooldown
(define-read-only (get-staking-cooldown)
  (ok (var-get staking-cooldown))
)