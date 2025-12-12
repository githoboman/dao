import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const address1 = accounts.get("wallet_1")!;
const address2 = accounts.get("wallet_2")!;
const address3 = accounts.get("wallet_3")!;
const nonMember = accounts.get("wallet_4")!;

describe("DAO Governance Contract", () => {
  beforeEach(() => {
    simnet.setEpoch("3.0");
  });

  // ========================
  // MEMBER MANAGEMENT TESTS
  // ========================

  describe("Member Management", () => {
    it("should add member successfully", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      const { result: memberInfo } = simnet.callReadOnlyFn(
        "doaa",
        "get-member-power",
        [Cl.principal(address1)],
        deployer
      );
      
      expect(memberInfo).toBeOk(Cl.some(Cl.tuple({
        "voting-power": Cl.uint(100),
        "joined-at": Cl.uint(simnet.blockHeight),
        "proposals-created": Cl.uint(0),
        "votes-cast": Cl.uint(0)
      })));
    });

    it("should reject unauthorized member addition", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        address1
      );
      expect(result).toBeErr(Cl.uint(300)); // err-unauthorized
    });

    it("should update member voting power", () => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );

      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(200)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-member-power",
        [Cl.principal(address1)],
        deployer
      );

      const memberData = (result.value as any).value.data;
      expect(memberData["voting-power"]).toEqual(Cl.uint(200));
    });

    it("should remove member successfully", () => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "remove-member",
        [Cl.principal(address1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      const { result: memberInfo } = simnet.callReadOnlyFn(
        "doaa",
        "get-member-power",
        [Cl.principal(address1)],
        deployer
      );
      expect(memberInfo).toBeOk(Cl.none());
    });

    it("should track DAO stats correctly", () => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(200)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address3), Cl.uint(150)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-dao-stats",
        [],
        deployer
      );

      const stats = (result.value as any).data;
      expect(stats["total-members"]).toEqual(Cl.uint(3));
      expect(stats["total-voting-power"]).toEqual(Cl.uint(450));
    });
  });

  // ========================
  // PROPOSAL CREATION TESTS
  // ========================

  describe("Proposal Creation", () => {
    beforeEach(() => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
    });

    it("should create proposal successfully", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [
          Cl.stringAscii("Test Proposal"),
          Cl.stringAscii("This is a test proposal")
        ],
        address1
      );
      expect(result).toBeOk(Cl.uint(1));

      const { result: proposal } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal",
        [Cl.uint(1)],
        deployer
      );

      const proposalData = (proposal.value as any).value.data;
      expect(proposalData.title).toEqual(Cl.stringAscii("Test Proposal"));
    });

    it("should reject non-member proposal creation", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [
          Cl.stringAscii("Test"),
          Cl.stringAscii("Description")
        ],
        nonMember
      );
      expect(result).toBeErr(Cl.uint(308)); // err-not-member
    });

    it("should increment proposal counter", () => {
      const { result: id1 } = simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("P1"), Cl.stringAscii("D1")],
        address1
      );
      expect(id1).toBeOk(Cl.uint(1));

      const { result: id2 } = simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("P2"), Cl.stringAscii("D2")],
        address1
      );
      expect(id2).toBeOk(Cl.uint(2));
    });
  });

  // ========================
  // VOTING TESTS
  // ========================

  describe("Voting", () => {
    beforeEach(() => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(200)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address3), Cl.uint(150)],
        deployer
      );
    });

    it("should allow voting for proposal", () => {
      const { result: proposalId } = simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      expect(result).toBeOk(Cl.bool(true));

      const { result: proposal } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal",
        [Cl.uint(1)],
        deployer
      );

      const proposalData = (proposal.value as any).value.data;
      expect(proposalData["for-votes"]).toEqual(Cl.uint(100));
      expect(proposalData["against-votes"]).toEqual(Cl.uint(0));
    });

    it("should allow voting against proposal", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address2
      );
      expect(result).toBeOk(Cl.bool(true));

      const { result: proposal } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal",
        [Cl.uint(1)],
        deployer
      );

      const proposalData = (proposal.value as any).value.data;
      expect(proposalData["for-votes"]).toEqual(Cl.uint(0));
      expect(proposalData["against-votes"]).toEqual(Cl.uint(200));
    });

    it("should prevent double voting", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      expect(result).toBeErr(Cl.uint(302)); // err-already-voted
    });

    it("should reject non-member votes", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        nonMember
      );
      expect(result).toBeErr(Cl.uint(308)); // err-not-member
    });

    it("should handle multiple votes correctly", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address2
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address3
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal",
        [Cl.uint(1)],
        deployer
      );

      const proposalData = (result.value as any).value.data;
      expect(proposalData["for-votes"]).toEqual(Cl.uint(300));
      expect(proposalData["against-votes"]).toEqual(Cl.uint(150));
    });

    it("should reject votes after voting period ends", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      // Advance chain tip beyond voting duration (144 blocks)
      simnet.mineEmptyBlocks(145);

      const { result } = simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      expect(result).toBeErr(Cl.uint(303)); // err-voting-closed
    });
  });

  // ========================
  // PROPOSAL EXECUTION TESTS
  // ========================

  describe("Proposal Execution", () => {
    beforeEach(() => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(200)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address3), Cl.uint(150)],
        deployer
      );
    });

    it("should prevent execution before voting ends", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(309)); // err-voting-still-active
    });

    it("should execute passed proposal after voting ends", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      // All members vote for (450 voting power = 100% quorum)
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address2
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address3
      );

      // Advance beyond voting duration
      simnet.mineEmptyBlocks(145);

      const { result } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail execution without quorum", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      // Only address1 votes (100 out of 450 = 22%, below 30% quorum)
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );

      simnet.mineEmptyBlocks(145);

      const { result } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(304)); // err-insufficient-votes
    });

    it("should fail execution if proposal didn't pass", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      // Majority votes against
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address2
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address3
      );

      simnet.mineEmptyBlocks(145);

      const { result } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(306)); // err-proposal-not-passed
    });

    it("should prevent double execution", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address2
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address3
      );

      simnet.mineEmptyBlocks(145);

      simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(305)); // err-already-executed
    });
  });

  // ========================
  // READ-ONLY FUNCTION TESTS
  // ========================

  describe("Read-Only Functions", () => {
    beforeEach(() => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(200)],
        deployer
      );
    });

    it("should get proposal results correctly", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address2
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal-results",
        [Cl.uint(1)],
        deployer
      );

      const results = (result.value as any).data;
      expect(results["for-votes"]).toEqual(Cl.uint(100));
      expect(results["against-votes"]).toEqual(Cl.uint(200));
      expect(results["total-votes"]).toEqual(Cl.uint(300));
    });

    it("should get member stats correctly", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-member-stats",
        [Cl.principal(address1)],
        deployer
      );

      const stats = (result.value as any).data;
      expect(stats["voting-power"]).toEqual(Cl.uint(100));
      expect(stats["proposals-created"]).toEqual(Cl.uint(1));
      expect(stats["votes-cast"]).toEqual(Cl.uint(1));
    });

    it("should check if voting is active", () => {
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      const { result: active } = simnet.callReadOnlyFn(
        "doaa",
        "is-voting-active",
        [Cl.uint(1)],
        deployer
      );
      expect(active).toBeOk(Cl.bool(true));

      simnet.mineEmptyBlocks(145);

      const { result: notActive } = simnet.callReadOnlyFn(
        "doaa",
        "is-voting-active",
        [Cl.uint(1)],
        deployer
      );
      expect(notActive).toBeOk(Cl.bool(false));
    });
  });

  // ========================
  // ADMIN FUNCTION TESTS
  // ========================

  describe("Admin Functions", () => {
    it("should allow owner to set voting duration", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "set-voting-duration",
        [Cl.uint(288)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject non-owner setting voting duration", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "set-voting-duration",
        [Cl.uint(288)],
        address1
      );
      expect(result).toBeErr(Cl.uint(300)); // err-unauthorized
    });

    it("should allow owner to set quorum percentage", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "set-quorum-percentage",
        [Cl.uint(50)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject invalid quorum percentage", () => {
      const { result } = simnet.callPublicFn(
        "doaa",
        "set-quorum-percentage",
        [Cl.uint(101)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(307)); // err-invalid-quorum
    });
  });

  // ========================
  // INTEGRATION TESTS
  // ========================

  describe("Integration Tests", () => {
    it("should handle complete proposal lifecycle", () => {
      // Setup DAO
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(200)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address3), Cl.uint(150)],
        deployer
      );

      // Create proposal
      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [
          Cl.stringAscii("Treasury Allocation"),
          Cl.stringAscii("Allocate 1000 STX to development fund")
        ],
        address1
      );

      // Members vote
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address2
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address3
      );

      // Check results
      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal-results",
        [Cl.uint(1)],
        deployer
      );

      const results = (result.value as any).data;
      expect(results["total-votes"]).toEqual(Cl.uint(450));
      expect(Number(results["for-votes"].value)).toBeGreaterThan(
        Number(results["against-votes"].value)
      );

      // Execute after voting ends
      simnet.mineEmptyBlocks(145);
      const { result: execResult } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(execResult).toBeOk(Cl.bool(true));
    });

    it("should handle tie vote correctly", () => {
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address1), Cl.uint(100)],
        deployer
      );
      simnet.callPublicFn(
        "doaa",
        "add-member",
        [Cl.principal(address2), Cl.uint(100)],
        deployer
      );

      simnet.callPublicFn(
        "doaa",
        "create-proposal",
        [Cl.stringAscii("Test"), Cl.stringAscii("Desc")],
        address1
      );

      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(true)],
        address1
      );
      simnet.callPublicFn(
        "doaa",
        "vote",
        [Cl.uint(1), Cl.bool(false)],
        address2
      );

      const { result } = simnet.callReadOnlyFn(
        "doaa",
        "get-proposal",
        [Cl.uint(1)],
        deployer
      );

      const proposal = (result.value as any).value.data;
      expect(proposal["for-votes"]).toEqual(Cl.uint(100));
      expect(proposal["against-votes"]).toEqual(Cl.uint(100));

      // Tie means proposal fails
      simnet.mineEmptyBlocks(145);
      const { result: execResult } = simnet.callPublicFn(
        "doaa",
        "execute-proposal",
        [Cl.uint(1)],
        deployer
      );
      expect(execResult).toBeErr(Cl.uint(306)); // err-proposal-not-passed
    });
  });
});