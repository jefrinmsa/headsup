import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  createSolanaTestnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

// Deployed Worker (P2). Debug builds may point at a local `wrangler dev` via EXPO_PUBLIC_WORKER_URL
// (http://10.0.2.2:8787 from the emulator). The CoinGecko key lives only in the Worker.
const DEFAULT_WORKER_URL = 'https://heads-up-worker.msajefrin1.workers.dev'

export class AppConfig {
  static identity: DappIdentity = { name: 'Heads Up', uri: 'https://headsup.app' }
  static workerUrl: string = process.env.EXPO_PUBLIC_WORKER_URL || DEFAULT_WORKER_URL
  static networks: SolanaCluster[] = [
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
    createSolanaTestnet({ url: 'https://api.testnet.solana.com' }),
  ]
}
