// @ts-check
// Your app in one file: name, ids, colors, fonts, themes and catalog.
// app.config.ts reads it in Node to build the native app, and the app reads it at runtime.
// Keep it plain data: no imports and no require(). It is CommonJS JavaScript with a JSDoc type
// so that Expo's config loader can read it on every supported Node version; your editor and
// `npm run typecheck` still check it against src/config/types.ts.

const name = 'Hello App Display Name';

/** @type {import('./src/config/types').MeditationConfig} */
const config = {
  app: {
    name,
    slug: 'helloworld',
    scheme: 'helloworld',
    version: '1.0.0',
    userInterfaceStyle: 'light',
  },
  ids: {
    ios: 'com.example.helloworld',
    android: 'com.example.helloworld',
  },
  storageNamespace: 'helloworld',
  colors: {
    primary: '#4f6d8a',
    primaryLight: '#7f9bb5',
    primaryDark: '#34495e',
    bg: '#e6ebf0',
    bgWarm: '#dde4ea',
    surface: '#f5f7f9',
    surfaceSunk: '#d4dce4',
    tabBarBg: 'rgba(245,247,249,0.86)',
    line: '#c9d3dc',
    lineSoft: '#d9e0e7',
    text: '#1c2630',
    textSec: '#45525f',
    textTer: '#59646e',
    success: '#5b8a72',
    warning: '#c9a14a',
    error: '#b5594f',
    locked: '#9aa8b5',
    scrim: '#141c24',
  },
  fonts: {
    serif: { family: 'Serif-Regular' },
    serifItalic: { family: 'Serif-Italic' },
    sans: {
      faces: {
        '400': { family: 'Sans-Regular' },
        '500': { family: 'Sans-Medium' },
        '600': { family: 'Sans-SemiBold' },
        '700': { family: 'Sans-Bold' },
      },
    },
  },
  covers: {
    calm: ['#c3d0dc', '#8fa4b8', '#4f6479'],
    focus: ['#b7c7d6', '#6f8aa3', '#2f4559'],
    sleep: ['#a9a8c9', '#6b6a98', '#2c2b4f'],
    breath: ['#bfd8d6', '#7fa8a6', '#3d6563'],
    body: ['#d3c4b6', '#a38d7a', '#5e4b3d'],
  },
  defaultCover: 'calm',
  themes: [
    { key: 'focus', label: 'Focus', cover: 'focus', aliases: ['concentration'] },
    { key: 'sleep', label: 'Sleep', cover: 'sleep', aliases: ['rest', 'evening'] },
    { key: 'breath', label: 'Breath', cover: 'breath', aliases: ['breathing', 'breathwork'] },
    { key: 'body', label: 'Body', cover: 'body', aliases: ['body-scan', 'bodyscan'] },
  ],
  icons: {
    app: './assets/icon.png',
    android: { foreground: './assets/adaptive-icon.png' },
  },
  splash: { image: './assets/splash.png', resizeMode: 'contain' },
  catalog: { url: null, name: 'sample', floor: 'standard' },
  library: { sequentialCourses: true },
  player: {
    // Lengths the meditation page offers past the recording's own; [] offers none.
    sessionMinutes: [5, 10, 15, 20, 30, 45, 60],
    // The bell after the last spoken part. Listeners switch it in Settings; enabled: false removes it.
    closingBell: { enabled: true, defaultOn: true },
  },
  health: {
    shareUsage: `${name} reads your mindful minutes so your practice shows up in the Health app.`,
    updateUsage: `${name} saves each finished session as mindful minutes in the Health app.`,
  },
};

module.exports = config;
