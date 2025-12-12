;; DAO Governance Contract - Complete Implementation
;; Demonstrates Clarity 4 features with advanced voting patterns
;; Built for Stacks Builder Challenges Week 1

(define-constant contract-owner tx-sender)
(define-constant err-unauthorized (err u300))
(define-constant err-proposal-not-found (err u301))
(define-constant err-already-voted (err u302))
(define-constant err-voting-closed (err u303))
(define-constant err-insufficient-votes (err u304))
(define-constant err-already-executed (err u305))
(define-constant err-proposal-not-passed (err u306))
(define-constant err-invalid-quorum (err u307))
(define-constant err-not-member (err u308))
(define-constant err-voting-still-active (err u309))

;; Proposal structure
(define-map proposals
  uint
  {
    proposer: principal,
    title: (string-ascii 100),
    description: (string-ascii 500),
    for-votes: uint,
    against-votes: uint,
    created-at: uint,
    ends-at: uint,
    executed: bool,
    quorum: uint
  }
)

;; Track who voted on what
(define-map votes
  {proposal-id: uint, voter: principal}
  {vote: bool, weight: uint, voted-at: uint}
)

;; Member voting power
(define-map members
  principal
  {
    voting-power: uint,
    joined-at: uint,
    proposals-created: uint,
    votes-cast: uint
  }
)

;; DAO settings
(define-data-var next-proposal-id uint u1)
(define-data-var voting-duration uint u144)
(define-data-var quorum-percentage uint u30)
(define-data-var total-members uint u0)
(define-data-var total-voting-power uint u0)

;; Add member with voting power
(define-public (add-member (member principal) (voting-power uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-unauthorized)
    (asserts! (> voting-power u0) err-unauthorized)
    (let ((existing-member (map-get? members member)))
      (match existing-member
        member-info
          (begin
            (var-set total-voting-power
              (+ (- (var-get total-voting-power) (get voting-power member-info)) voting-power))
            (map-set members member (merge member-info {voting-power: voting-power}))
          )
        (begin
          (map-set members member {
            voting-power: voting-power,
            joined-at: stacks-block-height,
            proposals-created: u0,
            votes-cast: u0
          })
          (var-set total-members (+ (var-get total-members) u1))
          (var-set total-voting-power (+ (var-get total-voting-power) voting-power))
        )
      )
    )
    (ok true)
  )
)

;; Remove member
(define-public (remove-member (member principal))
  (let
    (
      (member-info (unwrap! (map-get? members member) err-not-member))
    )
    (asserts! (is-eq tx-sender contract-owner) err-unauthorized)
    (map-delete members member)
    (var-set total-members (- (var-get total-members) u1))
    (var-set total-voting-power (- (var-get total-voting-power) (get voting-power member-info)))
    (ok true)
  )
)

;; Create proposal
(define-public (create-proposal
    (title (string-ascii 100))
    (description (string-ascii 500))
  )
  (let
    (
      (proposal-id (var-get next-proposal-id))
      (proposer tx-sender)
      (member-info (unwrap! (map-get? members proposer) err-not-member))
      (quorum (var-get quorum-percentage))
    )
    (map-set proposals proposal-id {
      proposer: proposer,
      title: title,
      description: description,
      for-votes: u0,
      against-votes: u0,
      created-at: stacks-block-height,
      ends-at: (+ stacks-block-height (var-get voting-duration)),
      executed: false,
      quorum: quorum
    })
    (map-set members proposer
      (merge member-info {proposals-created: (+ (get proposals-created member-info) u1)})
    )
    (var-set next-proposal-id (+ proposal-id u1))
    (ok proposal-id)
  )
)

;; Vote on proposal
(define-public (vote (proposal-id uint) (support bool))
  (let
    (
      (voter tx-sender)
      (member-info (unwrap! (map-get? members voter) err-not-member))
      (proposal (unwrap! (map-get? proposals proposal-id) err-proposal-not-found))
      (voting-power (get voting-power member-info))
    )
    (asserts! (<= stacks-block-height (get ends-at proposal)) err-voting-closed)
    (asserts! (is-none (map-get? votes {proposal-id: proposal-id, voter: voter}))
      err-already-voted)
    (map-set votes {proposal-id: proposal-id, voter: voter} {
      vote: support,
      weight: voting-power,
      voted-at: stacks-block-height
    })
    (map-set proposals proposal-id
      (if support
        (merge proposal {for-votes: (+ (get for-votes proposal) voting-power)})
        (merge proposal {against-votes: (+ (get against-votes proposal) voting-power)})
      )
    )
    (map-set members voter
      (merge member-info {votes-cast: (+ (get votes-cast member-info) u1)})
    )
    (ok true)
  )
)

;; Execute proposal if passed
(define-public (execute-proposal (proposal-id uint))
  (let
    (
      (proposal (unwrap! (map-get? proposals proposal-id) err-proposal-not-found))
      (total-votes (+ (get for-votes proposal) (get against-votes proposal)))
      (required-quorum (/ (* (var-get total-voting-power) (get quorum proposal)) u100))
    )
    (asserts! (> stacks-block-height (get ends-at proposal)) err-voting-still-active)
    (asserts! (not (get executed proposal)) err-already-executed)
    (asserts! (>= total-votes required-quorum) err-insufficient-votes)
    (asserts! (> (get for-votes proposal) (get against-votes proposal)) err-proposal-not-passed)
    (map-set proposals proposal-id (merge proposal {executed: true}))
    (ok true)
  )
)

