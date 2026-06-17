const { ethers } = require("hardhat")

const deploy = async () => {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying constract with the account: ", deployer.address);

  const MAX_SUPPLY = 10000;
  const PaloPunks = await ethers.getContractFactory("PaloPunks");
  const deployed = await PaloPunks.deploy(MAX_SUPPLY);

  console.log("Palo Punks is deployed at: ", deployed.address);
};

deploy()
  .then(() => process.exit(0))
  .catch((error) => {
    console.log(error);
    process.exit(1);
  });
