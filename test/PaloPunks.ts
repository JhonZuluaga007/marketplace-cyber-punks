import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers } from "hardhat";
import type { PaloPunks } from "../typechain-types";

const MAX_SUPPLY = 5;
const MINT_PRICE = ethers.utils.parseEther("0.01");

function decodeTokenURI(uri: string): { name: string; description: string; image: string } {
  const base64 = uri.replace("data:application/json;base64,", "");
  return JSON.parse(Buffer.from(base64, "base64").toString("utf-8"));
}

describe("PaloPunks", function () {
  async function deployFixture() {
    const [owner, minter, buyer, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PaloPunks");
    const contract = (await Factory.deploy(MAX_SUPPLY)) as PaloPunks;
    await contract.deployed();
    return { contract, owner, minter, buyer, other };
  }

  // ─── Deployment ────────────────────────────────────────────────────────────

  describe("Deployment", function () {
    it("Should set the correct maxSupply", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.maxSupply()).to.equal(MAX_SUPPLY);
    });

    it("Should set the deployer as owner", async function () {
      const { contract, owner } = await loadFixture(deployFixture);
      expect(await contract.owner()).to.equal(owner.address);
    });

    it("Should set the correct MINT_PRICE", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.MINT_PRICE()).to.equal(MINT_PRICE);
    });

    it("Should start with zero total supply", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.totalSupply()).to.equal(0);
    });

    it("Should have name PaloPunks and symbol PLPKS", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.name()).to.equal("PaloPunks");
      expect(await contract.symbol()).to.equal("PLPKS");
    });

    it("Should set royalty receiver as the deployer", async function () {
      const { contract, owner } = await loadFixture(deployFixture);
      const [receiver] = await contract.royaltyInfo(0, MINT_PRICE);
      expect(receiver).to.equal(owner.address);
    });

    it("Should set default royalty to 5%", async function () {
      const { contract } = await loadFixture(deployFixture);
      const salePrice = ethers.utils.parseEther("1");
      const [, royaltyAmount] = await contract.royaltyInfo(0, salePrice);
      expect(royaltyAmount).to.equal(ethers.utils.parseEther("0.05"));
    });
  });

  // ─── supportsInterface ─────────────────────────────────────────────────────

  describe("supportsInterface", function () {
    it("Should support ERC165 (0x01ffc9a7)", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.supportsInterface("0x01ffc9a7")).to.be.true;
    });

    it("Should support ERC721 (0x80ac58cd)", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.supportsInterface("0x80ac58cd")).to.be.true;
    });

    it("Should support ERC721Enumerable (0x780e9d63)", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.supportsInterface("0x780e9d63")).to.be.true;
    });

    it("Should support ERC2981 royalties (0x2a55205a)", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.supportsInterface("0x2a55205a")).to.be.true;
    });

    it("Should NOT support a random interface", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.supportsInterface("0xdeadbeef")).to.be.false;
    });
  });

  // ─── Mint ──────────────────────────────────────────────────────────────────

  describe("mint", function () {
    it("Should mint successfully with exact payment", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.totalSupply()).to.equal(1);
      expect(await contract.ownerOf(0)).to.equal(minter.address);
    });

    it("Should mint successfully with overpayment", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE.mul(3) });
      expect(await contract.totalSupply()).to.equal(1);
    });

    it("Should revert when payment is below MINT_PRICE", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await expect(
        contract.connect(minter).mint({ value: MINT_PRICE.sub(1) })
      ).to.be.revertedWith("Insufficient payment");
    });

    it("Should revert when payment is zero", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await expect(
        contract.connect(minter).mint({ value: 0 })
      ).to.be.revertedWith("Insufficient payment");
    });

    it("Should assign tokenDNA on mint", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.tokenDNA(0)).to.not.equal(0);
    });

    it("Should assign different DNA to different tokens", async function () {
      const { contract, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      expect(await contract.tokenDNA(0)).to.not.equal(await contract.tokenDNA(1));
    });

    it("Should assign sequential token IDs starting from 0", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.ownerOf(0)).to.equal(minter.address);
      expect(await contract.ownerOf(1)).to.equal(minter.address);
      expect(await contract.ownerOf(2)).to.equal(minter.address);
    });

    it("Should emit a Transfer event from address(0) to minter", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await expect(contract.connect(minter).mint({ value: MINT_PRICE }))
        .to.emit(contract, "Transfer")
        .withArgs(ethers.constants.AddressZero, minter.address, 0);
    });

    it("Should revert when max supply is reached", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      for (let i = 0; i < MAX_SUPPLY; i++) {
        await contract.connect(minter).mint({ value: MINT_PRICE });
      }
      await expect(
        contract.connect(minter).mint({ value: MINT_PRICE })
      ).to.be.revertedWith("There are no PaloPunks left :(");
    });

    it("Should accumulate ETH in the contract balance", async function () {
      const { contract, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      expect(await ethers.provider.getBalance(contract.address)).to.equal(
        MINT_PRICE.mul(2)
      );
    });

    it("Should allow the owner to mint", async function () {
      const { contract, owner } = await loadFixture(deployFixture);
      await contract.connect(owner).mint({ value: MINT_PRICE });
      expect(await contract.ownerOf(0)).to.equal(owner.address);
    });
  });

  // ─── tokenURI ──────────────────────────────────────────────────────────────

  describe("tokenURI", function () {
    it("Should return a data:application/json;base64 URI", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.tokenURI(0)).to.match(/^data:application\/json;base64,/);
    });

    it("Should decode to valid JSON", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      const uri = await contract.tokenURI(0);
      expect(() => decodeTokenURI(uri)).to.not.throw();
    });

    it("Should contain the correct token name for each token", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(decodeTokenURI(await contract.tokenURI(0)).name).to.equal("PaloPunk #0");
      expect(decodeTokenURI(await contract.tokenURI(1)).name).to.equal("PaloPunk #1");
    });

    it("Should contain the correct description", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      const meta = decodeTokenURI(await contract.tokenURI(0));
      expect(meta.description).to.equal("Palo Punks are randomized Avataaars");
    });

    it("Should contain an avataaars.io image URL", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      const meta = decodeTokenURI(await contract.tokenURI(0));
      expect(meta.image).to.match(/^https:\/\/avataaars\.io\/\?/);
    });

    it("Should revert for a token that does not exist", async function () {
      const { contract } = await loadFixture(deployFixture);
      await expect(contract.tokenURI(0)).to.be.revertedWith(
        "ERC721Metadata: URI query for nonexistent token"
      );
    });

    it("Should produce different URIs for tokens minted by different accounts", async function () {
      const { contract, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      expect(await contract.tokenURI(0)).to.not.equal(await contract.tokenURI(1));
    });
  });

  // ─── imageByDNA ────────────────────────────────────────────────────────────

  describe("imageByDNA", function () {
    it("Should return a URL starting with the avataaars.io base", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      const dna = await contract.tokenDNA(0);
      expect(await contract.imageByDNA(dna)).to.match(/^https:\/\/avataaars\.io\/\?/);
    });

    it("Should include all 13 trait query parameters", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      const dna = await contract.tokenDNA(0);
      const image = await contract.imageByDNA(dna);
      const params = [
        "accessoriesType=", "clotheColor=", "clotheType=",
        "eyeType=", "eyebrowType=", "facialHairColor=",
        "facialHairType=", "hairColor=", "hatColor=",
        "graphicType=", "mouthType=", "skinColor=", "topType=",
      ];
      for (const param of params) {
        expect(image, `Expected param "${param}" in URL`).to.include(param);
      }
    });

    it("Should produce different URLs for different DNA values", async function () {
      const { contract, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      const dna0 = await contract.tokenDNA(0);
      const dna1 = await contract.tokenDNA(1);
      expect(await contract.imageByDNA(dna0)).to.not.equal(
        await contract.imageByDNA(dna1)
      );
    });
  });

  // ─── withdraw ──────────────────────────────────────────────────────────────

  describe("withdraw", function () {
    it("Should allow the owner to withdraw", async function () {
      const { contract, owner, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await expect(contract.connect(owner).withdraw()).to.changeEtherBalance(
        owner,
        MINT_PRICE
      );
    });

    it("Should transfer the full contract balance to the owner", async function () {
      const { contract, owner, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      await expect(contract.connect(owner).withdraw()).to.changeEtherBalances(
        [owner, contract],
        [MINT_PRICE.mul(2), MINT_PRICE.mul(2).mul(-1)]
      );
    });

    it("Should leave zero balance in the contract after withdraw", async function () {
      const { contract, owner, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(owner).withdraw();
      expect(await ethers.provider.getBalance(contract.address)).to.equal(0);
    });

    it("Should revert when called by a non-owner", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await expect(contract.connect(minter).withdraw()).to.be.revertedWith(
        "Ownable: caller is not the owner"
      );
    });

    it("Should revert when called by a random third party", async function () {
      const { contract, minter, other } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await expect(contract.connect(other).withdraw()).to.be.revertedWith(
        "Ownable: caller is not the owner"
      );
    });
  });

  // ─── ERC721Enumerable ──────────────────────────────────────────────────────

  describe("ERC721Enumerable", function () {
    it("Should return correct totalSupply after multiple mints", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      expect(await contract.totalSupply()).to.equal(0);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.totalSupply()).to.equal(1);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.totalSupply()).to.equal(2);
    });

    it("Should return the correct token by index", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.tokenByIndex(0)).to.equal(0);
      expect(await contract.tokenByIndex(1)).to.equal(1);
    });

    it("Should revert tokenByIndex when index is out of bounds", async function () {
      const { contract } = await loadFixture(deployFixture);
      await expect(contract.tokenByIndex(0)).to.be.revertedWith(
        "ERC721Enumerable: global index out of bounds"
      );
    });

    it("Should return correct token of owner by index", async function () {
      const { contract, minter } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      expect(await contract.tokenOfOwnerByIndex(minter.address, 0)).to.equal(0);
      expect(await contract.tokenOfOwnerByIndex(minter.address, 1)).to.equal(1);
    });

    it("Should return correct balanceOf after mints", async function () {
      const { contract, minter, buyer } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(buyer).mint({ value: MINT_PRICE });
      expect(await contract.balanceOf(minter.address)).to.equal(2);
      expect(await contract.balanceOf(buyer.address)).to.equal(1);
    });
  });

  // ─── ERC2981 Royalties ─────────────────────────────────────────────────────

  describe("ERC2981 Royalties", function () {
    it("Should return the owner as royalty receiver", async function () {
      const { contract, owner } = await loadFixture(deployFixture);
      const [receiver] = await contract.royaltyInfo(0, ethers.utils.parseEther("1"));
      expect(receiver).to.equal(owner.address);
    });

    it("Should return 5% of sale price as royalty amount", async function () {
      const { contract } = await loadFixture(deployFixture);
      const salePrice = ethers.utils.parseEther("1");
      const [, royaltyAmount] = await contract.royaltyInfo(0, salePrice);
      expect(royaltyAmount).to.equal(ethers.utils.parseEther("0.05"));
    });

    it("Should scale royalty proportionally to any sale price", async function () {
      const { contract } = await loadFixture(deployFixture);
      const salePrice = ethers.utils.parseEther("10");
      const [, royaltyAmount] = await contract.royaltyInfo(0, salePrice);
      expect(royaltyAmount).to.equal(ethers.utils.parseEther("0.5"));
    });

    it("Should return the same royalty info regardless of tokenId", async function () {
      const { contract } = await loadFixture(deployFixture);
      const salePrice = ethers.utils.parseEther("1");
      const [receiver0, amount0] = await contract.royaltyInfo(0, salePrice);
      const [receiver1, amount1] = await contract.royaltyInfo(99, salePrice);
      expect(receiver0).to.equal(receiver1);
      expect(amount0).to.equal(amount1);
    });
  });

  // ─── Ownable ───────────────────────────────────────────────────────────────

  describe("Ownable", function () {
    it("Should allow the owner to transfer ownership", async function () {
      const { contract, owner, other } = await loadFixture(deployFixture);
      await contract.connect(owner).transferOwnership(other.address);
      expect(await contract.owner()).to.equal(other.address);
    });

    it("Should revert when a non-owner tries to transfer ownership", async function () {
      const { contract, minter, other } = await loadFixture(deployFixture);
      await expect(
        contract.connect(minter).transferOwnership(other.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("New owner should be able to withdraw after ownership transfer", async function () {
      const { contract, owner, minter, other } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(owner).transferOwnership(other.address);
      await expect(contract.connect(other).withdraw()).to.changeEtherBalance(
        other,
        MINT_PRICE
      );
    });

    it("Previous owner should NOT be able to withdraw after transfer", async function () {
      const { contract, owner, minter, other } = await loadFixture(deployFixture);
      await contract.connect(minter).mint({ value: MINT_PRICE });
      await contract.connect(owner).transferOwnership(other.address);
      await expect(contract.connect(owner).withdraw()).to.be.revertedWith(
        "Ownable: caller is not the owner"
      );
    });
  });
});
