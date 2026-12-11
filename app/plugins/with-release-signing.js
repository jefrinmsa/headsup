// Expo config plugin (P5): sign release builds with the Heads Up release key.
// The keystore and its passwords never enter the repo. Gradle reads them from ~/.gradle/gradle.properties
// (or $GRADLE_USER_HOME/gradle.properties): HEADSUP_STORE_FILE, HEADSUP_STORE_PASSWORD, HEADSUP_KEY_ALIAS,
// HEADSUP_KEY_PASSWORD. Without them a release build still works for people building from source, but it is
// signed with the debug key and Gradle prints a warning. The published APK is checked with apksigner (CP5).
const { withAppBuildGradle } = require('expo/config-plugins')

const MARKER = '// headsup: release signing'

const SIGNING_CONFIG = `
        ${MARKER}
        release {
            if (findProperty('HEADSUP_STORE_FILE')) {
                storeFile file(findProperty('HEADSUP_STORE_FILE'))
                storePassword findProperty('HEADSUP_STORE_PASSWORD')
                keyAlias findProperty('HEADSUP_KEY_ALIAS')
                keyPassword findProperty('HEADSUP_KEY_PASSWORD')
            }
        }`

const RELEASE_SIGNING = `if (findProperty('HEADSUP_STORE_FILE')) {
                signingConfig signingConfigs.release
            } else {
                logger.warn('HEADSUP_STORE_FILE is not set: this release build is signed with the DEBUG key.')
                signingConfig signingConfigs.debug
            }`

function patch(src) {
  if (src.includes(MARKER)) return src
  // 1. Add a release signing config after the debug one.
  const debugBlock = /(signingConfigs \{\s*debug \{[^}]*\})/
  if (!debugBlock.test(src)) throw new Error('with-release-signing: signingConfigs.debug not found in app/build.gradle')
  src = src.replace(debugBlock, `$1${SIGNING_CONFIG}`)
  // 2. Use it in the release build type (the template signs release with the debug key).
  const releaseUse = /(release \{\s*(?:\/\/[^\n]*\n\s*)*)signingConfig signingConfigs\.debug/
  if (!releaseUse.test(src))
    throw new Error('with-release-signing: release signingConfig not found in app/build.gradle')
  return src.replace(releaseUse, `$1${RELEASE_SIGNING}`)
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = patch(c.modResults.contents)
    return c
  })
}
module.exports.patch = patch
