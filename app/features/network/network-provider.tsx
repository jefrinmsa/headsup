import { createContext, ReactNode, useEffect, useMemo, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { SolanaCluster, SolanaClusterId } from '@wallet-ui/react-native-kit'

export interface NetworkProviderContextValue {
  chain: SolanaClusterId
  endpoint: string
  getExplorerUrl(path: string): string
  networks: SolanaCluster[]
  selectedNetwork: SolanaCluster
  setSelectedNetwork: (network: SolanaCluster) => void
}

export const NetworkProviderContext = createContext<NetworkProviderContextValue>({} as NetworkProviderContextValue)

export function NetworkProvider({
  networks,
  render,
}: {
  networks: SolanaCluster[]
  render: (value: NetworkProviderContextValue) => ReactNode
}) {
  const [selectedNetwork, setSelectedNetwork] = useState<SolanaCluster>(networks[0])
  useEffect(() => {
    let active = true
    AsyncStorage.getItem('headsup:cluster:v1')
      .then((id) => {
        const saved = networks.find((network) => network.id === id)
        if (active && saved) setSelectedNetwork(saved)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [networks])
  const value: NetworkProviderContextValue = useMemo(
    () => ({
      chain: selectedNetwork.id,
      endpoint: selectedNetwork.url,
      getExplorerUrl: (path: string) => `https://explorer.solana.com/${path}${getExplorerUrlParam(selectedNetwork)}`,
      networks: [...networks].sort((a, b) => a.label.localeCompare(b.label)),
      selectedNetwork,
      setSelectedNetwork: (network: SolanaCluster) => {
        setSelectedNetwork(network)
        void AsyncStorage.setItem('headsup:cluster:v1', network.id).catch(() => undefined)
      },
    }),
    [networks, selectedNetwork, setSelectedNetwork],
  )
  return <NetworkProviderContext.Provider value={value}>{render(value)}</NetworkProviderContext.Provider>
}

function getExplorerUrlParam(network: SolanaCluster): string {
  switch (network.id) {
    case 'solana:devnet':
      return `?cluster=devnet`
    case 'solana:testnet':
      return `?cluster=testnet`
    case 'solana:localnet':
      return `?cluster=custom&customUrl=${encodeURIComponent(network.url)}`
    default:
      return ''
  }
}
