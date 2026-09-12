import React, { useState } from 'react';
import {
  X,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  ChevronRight,
} from 'lucide-react';

export interface WalletConnectPromptProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected: () => void;
  doctorWalletAddress?: string;
  sessionCostUsdc?: string;
  networkName?: string;
}

interface WalletProviderItem {
  id: string;
  name: string;
  ecosystem: 'Algorand' | 'EVM / Base' | 'Universal';
  badgeColor: string;
  iconInitials: string;
  recommended?: boolean;
}

const SUPPORTED_WALLETS: WalletProviderItem[] = [
  {
    id: 'pera',
    name: 'Pera Algo Wallet',
    ecosystem: 'Algorand',
    badgeColor: 'bg-yellow-500/10 text-yellow-600 border-yellow-200',
    iconInitials: 'PW',
    recommended: true,
  },
  {
    id: 'defly',
    name: 'Defly Crypto Wallet',
    ecosystem: 'Algorand',
    badgeColor: 'bg-teal-500/10 text-teal-600 border-teal-200',
    iconInitials: 'DW',
  },
  {
    id: 'metamask',
    name: 'MetaMask',
    ecosystem: 'EVM / Base',
    badgeColor: 'bg-orange-500/10 text-orange-600 border-orange-200',
    iconInitials: 'MM',
  },
  {
    id: 'coinbase',
    name: 'Coinbase Wallet',
    ecosystem: 'EVM / Base',
    badgeColor: 'bg-blue-500/10 text-blue-600 border-blue-200',
    iconInitials: 'CW',
  },
  {
    id: 'rabby',
    name: 'Rabby Wallet',
    ecosystem: 'EVM / Base',
    badgeColor: 'bg-indigo-500/10 text-indigo-600 border-indigo-200',
    iconInitials: 'RB',
  },
  {
    id: 'phantom',
    name: 'Phantom Multi-Chain',
    ecosystem: 'Universal',
    badgeColor: 'bg-purple-500/10 text-purple-600 border-purple-200',
    iconInitials: 'PH',
  },
  {
    id: 'walletconnect',
    name: 'WalletConnect (300+ Wallets via QR)',
    ecosystem: 'Universal',
    badgeColor: 'bg-cyan-500/10 text-cyan-600 border-cyan-200',
    iconInitials: 'WC',
  },
];

export const WalletConnectPrompt: React.FC<WalletConnectPromptProps> = ({
  isOpen,
  onClose,
  onConnected,
  doctorWalletAddress = 'ALGO-DOC-7X9Q4M2Z8K1L5V0WYP3TR6EEXAMPLE',
  sessionCostUsdc = '2.00',
  networkName = 'Base Sepolia & Algorand Testnet',
}) => {
  const [selectedWalletId, setSelectedWalletId] = useState<string>('pera');
  const [isConnecting, setIsConnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyDoctorAddress = () => {
    navigator.clipboard.writeText(doctorWalletAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConnectWallet = (wallet: WalletProviderItem) => {
    setSelectedWalletId(wallet.id);
    setIsConnecting(true);
    setErrorMsg(null);

    // Simulated secure handshake with the selected protocol
    setTimeout(() => {
      setIsConnecting(false);
      onConnected();
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="bg-[#183935] text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Connect Patient Web3 Wallet</h2>
              <p className="text-xs text-emerald-100/70">One-time setup for micro-transfers</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          
          {/* Explanation Banner */}
          <div className="p-4 rounded-2xl bg-sky-50 border border-sky-100 text-sky-950 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-800">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              <span>How payments work</span>
            </div>
            <p className="text-xs leading-relaxed text-sky-900/90">
              Each session automatically transfers <span className="font-bold text-slate-900">${sessionCostUsdc} USDC</span> directly to your doctor on <span className="font-semibold">{networkName}</span>. No extra popups — it authorizes seamlessly when finishing a workout.
            </p>
          </div>

          {/* Doctor Destination Wallet */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Doctor's Receiving Wallet:
            </span>
            <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200">
              <span className="font-mono text-xs text-emerald-800 font-semibold truncate pr-2">
                {doctorWalletAddress}
              </span>
              <button
                type="button"
                onClick={copyDoctorAddress}
                className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 transition shrink-0"
                title="Copy Address"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {/* Wallet Selector List */}
          <div>
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Choose Wallet Provider
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {SUPPORTED_WALLETS.length} protocols available
              </span>
            </div>

            <div className="space-y-2">
              {SUPPORTED_WALLETS.map((w) => {
                const isSelected = selectedWalletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isConnecting}
                    onClick={() => handleConnectWallet(w)}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition group ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50/50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/80 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shadow-inner ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200'
                        }`}
                      >
                        {w.iconInitials}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-800">{w.name}</span>
                          {w.recommended && (
                            <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded-md">
                              Fastest
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] font-semibold border px-1.5 py-0.2 rounded-md ${w.badgeColor}`}>
                          {w.ecosystem}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isConnecting && isSelected ? (
                        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
                      ) : isSelected ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span>Need a wallet? Visit PeraAlgo.com or MetaMask.io</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-slate-700 hover:text-slate-900 transition"
          >
            Cancel
          </button>
        </div>

      </div>
    </div>
  );
};

export default WalletConnectPrompt;