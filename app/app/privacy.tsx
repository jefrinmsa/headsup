// Privacy policy, in the app so it is readable offline and always matches the build.
import React from 'react'
import { Text, View } from 'react-native'
import { Icon, type IconName } from '@/components/icon'
import { Card, IconTile, Screen } from '@/components/ui'
import { color, space, type } from '@/constants/theme'

function Section({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <IconTile icon={icon} tone="accent" size={36} />
        <Text style={[type.headline, { flex: 1 }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </Card>
  )
}

const P = ({ children }: { children: React.ReactNode }) => (
  <Text style={[type.body, { color: color.ink2 }]}>{children}</Text>
)

export default function PrivacyScreen() {
  return (
    <Screen testID="privacy">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Icon name="lock" size={18} color={color.positive} filled />
        <Text style={[type.callout, { color: color.ink2, flex: 1 }]}>
          Short version: message text never leaves your phone.
        </Text>
      </View>
      <Section icon="visibility" title="What Heads Up reads">
        <P>
          With notification access on, Heads Up sees notifications from the supported chat apps that are switched on in
          its list. They start switched on, Messages (SMS) included, and you can switch any of them off. On the phone,
          it looks for Solana token addresses and $TICKERS in them. The message text is then dropped: it is never saved,
          logged, or sent anywhere.
        </P>
      </Section>
      <Section icon="smartphone" title="What is kept on your phone">
        <P>
          The token address or $TICKER, which app it came from, when, and whether a card was shown. A log of the
          app&apos;s network requests. Your watch list, the public facts of tokens you watch, and your settings.
          Activity shows the tokens and the requests.
        </P>
        <P>
          Clear data in Activity deletes the tokens, requests and watch list, and stops sharing your holdings. It keeps
          your chat app choices, so an app you switched off stays off. If backup is on for your phone, Android may
          include this data in your own Google backup.
        </P>
      </Section>
      <Section icon="north_east" title="What is sent, and to whom">
        <P>
          To look up facts, the token address or $TICKER goes to the Heads Up server, which asks CoinGecko. Nothing else
          about the message is sent. The server caches the facts for up to 1 hour and does not record who asked. Like
          any website, its host (Cloudflare) handles your IP address to deliver the request.
        </P>
        <P>
          Watch sends the token address, your wallet address and the signed note to the Heads Up server, which keeps a
          count per wallet address for up to 2 hours to limit abuse and adds its fee signature. The app then sends the
          note to Solana devnet. Notes on devnet are public, like everything on a blockchain.
        </P>
        <P>
          About once an hour, Android can run a check of up to 25 watched addresses. Larger lists rotate. Heads Up uses
          the same lookup as a card to tell you when liquidity, issuer powers, top holders or price change a lot.
        </P>
        <P>
          Only if you tap Verify my Seeker in Settings, your wallet signs a sign-in message (no transaction, no funds)
          and the Heads Up server reads your wallet&apos;s Seeker Genesis Token on Solana Mainnet through an RPC
          provider. If you hold one, the server keeps your public wallet address and that token&apos;s address for 7
          days to give you a higher Watch allowance.
        </P>
        <P>
          Show what I hold is off by default. When you turn it on and connect a wallet, mint lookups send your public
          address to the Heads Up server and CoinGecko. The server caches wallet balances for up to 10 minutes.
        </P>
        <P>
          With a wallet connected, the Heads Up server looks up its .skr name on Solana Mainnet from your public
          address, to show it beside the address. Exit sends the mint, amount, the token you receive (USDC or SKR) and
          public address to Jupiter through the Heads Up server. If you approve the swap in your wallet, Jupiter
          receives the signed transaction and can settle it on Solana Mainnet.
        </P>
      </Section>
      <Section icon="block" title="What is never done">
        <P>
          Heads Up has no accounts, ads or analytics. Your wallet keeps your private keys and asks before signing a
          swap.
        </P>
      </Section>
    </Screen>
  )
}
