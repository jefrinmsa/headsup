// Expo config plugin (P5, CP5 5.7): store native libraries compressed in the APK.
// Uncompressed (the default) the arm64-v8a + x86_64 release APK was 82.6 MB, over the 60 MB budget.
// Compressed, one APK still serves both the emulator (x86_64) and Seeker (arm64-v8a); Android extracts
// the libraries at install time, which costs some extra storage on the phone.
const { withGradleProperties } = require('expo/config-plugins')

module.exports = function withCompressedNativeLibs(config) {
  return withGradleProperties(config, (c) => {
    const key = 'expo.useLegacyPackaging'
    const props = c.modResults.filter((p) => !(p.type === 'property' && p.key === key))
    props.push({ type: 'property', key, value: 'true' })
    c.modResults = props
    return c
  })
}
