import { ethers } from "hardhat";

const MAX_SUPPLY = 10000;

async function deploy(): Promise<void> {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying contract with the account:", deployer.address);

  const PaloPunksFactory = await ethers.getContractFactory("PaloPunks");
  const deployed = await PaloPunksFactory.deploy(MAX_SUPPLY);

  await deployed.deployed();

  console.log("Palo Punks is deployed at:", deployed.address);
}

deploy()
  .then(() => process.exit(0))
  .catch((error: Error) => {
    console.error(error);
    process.exit(1);
  });
