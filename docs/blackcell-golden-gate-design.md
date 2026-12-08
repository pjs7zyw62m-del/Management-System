# BLACKCELL WebOS — Golden Gate engineering specification

Status: development branch only; not approved for production. Baseline: main at ad7b9647d8f9be46d68bcca52b70abb069cd7193.

## Research basis (8 December 2026)
- Apple macOS 27: https://www.apple.com/os/macos/
- Apple release notes: https://support.apple.com/en-us/127257
- macOS design guidelines: https://developer.apple.com/design/human-interface-guidelines/designing-for-macos/
- Materials: https://developer.apple.com/design/human-interface-guidelines/materials
- Toolbars: https://developer.apple.com/design/human-interface-guidelines/toolbars
- Sidebars: https://developer.apple.com/design/human-interface-guidelines/sidebars
- Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Menu bar: https://developer.apple.com/design/human-interface-guidelines/the-menu-bar
- Focus: https://developer.apple.com/design/human-interface-guidelines/focus-and-selection/
- Search fields: https://developer.apple.com/design/human-interface-guidelines/search-fields
- Mac desktop and Dock: https://support.apple.com/guide/mac-help/mchlp1119/mac
- Spotlight actions: https://support.apple.com/guide/mac-help/mchl4953dfeb/mac

Apple's public documentation describes configurable glass tint, contrast, consistent toolbars and sidebars, keyboard-driven desktop interactions, flexible window arrangements, and more relevant search. BLACKCELL will implement web equivalents rather than native Apple frameworks or proprietary assets.

## Architecture audit
- Shell entry: blackcell-os.html; authentication gate and application registry are already present. Multiple layered stylesheets include legacy and device-specific styles. Avoid more global resets; consolidate reviewed overrides incrementally.
- Window and preference controller: blackcell-os.js; existing account-scoped preferences, desktop geometry, app permissions, auto-hide, session locking and launch logic are shared. Preserve contracts and backend enforcement.
- Workspaces: blackcell-os-macos-workspaces.js/.css; Launchpad, Mission Control, six Spaces, Stage Manager, notifications, Control Center and keyboard handling already exist. Review behavior rather than duplicating the feature.
- Home: blackcell-os-unified-home.js/.css; account-synced normalized positions and widgets. Preserve freely positioned desktop items and existing wallpaper selections.
- Search: blackcell-os-search-ask.js/.css; available-app service filters permission-scoped results. ChatGPT action is explicit external handoff, not an integrated AI endpoint.
- Settings: blackcell-os-settings.js; existing validated preference setter and persistence. Reuse it for new appearance controls.
- Browser: blackcell-browser.js; existing sandboxed HTTPS iframe, history and external fallback, with separate cloud browser pilot. Do not relax iframe sandbox or origin restrictions.
- Phone/tablet: dedicated home, Springboard, safe-area and navigation styles. Preserve hardware insets, full-screen windows and touch interactions.

## BLACKCELL design system
- Palette: near-black content (#101012), matte surfaces (#171719), elevated panels (#202023), primary type (#f5f5f7), secondary type (#bcbcc3). Keep approved app-specific accents and destructive actions distinct.
- Functional glass only: menus, Dock, search, floating controls; avoid nested full-screen blur. Adjustable tint 0–100, default 60, with stronger contrast/reduced transparency overriding glass. CSS approximation, not Apple native optics.
- Density: retain established desktop titlebar height and traffic control preference; touch interfaces should use larger controls. Do not introduce fixed dimensions that break narrow windows.
- Keyboard: clear focus, Escape dismissal, visible selection, no interception of shortcuts while composing text.
- Motion: subtle transitions; respect reduced motion; no new perpetual animation or polling for decorative effects.
- Preserve original branding, app access levels, existing wallpaper, saved layouts and state. No new external dependencies, provider credentials, authentication migrations or data schema changes.

## Workstream and acceptance matrix
| Area | Implementation target | Acceptance |
| --- | --- | --- |
| Appearance | Glass tint, preview, account-scoped persistence | 0/60/100, invalid values rejected, reload restores, reduced transparency overrides |
| Desktop | Unified geometry, floating controls and desktop context menu | No reset of pinned positions; drag and resize; menu and Dock hit areas intact |
| Dock | Consistent chrome and running indicators | Bottom/left/right, auto-hide, maximize, keyboard reveal, touch reveal |
| Windows | Consistent titlebars, focus, shadows, snapping | Close/minimize/maximize/restore; no geometry regression; no content clipping |
| Mission Control/Spaces | Visual hierarchy, navigation and focus | Move/switch/remove space; running windows preserved |
| Stage Manager | Compact thumbnails and reliable focus | Switch windows, disable feature, restore layout |
| Search | Relevant title, word and alias ranking | Only authorized available applications; exact/prefix priority, arrow/Enter/Escape |
| Control Center/notifications | Unified glass and controls | Real settings only; no fictitious hardware toggles; clear and dismiss |
| Settings | Consistent sidebar, grouped rows and readable controls | Appearance, storage, account, updates and lock still operate |
| Browser | Compact tab and toolbar chrome | Keyboard tab switching, focus, responsive address, HTTPS validation unchanged |
| Files/Photos | Finder-like and media-focused navigation | File operations, uploads, viewer and access restrictions unchanged |
| Mail/Messages | App-specific sidebars and content hierarchy | Existing delivery/state semantics unchanged; no new storage promises |
| Calendar/App Store | Responsive content-first layout | Approved editorial designs, events and install/uninstall preserved |
| Other apps | Individual audit and scoped visual updates | No behavioral regression, especially Redline, Community and Uniform Dominion |

## Implemented in first development increment
- Glass tint preference and preview; validated range; persisted via existing preference system.
- Updated shared material variables with accessibility overrides.
- Permission-scoped application search ranking.
- Existing browser tab selection semantics, arrow/Home/End navigation, focus restoration, narrow-window toolbar and keyboard focus.
- No changes to authentication, database schemas, remote browser engine or production branch.

## Release gates
1. Review source and run syntax checks plus existing CI. Some baseline tests pin old version strings; establish whether failures reproduce on main before changing tests.
2. Test on desktop (1440×900, 1920×1080), tablet portrait and landscape, phone portrait and landscape, Android 11 Chrome. Use synthetic data, not real messages/media.
3. Compare screenshots and check clipping, tab order, accessibility, low-end rendering and reduced motion/transparency.
4. Verify account isolation and Level 0 restrictions, no data loss, no unexpected signout or refresh, no private-data transfer.
5. Review per-app changes separately; only merge after acceptance. Do not deploy the branch to production as a preview.
