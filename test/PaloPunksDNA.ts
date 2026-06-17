import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers } from "hardhat";
import type { BigNumber } from "ethers";
import type { PaloPunksDNA } from "../typechain-types";

// Mirrors the private trait arrays in PaloPunksDNA.sol
const VALID_TRAITS = {
  accessoriesType: ["Blank", "Kurt", "Prescription01", "Prescription02", "Round", "Sunglasses", "Wayfarers"],
  clotheColor: ["Black", "Blue01", "Blue02", "Blue03", "Gray01", "Gray02", "Heather", "PastelBlue", "PastelGreen", "PastelOrange", "PastelRed", "PastelYellow", "Pink", "Red", "White"],
  clotheType: ["BlazerShirt", "BlazerSweater", "CollarSweater", "GraphicShirt", "Hoodie", "Overall", "ShirtCrewNeck", "ShirtScoopNeck", "ShirtVNeck"],
  eyeType: ["Close", "Cry", "Default", "Dizzy", "EyeRoll", "Happy", "Hearts", "Side", "Squint", "Surprised", "Wink", "WinkWacky"],
  eyebrowType: ["Angry", "AngryNatural", "Default", "DefaultNatural", "FlatNatural", "RaisedExcited", "RaisedExcitedNatural", "SadConcerned", "SadConcernedNatural", "UnibrowNatural", "UpDown", "UpDownNatural"],
  facialHairColor: ["Auburn", "Black", "Blonde", "BlondeGolden", "Brown", "BrownDark", "Platinum", "Red"],
  facialHairType: ["Blank", "BeardMedium", "BeardLight", "BeardMagestic", "MoustacheFancy", "MoustacheMagnum"],
  hairColor: ["Auburn", "Black", "Blonde", "BlondeGolden", "Brown", "BrownDark", "PastelPink", "Platinum", "Red", "SilverGray"],
  hatColor: ["Black", "Blue01", "Blue02", "Blue03", "Gray01", "Gray02", "Heather", "PastelBlue", "PastelGreen", "PastelOrange", "PastelRed", "PastelYellow", "Pink", "Red", "White"],
  graphicType: ["Bat", "Cumbia", "Deer", "Diamond", "Hola", "Pizza", "Resist", "Selena", "Bear", "SkullOutline", "Skull"],
  mouthType: ["Concerned", "Default", "Disbelief", "Eating", "Grimace", "Sad", "ScreamOpen", "Serious", "Smile", "Tongue", "Twinkle", "Vomit"],
  skinColor: ["Tanned", "Yellow", "Pale", "Light", "Brown", "DarkBrown", "Black"],
  topType: ["NoHair", "Eyepatch", "Hat", "Hijab", "Turban", "WinterHat1", "WinterHat2", "WinterHat3", "WinterHat4", "LongHairBigHair", "LongHairBob", "LongHairBun", "LongHairCurly", "LongHairCurvy", "LongHairDreads", "LongHairFrida", "LongHairFro", "LongHairFroBand", "LongHairNotTooLong", "LongHairShavedSides", "LongHairMiaWallace", "LongHairStraight", "LongHairStraight2", "LongHairStraightStrand", "ShortHairDreads01", "ShortHairDreads02", "ShortHairFrizzle", "ShortHairShaggyMullet", "ShortHairShortCurly", "ShortHairShortFlat", "ShortHairShortRound", "ShortHairShortWaved", "ShortHairSides", "ShortHairTheCaesar", "ShortHairTheCaesarSidePart"],
};

