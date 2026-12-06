# Tongs Browser Roadmap

Owner: Tongs Browser · Status: active · Updated: 2026-11-29

## Goal

A player can run a Foundry world from a phone without losing access to hover, modifiers, dragging or
sheets, and every ComeOnOverUno call the module makes is proven against the server before it ships.

## Tracker

Owner: Tongs Browser

- [ ] Run the COO route preflight guard in pull-request and main CI (TB-ROUTE-01)
- [ ] Make the COO route guard check the HTTP verb Tongs actually uses, not either verb (TB-ROUTE-02)
- [ ] Release an active gesture when the page becomes hidden, with a DOM test (TB-INPUT-01)
- [ ] Cover the phone exclusion zones in real-browser tests: chat, sidebar, sheets and text selection (TB-BROWSER-01)
- [ ] Verify the published module manifest and zip URLs after a release (TB-RELEASE-01)
- [ ] Refresh the README and manual-testing evidence for the current release and Foundry build (TB-DOC-01)
- [ ] Add a repeatable release-asset checker script with mocked tests (TB-RELEASE-02)
- [ ] Guard README manifest/download URLs against module.json (TB-DOC-02)
- [ ] Document `check:routes` in README development commands (TB-DOC-03)
- [ ] Guard module.json manifest and download fields as HTTPS same-repo release URLs (TB-RELEASE-03)
- [ ] Add release-asset checker command to README development docs (TB-DOC-04)
- [ ] Cover Foundry V2 application window selectors in exclusion-zone tests (TB-INPUT-02)
- [ ] Mention `check:release-assets` in the release checklist verification steps (TB-DOC-05)
- [ ] Cover legacy `.window-app` application selectors in exclusion-zone tests (TB-INPUT-03)
- [ ] Add releaseAssets tests for repo URL normalization edge cases (TB-RELEASE-04)
- [ ] Add `--help` usage to the release asset checker CLI (TB-RELEASE-05)
- [ ] Add a unit test locking exclusion-zone default selectors for application windows (TB-INPUT-04)
- [ ] Record release-asset checker command in scripts README/docs index (TB-DOC-06)
- [ ] Add DOM behavior tests excluding V2 `.application` and legacy `.window-app` elements (TB-INPUT-05)
- [ ] Add a smoke test for `check-release-assets --help` (TB-RELEASE-06)
- [ ] Document release-asset checker env overrides in scripts README (TB-DOC-07)
- [ ] Add DOM behavior tests for `.scrollable` and `.window-content` exclusion zones (TB-INPUT-06)
- [ ] Add DOM behavior tests for sidebar and chat-message exclusion selectors (TB-INPUT-07)
- [ ] Add DOM behavior tests for chat-scroll, select and option exclusion selectors (TB-INPUT-08)
- [ ] Cover repoFromPackage SSH GitHub URL normalization in releaseAssets tests (TB-RELEASE-09)
- [ ] Add DOM behavior test for descendants of data-tongs-browser ignore regions (TB-INPUT-09)
- [ ] Cover check-release-assets -h alias in CLI smoke test (TB-RELEASE-10)
- [ ] Add DOM behavior test for contenteditable false descendant inside excluded contenteditable (TB-INPUT-10)
- [ ] Cover release asset checker zip fetch failure reporting in releaseAssets tests (TB-RELEASE-11)
- [ ] Add DOM behavior test for text-node targets not being excluded (TB-INPUT-11)
- [ ] Cover release asset checker manifest fetch failure reporting in releaseAssets tests (TB-RELEASE-12)
- [ ] Cover checkReleaseAssets without sealed manifest text in releaseAssets tests (TB-RELEASE-13)
- [ ] Cover release asset checker versioned manifest fetch failure reporting in releaseAssets tests (TB-RELEASE-14)
- [ ] Cover release asset checker manifest body-missing failure reporting in releaseAssets tests (TB-RELEASE-15)
- [ ] Cover release asset checker versioned manifest body-missing failure reporting in releaseAssets tests (TB-RELEASE-16)
- [ ] Add DOM behavior test that data-tongs-browser values other than ignore are not excluded (TB-INPUT-12)
- [ ] Add DOM behavior test for .chat-log class exclusion selector (TB-INPUT-13)
- [ ] Add DOM behavior test for bare contenteditable attribute exclusion (TB-INPUT-14)
- [ ] Add DOM behavior test for contenteditable plaintext-only exclusion (TB-INPUT-15)
- [ ] Add DOM behavior test for native pointer opt-out attribute in ExclusionZones (TB-INPUT-16)
- [ ] Add DOM behavior test for native pointer opt-out descendants in ExclusionZones (TB-INPUT-17)
- [ ] Add DOM behavior test for text-node targets in needsNativePointerEvents (TB-INPUT-18)
- [ ] Cover repoFromPackage missing repository URL error in releaseAssets tests (TB-RELEASE-17)
- [ ] Cover repoFromPackage malformed GitHub repository URL errors in releaseAssets tests (TB-RELEASE-18)
- [ ] Cover invalid sealed manifest JSON reporting in releaseAssets tests (TB-RELEASE-19)
- [ ] Cover non-object sealed manifest JSON reporting in releaseAssets tests (TB-RELEASE-20)
- [ ] Cover invalid published manifest JSON reporting in releaseAssets tests (TB-RELEASE-21)
- [ ] Cover non-object published manifest JSON reporting in releaseAssets tests (TB-RELEASE-22)
- [ ] Cover missing published manifest field reporting in releaseAssets tests (TB-RELEASE-23)
- [ ] Cover repoFromPackage ssh://github.com URL normalization in releaseAssets tests (TB-RELEASE-24)
- [ ] Cover empty or non-string published manifest field reporting in releaseAssets tests (TB-RELEASE-25)
- [ ] Cover missing sealed manifest version field reporting in releaseAssets tests (TB-RELEASE-26)
- [ ] Cover empty or non-string sealed manifest version field reporting in releaseAssets tests (TB-RELEASE-27)
- [ ] Cover versioned manifest version mismatch reporting in releaseAssets tests (TB-RELEASE-28)
- [ ] Report version field as number in published manifest in releaseAssets tests (TB-RELEASE-33)
- [ ] Report missing version field in sealed manifest JSON in releaseAssets tests (TB-RELEASE-34)
- [ ] Cover repoFromPackage rejecting GitHub URLs with extra path segments in releaseAssets tests (TB-RELEASE-29)
- [ ] Allow repoFromPackage to parse GitHub repo names containing dots (TB-RELEASE-30)
- [ ] Cover repoFromPackage parsing git+https URLs without .git suffix in releaseAssets tests (TB-RELEASE-31)
- [ ] Cover non-string version field in published manifest reporting in releaseAssets tests (TB-RELEASE-32)
- [ ] Cover missing sealed manifest manifest/download field reporting in releaseAssets tests (TB-RELEASE-35)
- [ ] Cover sealed manifest manifest/download URL mismatch reporting in releaseAssets tests (TB-RELEASE-36)
- [ ] Cover empty or non-string sealed manifest manifest/download field reporting in releaseAssets tests (TB-RELEASE-37)
- [ ] Report fetch exceptions as release asset errors in releaseAssets tests (TB-RELEASE-38)
- [ ] Cover versioned manifest and versioned zip fetch exception reporting in releaseAssets tests (TB-RELEASE-39)
- [ ] Add DOM behavior tests for #chat-message, #sidebar and .sidebar-tab selectors (TB-INPUT-19)
- [ ] Add DOM behavior test for contenteditable="true" exclusion (TB-INPUT-20)
- [ ] Cover repoFromPackage parsing git:// GitHub URLs in releaseAssets tests (TB-RELEASE-43)
- [ ] Add DOM behavior tests for ExclusionZones.isOwnInterface (TB-INPUT-21)
- [ ] Add DOM behavior test that isExcluded treats undefined target as not excluded (TB-INPUT-22)
- [ ] Cover both release zip HTTP failures reporting in releaseAssets tests (TB-RELEASE-44)
- [ ] Add DOM behavior test that isExcluded returns false for document targets (TB-INPUT-23)
- [ ] Validate versioned manifest manifest/download fields match expected URLs in release asset checks (TB-RELEASE-45)
- [ ] Cover missing versioned manifest manifest/download field reporting in releaseAssets tests (TB-RELEASE-46)
- [ ] Cover all four release asset HTTP failures reporting in releaseAssets tests (TB-RELEASE-47)
- [ ] Add DOM behavior test that isOwnInterface returns true for the ignore element itself (TB-INPUT-24)
- [ ] Cover empty or non-string versioned manifest manifest/download field reporting in releaseAssets tests (TB-RELEASE-48)
- [ ] Cover repoFromPackage rejecting github shorthand repository strings in releaseAssets tests (TB-RELEASE-49)
- [ ] Cover both published manifest fetch exceptions reporting in releaseAssets tests (TB-RELEASE-50)
- [ ] Cover both release zip fetch exceptions reporting in releaseAssets tests (TB-RELEASE-51)
- [ ] Cover repoFromPackage rejecting GitHub repository URLs with a trailing slash in releaseAssets tests (TB-RELEASE-52)
- [ ] Reject GitHub repository URLs with query or fragment suffixes in repoFromPackage (TB-RELEASE-53)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for document targets (TB-INPUT-25)
- [ ] Add DOM behavior test that isOwnInterface returns false for data-tongs-browser values other than ignore (TB-INPUT-26)
- [ ] Add DOM behavior test that isOwnInterface returns false for text-node targets (TB-INPUT-27)
- [ ] Add DOM behavior test that data-tongs-native-pointer is not isExcluded by itself (TB-INPUT-28)
- [ ] Add DOM behavior test that isOwnInterface returns false for data-tongs-native-pointer elements (TB-INPUT-29)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for window targets (TB-INPUT-30)
- [ ] Add DOM behavior test that isExcluded returns false for window targets (TB-INPUT-31)
- [ ] Add DOM behavior test that isExcluded returns false for HTMLElement without data-tongs-browser attribute (TB-INPUT-32)
- [ ] Add DOM behavior test that isExcluded returns false for Element with only whitespace content (TB-INPUT-33)
- [ ] Add DOM behavior test that isExcluded returns false for disconnected Element (TB-INPUT-34)
- [ ] Cover repoFromPackage rejecting GitHub repository URLs with user@host format in releaseAssets tests (TB-RELEASE-54)
- [ ] Cover release asset checker body-missing field validation for versioned manifest in releaseAssets tests (TB-RELEASE-55)
- [ ] Add DOM behavior test that isOwnInterface returns false for Element with no matching CSS selector (TB-INPUT-35)
- [ ] Cover repoFromPackage rejecting GitHub repository URLs with port numbers in releaseAssets tests (TB-RELEASE-56)
- [ ] Cover release asset checker duplicate manifest fields in releaseAssets tests (TB-RELEASE-57)
- [ ] Cover repoFromPackage parsing git+ssh GitHub URLs in releaseAssets tests (TB-RELEASE-40)
- [ ] Cover repoFromPackage rejecting GitHub repository URLs with SSH protocol format (TB-RELEASE-58)
- [ ] Add DOM behavior test that isExcluded returns false for Element with display:none (TB-INPUT-36)
- [ ] Add DOM behavior test that isExcluded returns false for Element with visibility:hidden (TB-INPUT-37)
- [ ] Add DOM behavior test that isOwnInterface returns false for deeply nested excluded descendant (TB-INPUT-38)
- [ ] Cover repoFromPackage rejecting empty repository URL string in releaseAssets tests (TB-RELEASE-59)
- [ ] Cover repoFromPackage rejecting whitespace-only repository URL string in releaseAssets tests (TB-RELEASE-60)
- [ ] Reject manifest JSON arrays as non-object manifests in release asset checks (TB-RELEASE-61)
- [ ] Cover release asset checker rejecting array manifest JSON in releaseAssets tests (TB-RELEASE-62)
- [ ] Add DOM behavior test that isExcluded returns false for document targets (TB-INPUT-39)
- [ ] Add DOM behavior test that isOwnInterface returns false for comment node targets (TB-INPUT-40)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for comment node targets (TB-INPUT-41)
- [ ] Add DOM behavior test that isExcluded returns false for comment node targets (TB-INPUT-42)
- [ ] Add DOM behavior test that isExcluded returns true for contenteditable='' (empty attribute) (TB-INPUT-43)
- [ ] Add DOM behavior test that isExcluded returns true for contenteditable="true" (TB-INPUT-44)
- [ ] Add DOM behavior test that isExcluded returns false for contenteditable="false" on a plain element (TB-INPUT-45)
- [ ] Add DOM behavior test that isExcluded returns true for a nested descendant inside a contenteditable="true" region (TB-INPUT-46)
- [ ] Add DOM behavior test that needsNativePointerEvents returns true for a descendant inside a native-pointer region (TB-INPUT-47)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for module own-interface element without native-pointer marker (TB-INPUT-48)
- [ ] Add DOM behavior test that isExcluded returns true for a nested descendant inside a data-tongs-browser=ignore region (TB-INPUT-49)
- [ ] Add DOM behavior test that isOwnInterface returns false for document targets (TB-INPUT-50)
- [ ] Add DOM behavior test that isOwnInterface returns false for window targets (TB-INPUT-51)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for text node targets (TB-INPUT-52)
- [ ] Add DOM behavior test that isOwnInterface returns true for a nested descendant inside a data-tongs-browser=ignore region (TB-INPUT-53)
- [ ] Add DOM behavior test that a descendant inside an additional selector region is excluded (TB-INPUT-54)
- [ ] Add DOM behavior test that isExcluded treats data-tongs-browser="IGNORE" as not excluded (case-sensitive) (TB-INPUT-55)
- [ ] Add DOM behavior test that isOwnInterface treats data-tongs-browser="IGNORE" as not own interface (case-sensitive) (TB-INPUT-56)
- [ ] Add DOM behavior test that needsNativePointerEvents returns true when native-pointer attribute value is "false" (presence-based selector) (TB-INPUT-57)
- [ ] Add DOM behavior test that isExcluded returns false for a text node inside an excluded region (non-Element target) (TB-INPUT-58)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for a comment node inside a native-pointer region (non-Element target) (TB-INPUT-59)
- [ ] Add DOM behavior test that isOwnInterface returns false for a comment node inside an ignore region (non-Element target) (TB-INPUT-60)
- [ ] Add DOM behavior test that isExcluded returns false for a comment node inside an excluded region (non-Element target) (TB-INPUT-61)
- [ ] Add DOM behavior test that isOwnInterface returns false for a text node inside an ignore region (non-Element target) (TB-INPUT-62)
- [ ] Add DOM behavior test that getSelector includes additional selectors when provided (TB-INPUT-63)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for a text node inside a native-pointer region (non-Element target) (TB-INPUT-64)
- [ ] Add DOM behavior test that isExcluded returns false for a plain SVG element (TB-INPUT-65)
- [ ] Add DOM behavior test that isExcluded returns true for an SVG element inside an excluded region (TB-INPUT-66)
- [ ] Add DOM behavior test that isOwnInterface returns false for a plain SVG element (TB-INPUT-67)
- [ ] Add DOM behavior test that needsNativePointerEvents returns false for a plain SVG element (TB-INPUT-68)
- [ ] Add DOM behavior test that isOwnInterface returns false for Element with no matching CSS selector (TB-INPUT-35)
- [ ] Cover sealed manifest validation when latest manifest fetch fails in releaseAssets tests (TB-RELEASE-41)
- [ ] Cover both published manifest fetch failures reporting in releaseAssets tests (TB-RELEASE-42)

## Later

- Physical Android phone and tablet acceptance, including haptics and real touch latency. Needs Lewis.
- Foundry package-listing submission and later version entries. Needs Lewis and a Foundry account.
- Native Android shell, after the module has proved itself on physical hardware. See ADR 0002.

## Decisions

- 2026-08-30: ship the Foundry module before a native shell. The browser is the product surface today.
- 2026-11-08: COO route checks send preflights only. They write nothing and need no sign-in.
- 2026-11-25: Tongs Browser owns its Foundry module and COO endpoints, not the PathWars roadmap's PW-* items.
- 2026-11-25: a cold-booted emulator is useful evidence, but it is not physical-device acceptance.

## Notes

- [README](../README.md) describes the user-facing behaviour and development commands.
- [Manual testing](MANUAL-TESTING.md) records measured Foundry runs and the checks that still need hardware.
- [Release checklist](RELEASE-CHECKLIST.md) records the package-listing requirements and human-only steps.
- [Architecture decision records](adr/) explain why the pointer, gesture and release surfaces are shaped this way.
- `npm run check:routes` currently proves CORS preflight for 15 quoted COO paths. It is not yet part of CI.