;; Delegate voting power (future feature placeholder)
(define-public (delegate-vote (delegate principal))
  (let
    (
      (delegator tx-sender)
      (delegator-info (unwrap! (map-get? members delegator) err-not-member))
    )
    (asserts! (not (is-eq delegator delegate)) err-unauthorized)
    (asserts! (is-some (map-get? members delegate)) err-not-member)
    (ok true)
  )
)

;; Read-only: Get proposal
(define-read-only (get-proposal (proposal-id uint))
  (ok (map-get? proposals proposal-id))
)

;; Read-only: Get vote
(define-read-only (get-vote (proposal-id uint) (voter principal))
  (ok (map-get? votes {proposal-id: proposal-id, voter: voter}))
)

;; Read-only: Get member power
(define-read-only (get-member-power (member principal))
  (ok (map-get? members member))
)

;; Read-only: Check if voting is active
(define-read-only (is-voting-active (proposal-id uint))
  (match (map-get? proposals proposal-id)
    proposal
      (ok (<= stacks-block-height (get ends-at proposal)))
    err-proposal-not-found
  )
)

;; Read-only: Check if voting has ended
(define-read-only (has-voting-ended (proposal-id uint))
  (match (map-get? proposals proposal-id)
    proposal
      (ok (> stacks-block-height (get ends-at proposal)))
    err-proposal-not-found
  )
)

;; Read-only: Get blocks until voting ends
(define-read-only (get-blocks-until-end (proposal-id uint))
  (match (map-get? proposals proposal-id)
    proposal
      (let ((ends-at (get ends-at proposal)))
        (ok (if (<= stacks-block-height ends-at)
              (- ends-at stacks-block-height)
              u0))
      )
    err-proposal-not-found
  )
)

;; Read-only: Has proposal passed
(define-read-only (has-proposal-passed (proposal-id uint))
  (match (map-get? proposals proposal-id)
    proposal
      (let
        (
          (total-votes (+ (get for-votes proposal) (get against-votes proposal)))
          (required-quorum (/ (* (var-get total-voting-power) (get quorum proposal)) u100))
          (passed (> (get for-votes proposal) (get against-votes proposal)))
          (ended (> stacks-block-height (get ends-at proposal)))
          (quorum-met (>= total-votes required-quorum))
        )
        (ok (and passed ended quorum-met))
      )
    err-proposal-not-found
  )
)

;; Read-only: Get proposal results
(define-read-only (get-proposal-results (proposal-id uint))
  (match (map-get? proposals proposal-id)
    proposal
      (let
        (
          (total-votes (+ (get for-votes proposal) (get against-votes proposal)))
          (for-percent (if (> total-votes u0)
                         (/ (* (get for-votes proposal) u100) total-votes)
                         u0))
          (against-percent (if (> total-votes u0)
                            (/ (* (get against-votes proposal) u100) total-votes)
                            u0))
          (required-quorum (/ (* (var-get total-voting-power) (get quorum proposal)) u100))
        )
        (ok {
          for-votes: (get for-votes proposal),
          against-votes: (get against-votes proposal),
          total-votes: total-votes,
          for-percent: for-percent,
          against-percent: against-percent,
          ended: (> stacks-block-height (get ends-at proposal)),
          executed: (get executed proposal),
          quorum-met: (>= total-votes required-quorum),
          required-quorum: required-quorum,
          blocks-remaining: (if (<= stacks-block-height (get ends-at proposal))
                              (- (get ends-at proposal) stacks-block-height)
                              u0)
        })
      )
    err-proposal-not-found
  )
)

;; Read-only: Get DAO stats
(define-read-only (get-dao-stats)
  (ok {
    total-members: (var-get total-members),
    total-voting-power: (var-get total-voting-power),
    total-proposals: (- (var-get next-proposal-id) u1),
    voting-duration: (var-get voting-duration),
    quorum-percentage: (var-get quorum-percentage),
    current-block: stacks-block-height
  })
)

;; Read-only: Get member stats
(define-read-only (get-member-stats (member principal))
  (match (map-get? members member)
    member-info
      (ok {
        voting-power: (get voting-power member-info),
        joined-at: (get joined-at member-info),
        proposals-created: (get proposals-created member-info),
        votes-cast: (get votes-cast member-info),
        power-percentage: (if (> (var-get total-voting-power) u0)
                            (/ (* (get voting-power member-info) u100) (var-get total-voting-power))
                            u0),
        blocks-since-join: (- stacks-block-height (get joined-at member-info))
      })
    err-not-member
  )
)

;; Admin: Set voting duration
(define-public (set-voting-duration (new-duration uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-unauthorized)
    (asserts! (> new-duration u0) err-unauthorized)
    (var-set voting-duration new-duration)
    (ok true)
  )
)

;; Admin: Set quorum percentage
(define-public (set-quorum-percentage (new-quorum uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-unauthorized)
    (asserts! (<= new-quorum u100) err-invalid-quorum)
    (asserts! (> new-quorum u0) err-invalid-quorum)
    (var-set quorum-percentage new-quorum)
    (ok true)
  )
)