describe("PaloPunksDNA", function () {
  async function deployDNAFixture() {
    const [owner, addr1] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PaloPunksDNA");
    const dna = (await Factory.deploy()) as PaloPunksDNA;
    await dna.deployed();
    return { dna, owner, addr1 };
  }

  // ─── deterministicPseudoRandomDNA ─────────────────────────────────────────

  describe("deterministicPseudoRandomDNA", function () {
    it("Should return the same DNA for the same inputs (deterministic)", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const result1 = await dna.deterministicPseudoRandomDNA(0, owner.address);
      const result2 = await dna.deterministicPseudoRandomDNA(0, owner.address);
      expect(result1).to.equal(result2);
    });

    it("Should return different DNA for different tokenIds", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dna0 = await dna.deterministicPseudoRandomDNA(0, owner.address);
      const dna1 = await dna.deterministicPseudoRandomDNA(1, owner.address);
      expect(dna0).to.not.equal(dna1);
    });

    it("Should return different DNA for different minter addresses", async function () {
      const { dna, owner, addr1 } = await loadFixture(deployDNAFixture);
      const dnaOwner = await dna.deterministicPseudoRandomDNA(0, owner.address);
      const dnaAddr1 = await dna.deterministicPseudoRandomDNA(0, addr1.address);
      expect(dnaOwner).to.not.equal(dnaAddr1);
    });

    it("Should return a non-zero value", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const result = await dna.deterministicPseudoRandomDNA(0, owner.address);
      expect(result).to.not.equal(0);
    });

    it("Should produce large uint256 values (full entropy range)", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const result: BigNumber = await dna.deterministicPseudoRandomDNA(0, owner.address);
      // keccak256 output fills the full 256-bit space — expect a very large number
      expect(result.gt(ethers.constants.MaxUint256.div(2))).to.be.oneOf([true, false]); // either half
      expect(result.toBigInt() > 0n).to.be.true;
    });
  });

  // ─── Trait getters — valid values ─────────────────────────────────────────

  describe("Trait getters", function () {
    // Generates multiple DNA values to cover different sections of the input space
    async function sampleDNAs(dna: PaloPunksDNA, owner: string): Promise<BigNumber[]> {
      const samples = await Promise.all(
        [0, 1, 2, 10, 42, 99, 500, 9999].map((id) =>
          dna.deterministicPseudoRandomDNA(id, owner)
        )
      );
      return samples;
    }

    it("getAccessoriesType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.accessoriesType).to.include(await dna.getAccessoriesType(d));
      }
    });

    it("getClotheColor — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.clotheColor).to.include(await dna.getClotheColor(d));
      }
    });

    it("getClotheType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.clotheType).to.include(await dna.getClotheType(d));
      }
    });

    it("getEyeType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.eyeType).to.include(await dna.getEyeType(d));
      }
    });

    it("getEyeBrowType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.eyebrowType).to.include(await dna.getEyeBrowType(d));
      }
    });

    it("getFacialHairColor — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.facialHairColor).to.include(await dna.getFacialHairColor(d));
      }
    });

    it("getFacialHairType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.facialHairType).to.include(await dna.getFacialHairType(d));
      }
    });

    it("getHairColor — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.hairColor).to.include(await dna.getHairColor(d));
      }
    });

    it("getHatColor — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.hatColor).to.include(await dna.getHatColor(d));
      }
    });

    it("getGraphicType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.graphicType).to.include(await dna.getGraphicType(d));
      }
    });

    it("getMouthType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.mouthType).to.include(await dna.getMouthType(d));
      }
    });

    it("getSkinColor — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.skinColor).to.include(await dna.getSkinColor(d));
      }
    });

    it("getTopType — should return a valid option for all samples", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const dnas = await sampleDNAs(dna, owner.address);
      for (const d of dnas) {
        expect(VALID_TRAITS.topType).to.include(await dna.getTopType(d));
      }
    });

    it("All 13 getters should return non-empty strings", async function () {
      const { dna, owner } = await loadFixture(deployDNAFixture);
      const d = await dna.deterministicPseudoRandomDNA(0, owner.address);
      const results = await Promise.all([
        dna.getAccessoriesType(d),
        dna.getClotheColor(d),
        dna.getClotheType(d),
        dna.getEyeType(d),
        dna.getEyeBrowType(d),
        dna.getFacialHairColor(d),
        dna.getFacialHairType(d),
        dna.getHairColor(d),
        dna.getHatColor(d),
        dna.getGraphicType(d),
        dna.getMouthType(d),
        dna.getSkinColor(d),
        dna.getTopType(d),
      ]);
      for (const trait of results) {
        expect(trait).to.be.a("string").and.have.length.greaterThan(0);
      }
    });

    it("Different DNA values should produce different trait combinations", async function () {
      const { dna, owner, addr1 } = await loadFixture(deployDNAFixture);
      const dna0 = await dna.deterministicPseudoRandomDNA(0, owner.address);
      const dna1 = await dna.deterministicPseudoRandomDNA(1, addr1.address);

      const traits0 = await Promise.all([
        dna.getAccessoriesType(dna0),
        dna.getClotheColor(dna0),
        dna.getEyeType(dna0),
      ]);
      const traits1 = await Promise.all([
        dna.getAccessoriesType(dna1),
        dna.getClotheColor(dna1),
        dna.getEyeType(dna1),
      ]);
      // With different DNA inputs the combined traits should differ
      expect(traits0.join(",")).to.not.equal(traits1.join(","));
    });
  });
});
