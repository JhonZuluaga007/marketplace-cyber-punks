# PaloPunks NFT — Marketplace Cyber Punks

A fully on-chain generative NFT collection built with Solidity, Hardhat, and OpenZeppelin. Each PaloPunk is a unique avatar whose visual traits are deterministically derived from a keccak256 DNA hash, rendered via the [Avataaars](https://avataaars.io/) SVG API and encoded entirely on-chain as Base64 JSON metadata.

---

## Table of Contents

- [Overview](#overview)
- [Project Structure](#project-structure)
- [Smart Contracts](#smart-contracts)
  - [PaloPunks](#palopunks-contractssimplenftssol)
  - [PaloPunksDNA](#palopunksdna-contractspaloponksdnasol)
  - [Lock](#lock-contractslocksol)
- [Libraries & Dependencies](#libraries--dependencies)
- [Environment Setup](#environment-setup)
- [Available Commands](#available-commands)
- [Testing](#testing)
- [Deployment](#deployment)
- [Architecture Decisions](#architecture-decisions)
- [Known Limitations](#known-limitations)

---

## Overview

PaloPunks is an ERC-721 NFT collection where:

- Every token has a **unique DNA** generated from its `tokenId` and the minter's address using `keccak256`
- The DNA is decoded into **13 visual traits** (accessories, clothes, eyes, hair, mouth, skin, etc.)
- The full **metadata and image URL are constructed on-chain** — no IPFS, no centralized JSON server
- Minting costs **0.01 ETH** per token
- The contract owner earns **5% royalties** on secondary sales (ERC-2981)

---

## Project Structure

```
marketplace-cyber-punks/
├── contracts/
│   ├── PaloPunksDNA.sol      # DNA engine — trait arrays + hash-based selector
│   ├── SimpleNfts.sol        # Main ERC-721 contract (PaloPunks)
│   └── Lock.sol              # Hardhat boilerplate (time-locked ETH vault)
├── scripts/
│   └── deploy.ts             # Deployment script (TypeScript)
├── test/
│   ├── PaloPunks.ts          # 63 unit tests for the NFT contract
│   ├── PaloPunksDNA.ts       # 17 unit tests for the DNA logic
│   └── Lock.ts               # 9 unit tests for the Lock contract
├── typechain-types/          # Auto-generated contract types (git-ignored)
├── artifacts/                # Compiled contracts (git-ignored)
├── cache/                    # Hardhat compiler cache (git-ignored)
├── hardhat.config.ts         # Hardhat configuration
├── tsconfig.json             # TypeScript configuration
├── .env.example              # Required environment variables template
└── package.json
```

---

## Smart Contracts

### PaloPunks — `contracts/SimpleNfts.sol`

The main NFT contract. Inherits from four OpenZeppelin contracts:

```
PaloPunks
 ├── ERC721              — base NFT standard
 ├── ERC721Enumerable    — on-chain token enumeration (totalSupply, tokenByIndex)
 ├── ERC2981             — royalties standard (5% to deployer)
 ├── Ownable             — access control for admin functions
 └── PaloPunksDNA        — DNA generation and trait resolution
```

**State variables**

| Variable | Type | Description |
|----------|------|-------------|
| `_nextTokenId` | `uint256` (private) | Auto-incrementing token ID counter |
| `maxSupply` | `uint256 immutable` | Maximum number of tokens that can ever be minted |
| `MINT_PRICE` | `uint256 constant` | Fixed mint price: `0.01 ether` |
| `tokenDNA` | `mapping(uint256 => uint256)` | Stores the DNA for each token ID |

**Key functions**

| Function | Visibility | Description |
|----------|-----------|-------------|
| `mint()` | `public payable` | Mints one token; requires `msg.value >= MINT_PRICE` |
| `withdraw()` | `external onlyOwner` | Transfers the full contract ETH balance to the owner |
| `tokenURI(uint256)` | `public view` | Returns Base64-encoded JSON metadata for a given token |
| `imageByDNA(uint256)` | `public view` | Builds the Avataaars URL from a raw DNA value |
| `royaltyInfo(uint256, uint256)` | `public view` | Returns royalty receiver and amount per ERC-2981 |
| `supportsInterface(bytes4)` | `public view` | Returns `true` for ERC-721, ERC-721Enumerable, ERC-2981 |

**Mint flow**

```
User calls mint() with 0.01 ETH
  │
  ├─ Validates msg.value >= MINT_PRICE
  ├─ Validates current supply < maxSupply
  ├─ Generates DNA: keccak256(tokenId + minterAddress)
  ├─ Stores DNA in tokenDNA[tokenId]
  ├─ Increments _nextTokenId
  └─ Calls _safeMint(msg.sender, tokenId)
```

**Metadata flow (fully on-chain)**

```
tokenURI(tokenId)
  │
  ├─ Reads tokenDNA[tokenId]
  ├─ Calls imageByDNA(dna)
  │    └─ _baseURI() + "?" + _paramsURI(dna)
  │         └─ 13 trait getters → query string
  │              e.g. ?accessoriesType=Sunglasses&clotheColor=Blue01&...
  │
  └─ Base64 encodes JSON:
       {
         "name": "PaloPunk #0",
         "description": "Palo Punks are randomized Avataaars",
         "image": "https://avataaars.io/?accessoriesType=..."
       }
       → "data:application/json;base64,eyJuY..."
```

---

### PaloPunksDNA — `contracts/PaloPunksDNA.sol`

The trait engine. A standalone contract that `PaloPunks` inherits from.

**How DNA is generated**

```solidity
function deterministicPseudoRandomDNA(uint256 _tokenId, address _minter)
    public pure returns (uint256)
{
    uint256 combinedParams = _tokenId + uint160(_minter);
    bytes32 hashedParams = keccak256(abi.encodePacked(combinedParams));
    return uint256(hashedParams);
}
```

This produces a large 256-bit number. Different sections of it (in pairs of decimal digits) are used to select a trait from each array.

**How traits are extracted from DNA**

The contract reads 2-decimal-digit windows from the DNA number using modular arithmetic:

```
DNA (decimal):  ...4 7 | 8 3 | 2 9 | 0 6 | 1 5 | 9 2 | ...
                       ↑      ↑      ↑      ↑      ↑
              offset: 0     2     4     6     8    10
              trait: acc  cloth  type  eye  brow  hair
```

Each 2-digit value (0–99) is taken modulo the length of the trait array to pick an option.

**The 13 traits and their option counts**

| Trait | Getter | Options |
|-------|--------|---------|
| Accessories | `getAccessoriesType` | 7 |
| Clothes color | `getClotheColor` | 15 |
| Clothes type | `getClotheType` | 9 |
| Eye type | `getEyeType` | 12 |
| Eyebrow type | `getEyeBrowType` | 12 |
| Facial hair color | `getFacialHairColor` | 8 |
| Facial hair type | `getFacialHairType` | 6 |
| Hair color | `getHairColor` | 10 |
| Hat color | `getHatColor` | 15 |
| Graphic type | `getGraphicType` | 11 |
| Mouth type | `getMouthType` | 12 |
| Skin color | `getSkinColor` | 7 |
| Top / hair style | `getTopType` | 35 |

Total unique trait combinations: **7 × 15 × 9 × 12 × 12 × 8 × 6 × 10 × 15 × 11 × 12 × 7 × 35 ≈ 1.16 × 10¹²**

---

### Lock — `contracts/Lock.sol`

Default Hardhat boilerplate contract. A simple time-locked ETH vault:

- Accepts ETH on deployment
- The owner can withdraw only after a specified `unlockTime`
- Unrelated to the NFT project; kept for reference

---

## Libraries & Dependencies

### Runtime dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@openzeppelin/contracts` | `4.7.3` | Battle-tested ERC-721, ERC-721Enumerable, ERC-2981, Ownable implementations |
| `dotenv` | `16.0.2` | Loads `.env` variables (Infura project ID, private key, Etherscan API key) into `process.env` |

### Development dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `hardhat` | `2.11.1` | Ethereum development environment — compile, test, deploy, local node |
| `@nomicfoundation/hardhat-toolbox` | `1.0.2` | Bundled plugin: ethers.js, chai matchers, network helpers, TypeChain, gas reporter, coverage |
| `typescript` | `4.8.2` | Typed JavaScript superset — used for all scripts, tests, and config |
| `ts-node` | `10.9.1` | TypeScript execution for Node.js — lets Hardhat run `.ts` files directly |
| `ethers` | `5.7.0` | Ethereum library — contract interaction, signers, BigNumber, address utilities |
| `typechain` | `8.1.0` | Generates TypeScript types from ABI — enables typed contract calls in tests |
| `@typechain/hardhat` | `6.1.2` | Hardhat plugin that runs TypeChain automatically on compile |
| `@typechain/ethers-v5` | `10.1.0` | TypeChain target for ethers v5 — produces typed factories and contract instances |

### What `@nomicfoundation/hardhat-toolbox` includes

| Included plugin | What it provides |
|----------------|-----------------|
| `hardhat-ethers` | `ethers` object in Hardhat Runtime Environment |
| `hardhat-chai-matchers` | `.to.be.revertedWith()`, `.to.emit()`, `.to.changeEtherBalance()` |
| `hardhat-network-helpers` | `loadFixture`, `time.increaseTo()` for test setup |
| `hardhat-gas-reporter` | ETH/USD gas cost per function (enable with `GAS_REPORT=true`) |
| `solidity-coverage` | Line/branch coverage report for Solidity |

### OpenZeppelin contracts used

| Contract | Import path | Role |
|----------|------------|------|
| `ERC721` | `token/ERC721/ERC721.sol` | NFT base — ownership, transfer, approval |
| `ERC721Enumerable` | `token/ERC721/extensions/ERC721Enumerable.sol` | `totalSupply`, `tokenByIndex`, `tokenOfOwnerByIndex` |
| `ERC2981` | `token/common/ERC2981.sol` | Royalty standard — `royaltyInfo(tokenId, salePrice)` |
| `Ownable` | `access/Ownable.sol` | `onlyOwner` modifier, `transferOwnership` |
| `Base64` | `utils/Base64.sol` | Encodes bytes to Base64 string for on-chain metadata |
| `Strings` | `utils/Strings.sol` | `uint256.toString()` for token ID in JSON |

---

## Environment Setup

**1. Install dependencies**

```bash
npm install
```

**2. Create your `.env` file**

```bash
cp .env.example .env
```

Fill in the three required values:

```env
DEPLOYER_SIGNER_PRIVATE_KEY=0xYourPrivateKeyHere
INFURA_PROJECT_ID=YourInfuraProjectId
API_KEY_ETHER_SCAN=YourEtherscanApiKey
```

> The `.env` file is listed in `.gitignore` and will never be committed.

---

## Available Commands

```bash
# Compile contracts and generate TypeChain types
npx hardhat compile

# Run all 80 unit tests
npx hardhat test

# Run tests with gas cost report per function
GAS_REPORT=true npx hardhat test

# Generate Solidity coverage report
npx hardhat coverage

# Start a local Hardhat node (fork of your network)
npx hardhat node

# Deploy to the Sepolia testnet
npx hardhat run scripts/deploy.ts --network sepolia

# Verify contract on Etherscan
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS> <MAX_SUPPLY>
```

---

## Testing

The test suite is written in TypeScript using Mocha + Chai + Hardhat Network Helpers. TypeChain-generated types give full autocompletion on every contract method.

**80 tests across 3 files:**

```
test/
├── Lock.ts          9 tests   — deployment, withdrawals, events, transfers
├── PaloPunks.ts    63 tests   — 9 describe groups covering the full contract surface
└── PaloPunksDNA.ts 17 tests   — DNA determinism + all 13 trait getters
```

**PaloPunks test groups**

| Group | Tests | What is covered |
|-------|-------|----------------|
| Deployment | 7 | Initial state: maxSupply, owner, MINT_PRICE, totalSupply, name/symbol, royalty setup |
| supportsInterface | 5 | ERC-165, ERC-721, ERC-721Enumerable, ERC-2981, rejection of unknown interfaces |
| mint | 11 | Happy paths, payment validation, DNA assignment, token ID sequence, Transfer event, supply cap, ETH accumulation |
| tokenURI | 7 | Base64 format, valid JSON, correct name/description/image per token, revert for missing token |
| imageByDNA | 3 | Avataaars URL format, all 13 query parameters present, different DNA → different URL |
| withdraw | 5 | Owner withdrawal, full balance transfer, zero balance after withdraw, non-owner reverts |
| ERC721Enumerable | 5 | totalSupply, tokenByIndex, out-of-bounds revert, tokenOfOwnerByIndex, balanceOf |
| ERC2981 Royalties | 4 | Correct receiver, 5% calculation, proportional scaling, consistency across tokenIds |
| Ownable | 4 | Ownership transfer, non-owner blocked, new owner can withdraw, old owner cannot |

**Run tests**

```bash
npx hardhat test
```

Expected output:

```
  80 passing (4s)
```

**Key testing pattern**

All tests use a single `deployFixture` function with `loadFixture` from `@nomicfoundation/hardhat-network-helpers`. Additional state (like a minted token) is set up inline inside each test rather than in a second fixture. This avoids EVM snapshot invalidation, which occurs when multiple fixture functions with different state snapshots are mixed in the same file.

---

## Deployment

The deploy script (`scripts/deploy.ts`) deploys the `PaloPunks` contract to the configured network.

```typescript
// scripts/deploy.ts
const MAX_SUPPLY = 10000;
const PaloPunksFactory = await ethers.getContractFactory("PaloPunks");
const deployed = await PaloPunksFactory.deploy(MAX_SUPPLY);
await deployed.deployed();
```

**Steps to deploy to Sepolia:**

1. Fund your deployer wallet with Sepolia ETH (use a faucet)
2. Set your `.env` values
3. Run:

```bash
npx hardhat run scripts/deploy.ts --network sepolia
```

4. Verify on Etherscan:

```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS> 10000
```

---

## Architecture Decisions

**Why separate `PaloPunksDNA.sol`?**
Keeping the DNA and trait logic in its own contract makes it independently testable and keeps `PaloPunks` focused on ERC-721 mechanics. It can also be reused or extended by other contracts.

**Why `uint256 _nextTokenId` instead of `Counters`?**
`Counters.sol` was deprecated in OpenZeppelin v4.9 and removed in v5.0. A plain `uint256` is simpler, cheaper in gas, and the idiomatic pattern going forward.

**Why `immutable` on `maxSupply`?**
`immutable` values are inlined into the bytecode at deployment time. Reading them costs less gas than reading a regular `uint256` storage slot, and makes it clear that the supply cap is fixed forever.

**Why on-chain metadata instead of IPFS?**
The image URL and JSON are constructed entirely on-chain from the token's DNA. This means the metadata cannot be altered after mint and has no dependency on a pinning service. The only external dependency is the Avataaars API (`avataaars.io`), which renders the SVG avatar at read time.

**Why ERC-2981 royalties?**
ERC-2981 is the on-chain royalty standard recognized by OpenSea, Blur, Rarible, and other major marketplaces. Without it, the contract has no way to signal royalty preferences to marketplace smart contracts.

---

## Known Limitations

| Issue | Severity | Description |
|-------|----------|-------------|
| Predictable DNA | High | `deterministicPseudoRandomDNA` is deterministic — a bot can pre-calculate which DNA it will receive before minting. For production, replace with [Chainlink VRF](https://docs.chain.link/vrf). |
| External image dependency | Medium | The avatar image is rendered by `avataaars.io`. If the service goes offline, all images break. A fully on-chain SVG renderer would eliminate this. |
| OZ version | Low | OpenZeppelin `4.7.3` is several major versions behind the current `5.x`. Migration requires updating `_beforeTokenTransfer` → `_update` hook and removing `Counters`. |
| No `Ownable2Step` | Low | `Ownable` transfers ownership in a single transaction. `Ownable2Step` (available in OZ ≥ 4.9) requires the new owner to accept, preventing accidental transfers to wrong addresses. |
| `Lock.sol` | Cosmetic | The default Hardhat boilerplate contract is still present in `contracts/`. It should be removed before mainnet deployment. |
