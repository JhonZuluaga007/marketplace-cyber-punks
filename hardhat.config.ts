import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const projectId = process.env.INFURA_PROJECT_ID;
const privateKey = process.env.DEPLOYER_SIGNER_PRIVATE_KEY;
const apiKeyEtherScan = process.env.API_KEY_ETHER_SCAN;

const config: HardhatUserConfig = {
  solidity: "0.8.9",
  networks: {
    ...(projectId && privateKey
      ? {
          sepolia: {
            url: `https://sepolia.infura.io/v3/${projectId}`,
            accounts: [privateKey],
          },
        }
      : {}),
  },
  etherscan: {
    apiKey: apiKeyEtherScan,
  },
};

export default config;
