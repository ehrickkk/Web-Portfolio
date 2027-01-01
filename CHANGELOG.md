# Changelog

All notable changes to this project are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The new site will be released as version 2.0.0.

## [Unreleased]

### Step 2: hero

Added
- The hero with the suit, the chrome ID card on its strap, the name in steel pins, both lines and the menu (`src/scenes/hero`, `src/sections/Hero.tsx`). Light, sizes, colours and times are those of the approved preview.
- Shared 3D tools for the later sections: metal, cloth, studio light, EL mark (`src/scenes/shared`).
- One drawing loop that sleeps when nothing moves (`src/engine/loop.ts`), and the part that starts, pauses and removes scenes (`src/engine/useScene.ts`).
- A standing picture for browsers without 3D. It also takes over if the graphics fail, and the 3D gets one new try.
- A rough trial of the camera move to About. Step 3 finishes it.
- A speed display for tests on a real phone: add `?speed` to the address. It goes away in step 9.

Changed
- On phones, a finger that starts on the card can scroll the page up and down. Sideways swings the card. In the preview the page did not scroll there.
- On a slow computer, suit and name lose sharpness only while something moves. At rest they are always sharp. In the preview they could stay coarse.
- With reduced motion, the card hangs still at once when it is let go, and it fades together with the suit. In the preview it swung back, and disappeared in the middle of the change.
- In a very small window with very large text there is no room for the card. Then it is left out, and the words stay readable.

### Step 1: foundation of the new site

Added
- All texts as files in `content/`. They are checked when the site is built (`src/content/schema.ts`). A mistake stops the build and is named in plain words.
- Finished pages for every address, readable without JavaScript: `/`, `/projects` and `/projects/<name>`.
- A page for wrong addresses that answers with the status 404, new icons, web manifest and link picture.
- Own title, description, canonical address and link preview for every page.
- One scroll reader (`src/engine/scroll.ts`) that also brings visitors back to their old place and takes the keyboard along, and the interface that every 3D scene will follow (`src/engine/scene.ts`).
- Security headers in `vercel.json`. The Content-Security-Policy only reports until step 9.
- Tests in the engines of Chrome, Firefox and Safari, size limits, automatic checks on GitHub, weekly check of the packages (Dependabot, active after the launch).
- Node 24 is written down in `.nvmrc` and `package.json`.

Changed
- 13 packages with known weaknesses updated with `npm audit fix`, without forcing (`eslint` and `typescript-eslint` with their `minimatch`, `brace-expansion` and `semver`, `browserslist`, `baseline-browser-mapping`). All of them are tools for building. `npm audit` now finds 0.
- TypeScript checks strictly.

Removed
- The rule that sent every address to `index.html`.
- Theme switch, Montserrat and the old sections are not used any more. Their files are deleted in step 9.
