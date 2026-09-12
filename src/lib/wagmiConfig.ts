import { createConfig, http } from 'wagmi';

export const PLATFORM_WALLET_ADDRESS =
  (import.meta.env.VITE_PLATFORM_WALLET_ADDRESS as string) ||
  '0x0000000000000000000000000000000000000001';

// USDC contract on Base Sepolia
export const USDC_ADDRESS_BASE_SEPOLIA =
  '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

// Per-session fee in USDC (2.00 USDC = 2_000_000 in 6-decimal units)
export const SESSION_FEE_USDC_MICRO = 2_000_000n;
export const SESSION_FEE_DISPLAY = '$2.00 USDC';

// Platform commission (15%)
export const COMMISSION_BPS = 1500;

// Explicit Base Sepolia definition to prevent undefined chain imports
export const baseSepoliaChain = {
  id: 84532,
  name: 'Base Sepolia',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://sepolia.base.org'] },
    public: { http: ['https://sepolia.base.org'] },
  },
  blockExplorers: {
    default: { name: 'Basescan', url: 'https://sepolia.basescan.org' },
  },
  testnet: true,
} as const;

export const wagmiConfig = createConfig({
  chains: [baseSepoliaChain],
  transports: {
    [baseSepoliaChain.id]: http(),
  },
  ssr: false,
});