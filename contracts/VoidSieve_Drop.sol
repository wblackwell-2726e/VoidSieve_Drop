pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract StealthAirdropShield is ZamaEthereumConfig {
    
    struct AirdropData {
        string airdropName;                    
        euint32 encryptedBehavior;        
        uint256 snapshotBlock;          
        uint256 airdropAmount;          
        string airdropDetails;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedBehavior; 
        bool isVerified; 
    }
    

    mapping(string => AirdropData) public airdropData;
    
    string[] public airdropIds;
    
    event AirdropCreated(string indexed airdropId, address indexed creator);
    event DecryptionVerified(string indexed airdropId, uint32 decryptedBehavior);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createAirdrop(
        string calldata airdropId,
        string calldata airdropName,
        externalEuint32 encryptedBehavior,
        bytes calldata inputProof,
        uint256 snapshotBlock,
        uint256 airdropAmount,
        string calldata airdropDetails
    ) external {
        require(bytes(airdropData[airdropId].airdropName).length == 0, "Airdrop data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedBehavior, inputProof)), "Invalid encrypted input");
        
        airdropData[airdropId] = AirdropData({
            airdropName: airdropName,
            encryptedBehavior: FHE.fromExternal(encryptedBehavior, inputProof),
            snapshotBlock: snapshotBlock,
            airdropAmount: airdropAmount,
            airdropDetails: airdropDetails,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedBehavior: 0,
            isVerified: false
        });
        
        FHE.allowThis(airdropData[airdropId].encryptedBehavior);
        
        FHE.makePubliclyDecryptable(airdropData[airdropId].encryptedBehavior);
        
        airdropIds.push(airdropId);
        
        emit AirdropCreated(airdropId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata airdropId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(airdropData[airdropId].airdropName).length > 0, "Airdrop data does not exist");
        require(!airdropData[airdropId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(airdropData[airdropId].encryptedBehavior);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        airdropData[airdropId].decryptedBehavior = decodedValue;
        airdropData[airdropId].isVerified = true;
        
        emit DecryptionVerified(airdropId, decodedValue);
    }
    
    function getEncryptedBehavior(string calldata airdropId) external view returns (euint32) {
        require(bytes(airdropData[airdropId].airdropName).length > 0, "Airdrop data does not exist");
        return airdropData[airdropId].encryptedBehavior;
    }
    
    function getAirdropData(string calldata airdropId) external view returns (
        string memory airdropName,
        uint256 snapshotBlock,
        uint256 airdropAmount,
        string memory airdropDetails,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedBehavior
    ) {
        require(bytes(airdropData[airdropId].airdropName).length > 0, "Airdrop data does not exist");
        AirdropData storage data = airdropData[airdropId];
        
        return (
            data.airdropName,
            data.snapshotBlock,
            data.airdropAmount,
            data.airdropDetails,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedBehavior
        );
    }
    
    function getAllAirdropIds() external view returns (string[] memory) {
        return airdropIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}