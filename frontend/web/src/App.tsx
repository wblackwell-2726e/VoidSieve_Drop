import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ShieldData {
  id: string;
  name: string;
  encryptedValue: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  encryptedValueHandle?: string;
}

interface StatsData {
  totalShields: number;
  verifiedCount: number;
  avgPublicValue: number;
  recentActivity: number;
  encryptedCount: number;
  decryptRate: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [shields, setShields] = useState<ShieldData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingShield, setCreatingShield] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newShieldData, setNewShieldData] = useState({ name: "", value: "", publicValue: "" });
  const [selectedShield, setSelectedShield] = useState<ShieldData | null>(null);
  const [decryptedData, setDecryptedData] = useState<{ value: number | null }>({ value: null });
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [activeView, setActiveView] = useState<"dashboard" | "shields" | "stats" | "feed" | "faq">("dashboard");
  const [feedItems, setFeedItems] = useState<any[]>([]);
  const [stats, setStats] = useState<StatsData>({ 
    totalShields: 0, 
    verifiedCount: 0, 
    avgPublicValue: 0, 
    recentActivity: 0,
    encryptedCount: 0,
    decryptRate: 0
  });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('FHEVM init error:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Load error:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    updateStats();
    generateFeed();
  }, [shields]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setShields([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const shieldsList: ShieldData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          shieldsList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: businessId,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Data load error:', e);
        }
      }
      
      setShields(shieldsList);
    } catch (e) {
      console.error('Blockchain load error:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Blockchain load failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setShields([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStats = () => {
    const totalShields = shields.length;
    const verifiedCount = shields.filter(s => s.isVerified).length;
    const avgPublicValue = shields.length > 0 
      ? shields.reduce((sum, s) => sum + s.publicValue1, 0) / shields.length 
      : 0;
    const recentActivity = shields.filter(s => 
      Date.now()/1000 - s.timestamp < 60 * 60 * 24
    ).length;
    const encryptedCount = shields.length;
    const decryptRate = shields.length > 0 ? (verifiedCount / shields.length) * 100 : 0;
    
    setStats({
      totalShields,
      verifiedCount,
      avgPublicValue,
      recentActivity,
      encryptedCount,
      decryptRate
    });
  };

  const generateFeed = () => {
    const items = [];
    if (shields.length > 0) {
      items.push({
        id: 1,
        type: 'shield',
        message: `New shield created: ${shields[0].name}`,
        time: 'Just now'
      });
    }
    items.push({
      id: 2,
      type: 'system',
      message: 'FHE network operating normally',
      time: '2 hours ago'
    });
    items.push({
      id: 3,
      type: 'update',
      message: 'Encryption protocol v2.1 deployed',
      time: '1 day ago'
    });
    setFeedItems(items);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createShield = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingShield(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Contract signer error");
      
      const value = parseInt(newShieldData.value) || 0;
      const businessId = `shield-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, value);
      
      const tx = await contract.createBusinessData(
        businessId,
        newShieldData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newShieldData.publicValue) || 0,
        0,
        "Stealth Shield Data"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Transaction confirming..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Shield created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewShieldData({ name: "", value: "", publicValue: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingShield(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      const isAvail = await contract.isAvailable();
      setTransactionStatus({ 
        visible: true, 
        status: "success", 
        message: isAvail ? "System available" : "System busy" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderDashboard = () => {
    return (
      <div className="dashboard-circles">
        <div className="center-circle">
          <div className="center-icon">🛡️</div>
          <h2>Stealth Airdrop Shield</h2>
          <p>Privacy-Preserving Sybil Filter</p>
          <button className="center-button" onClick={handleCheckAvailability}>
            Check System
          </button>
        </div>
        
        <div className="satellite satellite-1">
          <div className="satellite-icon">🔐</div>
          <h4>Encrypted Snapshot</h4>
          <div className="satellite-value">{stats.encryptedCount}</div>
        </div>
        
        <div className="satellite satellite-2">
          <div className="satellite-icon">👤</div>
          <h4>Verified Identities</h4>
          <div className="satellite-value">{stats.verifiedCount}</div>
        </div>
        
        <div className="satellite satellite-3">
          <div className="satellite-icon">⚡</div>
          <h4>Recent Activity</h4>
          <div className="satellite-value">{stats.recentActivity}</div>
        </div>
        
        <div className="satellite satellite-4">
          <div className="satellite-icon">📈</div>
          <h4>Decrypt Rate</h4>
          <div className="satellite-value">{stats.decryptRate.toFixed(1)}%</div>
        </div>
      </div>
    );
  };

  const renderStats = () => {
    return (
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">🛡️</div>
          <div className="stat-content">
            <h3>Total Shields</h3>
            <div className="stat-number">{stats.totalShields}</div>
            <div className="stat-trend">Active protection</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">🔐</div>
          <div className="stat-content">
            <h3>Encrypted Data</h3>
            <div className="stat-number">{stats.encryptedCount}</div>
            <div className="stat-trend">FHE encrypted</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">✅</div>
          <div className="stat-content">
            <h3>Verified Count</h3>
            <div className="stat-number">{stats.verifiedCount}</div>
            <div className="stat-trend">On-chain verified</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">📊</div>
          <div className="stat-content">
            <h3>Avg Public Value</h3>
            <div className="stat-number">{stats.avgPublicValue.toFixed(1)}</div>
            <div className="stat-trend">Mean value</div>
          </div>
        </div>
      </div>
    );
  };

  const renderFeed = () => {
    return (
      <div className="feed-list">
        {feedItems.map((item) => (
          <div className="feed-item" key={item.id}>
            <div className="feed-icon">{item.type === 'shield' ? '🛡️' : item.type === 'system' ? '⚡' : '📢'}</div>
            <div className="feed-content">
              <p>{item.message}</p>
              <span className="feed-time">{item.time}</span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderFAQ = () => {
    return (
      <div className="faq-list">
        <div className="faq-item">
          <h4>What is FHE?</h4>
          <p>Fully Homomorphic Encryption allows computations on encrypted data without decryption.</p>
        </div>
        <div className="faq-item">
          <h4>How does it prevent sybil attacks?</h4>
          <p>Encrypted behavior patterns are compared without accessing private data.</p>
        </div>
        <div className="faq-item">
          <h4>Is my data private?</h4>
          <p>Data remains encrypted throughout the verification process.</p>
        </div>
        <div className="faq-item">
          <h4>How to decrypt?</h4>
          <p>Use the verify button to decrypt and verify on-chain.</p>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="loading-icon">⚡</div>
      <p>Initializing Stealth Shield...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Stealth Shield</h1>
        </div>
        
        <nav className="nav-menu">
          <button 
            className={`nav-btn ${activeView === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveView("dashboard")}
          >
            Dashboard
          </button>
          <button 
            className={`nav-btn ${activeView === "shields" ? "active" : ""}`}
            onClick={() => setActiveView("shields")}
          >
            Shields
          </button>
          <button 
            className={`nav-btn ${activeView === "stats" ? "active" : ""}`}
            onClick={() => setActiveView("stats")}
          >
            Stats
          </button>
          <button 
            className={`nav-btn ${activeView === "feed" ? "active" : ""}`}
            onClick={() => setActiveView("feed")}
          >
            Feed
          </button>
          <button 
            className={`nav-btn ${activeView === "faq" ? "active" : ""}`}
            onClick={() => setActiveView("faq")}
          >
            FAQ
          </button>
        </nav>
        
        <div className="header-actions">
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "Initializing" : ""}
          >
            + New Shield
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to enable FHE encryption/decryption
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Required</h3>
              <p>Connect wallet for FHE operations:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Wallet</h4>
                    <p>Top right button</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE</h4>
                    <p>Automatic initialization</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start</h4>
                    <p>Create and decrypt shields</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <main className="main-content">
        {activeView === "dashboard" && (
          <div className="dashboard-view">
            {renderDashboard()}
            
            <div className="feature-cards">
              <div className="feature-card">
                <div className="feature-icon">🔍</div>
                <h3>Snapshot Comparison</h3>
                <p>Encrypted snapshot matching</p>
              </div>
              
              <div className="feature-card">
                <div className="feature-icon">👥</div>
                <h3>Sybil Detection</h3>
                <p>Homomorphic pattern recognition</p>
              </div>
              
              <div className="feature-card">
                <div className="feature-icon">🎫</div>
                <h3>Privacy Proofs</h3>
                <p>Private eligibility issuance</p>
              </div>
              
              <div className="feature-card">
                <div className="feature-icon">🎁</div>
                <h3>Anonymous Claims</h3>
                <p>Anonymous claiming interface</p>
              </div>
            </div>
          </div>
        )}
        
        {activeView === "shields" && (
          <div className="shields-view">
            <div className="view-header">
              <h2>Stealth Shields</h2>
              <div className="header-actions">
                <button 
                  onClick={loadData} 
                  className="refresh-btn" 
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            
            {!isConnected && (
              <div className="view-only-notice">
                <div className="notice-icon">👀</div>
                <div className="notice-content">
                  <h4>View Only</h4>
                  <p>Connect wallet for full interaction</p>
                </div>
              </div>
            )}
            
            <div className="shields-list">
              {shields.length === 0 ? (
                <div className="no-shields">
                  <p>No shields found</p>
                  <button 
                    className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                    onClick={handleCreateClick}
                    title={!isConnected ? "Connect wallet" : !isInitialized ? "Initializing" : ""}
                  >
                    {!isConnected ? "Connect to Start" : "Create First Shield"}
                  </button>
                </div>
              ) : shields.map((shield, index) => (
                <div 
                  className={`shield-item ${selectedShield?.id === shield.id ? "selected" : ""} ${shield.isVerified ? "verified" : ""}`} 
                  key={index}
                  onClick={() => setSelectedShield(shield)}
                >
                  <div className="shield-title">{shield.name}</div>
                  <div className="shield-meta">
                    <span>Public Value: {shield.publicValue1}</span>
                    <span>Created: {new Date(shield.timestamp * 1000).toLocaleDateString()}</span>
                  </div>
                  <div className="shield-status">
                    Status: {shield.isVerified ? "✅ Verified" : "🔓 Pending"}
                    {shield.isVerified && shield.decryptedValue && (
                      <span className="verified-value">Value: {shield.decryptedValue}</span>
                    )}
                  </div>
                  <div className="shield-creator">By: {shield.creator.substring(0, 6)}...{shield.creator.substring(38)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {activeView === "stats" && (
          <div className="stats-view">
            <h2>System Statistics</h2>
            {renderStats()}
            <div className="stats-chart">
              <h3>Activity Timeline</h3>
              <div className="chart-placeholder">
                <div className="chart-bar" style={{ height: '80%' }}></div>
                <div className="chart-bar" style={{ height: '60%' }}></div>
                <div className="chart-bar" style={{ height: '90%' }}></div>
                <div className="chart-bar" style={{ height: '70%' }}></div>
                <div className="chart-bar" style={{ height: '85%' }}></div>
              </div>
            </div>
          </div>
        )}
        
        {activeView === "feed" && (
          <div className="feed-view">
            <h2>Activity Feed</h2>
            {renderFeed()}
          </div>
        )}
        
        {activeView === "faq" && (
          <div className="faq-view">
            <h2>FAQ</h2>
            {renderFAQ()}
          </div>
        )}
      </main>
      
      {showCreateModal && (
        <ModalCreateShield 
          onSubmit={createShield} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingShield} 
          shieldData={newShieldData} 
          setShieldData={setNewShieldData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedShield && (
        <ShieldDetailModal 
          shield={selectedShield} 
          onClose={() => { 
            setSelectedShield(null); 
            setDecryptedData({ value: null }); 
          }} 
          decryptedData={decryptedData} 
          setDecryptedData={setDecryptedData} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedShield.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateShield: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  shieldData: any;
  setShieldData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, shieldData, setShieldData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'value') {
      const intValue = value.replace(/[^\d]/g, '');
      setShieldData({ ...shieldData, [name]: intValue });
    } else {
      setShieldData({ ...shieldData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-shield-modal">
        <div className="modal-header">
          <h2>New Stealth Shield</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Value encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Shield Name *</label>
            <input 
              type="text" 
              name="name" 
              value={shieldData.name} 
              onChange={handleChange} 
              placeholder="Enter shield name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Encrypted Value (Integer) *</label>
            <input 
              type="number" 
              name="value" 
              value={shieldData.value} 
              onChange={handleChange} 
              placeholder="Enter value..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted</div>
          </div>
          
          <div className="form-group">
            <label>Public Value (1-100) *</label>
            <input 
              type="number" 
              min="1" 
              max="100" 
              name="publicValue" 
              value={shieldData.publicValue} 
              onChange={handleChange} 
              placeholder="Enter public value..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !shieldData.name || !shieldData.value || !shieldData.publicValue} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Create Shield"}
          </button>
        </div>
      </div>
    </div>
  );
};

const ShieldDetailModal: React.FC<{
  shield: ShieldData;
  onClose: () => void;
  decryptedData: { value: number | null };
  setDecryptedData: (value: { value: number | null }) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ shield, onClose, decryptedData, setDecryptedData, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) return;
    if (!isFhevmInitialized) return;
    
    if (decryptedData.value !== null) { 
      setDecryptedData({ value: null }); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedData({ value: decrypted });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="shield-detail-modal">
        <div className="modal-header">
          <h2>Shield Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="shield-info">
            <div className="info-item">
              <span>Shield Name:</span>
              <strong>{shield.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{shield.creator.substring(0, 6)}...{shield.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Created:</span>
              <strong>{new Date(shield.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Value:</span>
              <strong>{shield.publicValue1}/100</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>FHE Encrypted Data</h3>
            
            <div className="data-row">
              <div className="data-label">Encrypted Value:</div>
              <div className="data-value">
                {shield.isVerified && shield.decryptedValue ? 
                  `${shield.decryptedValue} (Verified)` : 
                  decryptedData.value !== null ? 
                  `${decryptedData.value} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(shield.isVerified || decryptedData.value !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : shield.isVerified ? (
                    "✅ Verified"
                  ) : decryptedData.value !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Process</strong>
                <p>Data encrypted on-chain. Verify for decryption proof.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet required</p>
                )}
                {isConnected && !isFhevmInitialized && (
                  <p className="fhe-warning">⚠️ FHEVM initializing</p>
                )}
              </div>
            </div>
          </div>
          
          {(shield.isVerified || decryptedData.value !== null) && (
            <div className="analysis-section">
              <h3>Analysis Results</h3>
              <div className="analysis-grid">
                <div className="analysis-item">
                  <div className="analysis-label">Trust Score</div>
                  <div className="analysis-value">{(shield.publicValue1 + (shield.isVerified ? shield.decryptedValue! : decryptedData.value!)).toFixed(1)}</div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Anonymity</div>
                  <div className="analysis-value">High</div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Sybil Risk</div>
                  <div className="analysis-value">Low</div>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!shield.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;