// Privacy policy, in the app so it is readable offline and always matches the build.
import React from 'react'
import { ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Section, ui } from '@/components/ui'

const P = ({ children }: { children: React.ReactNode }) => <Text style={ui.body}>{children}</Text>

export default function PrivacyScreen() {
  return (
    <SafeAreaView style={ui.screen} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={ui.scroll} testID="privacy">
        <Section title="What Heads Up reads">
          <P>
            With notification access on, Heads Up sees notifications from the chat apps you switch on. On the phone, it
            looks for Solana token addresses and $TICKERS in them. The message text is then dropped: it is never saved,
            logged, or sent anywhere.
          </P>
        </Section>
        <Section title="What is kept on your phone">
          <P>
            The token address or $TICKER, which app it came from, when, and whether a card was shown. A log of the
            app&apos;s network requests. Your watch list and settings. Activity shows all of it; Clear data deletes it.
          </P>
        </Section>
        <Section title="What is sent, and to whom">
          <P>
            To look up facts, the token address or $TICKER goes to the Heads Up server, which asks CoinGecko. Nothing
            else about the message is sent. The server caches the facts for up to 1 hour and does not record who asked.
            Like any website, its host (Cloudflare) handles your IP address to deliver the request.
          </P>
          <P>
            Watch sends the token address, your wallet address and the signed note to the Heads Up server, which keeps a
            count per wallet address for up to 2 hours to limit abuse, and sends the note to Solana devnet. Notes on
            devnet are public, like everything on a blockchain.
          </P>
          <P>
            Show what I hold is off by default. When you turn it on and connect a wallet, mint lookups send your public
            address to the Heads Up server and CoinGecko. The server caches wallet balances for up to 10 minutes.
          </P>
          <P>
            Exit sends the mint, amount and public address to Jupiter through the Heads Up server. If you approve the
            swap in your wallet, Jupiter receives the signed transaction and can settle it on Solana Mainnet.
          </P>
        </Section>
        <Section title="What is never done">
          <P>
            Heads Up has no accounts, ads or analytics. Your wallet keeps your private keys and asks before signing a
            swap.
          </P>
        </Section>
      </ScrollView>
    </SafeAreaView>
  )
}
