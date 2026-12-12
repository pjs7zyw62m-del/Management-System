# BLACKCELL Software Update policy

## Production BLACKCELL OS
- Automatic installation and unattended Update Tonight are disabled.
- Opening Software Update or choosing Check for Updates verifies the deployed same-origin manifest and HTML build. Checking does not reload the OS.
- Update Now is the supported installation entry point. The selected build must match the verified available release; browsers supporting transient user activation require it before installation begins.
- Installation rechecks the published build, prepares applications, respects active-operation holds and unsaved work safeguards, saves workspace state, and reloads only after the existing safety checks pass. A changed or partially deployed release must be checked again.
- These rules apply to the in-session updater. Because BLACKCELL is served as a web application, ordinary browser navigation, reopening the site, explicit restart or app refresh can still load the latest published assets. Strict cross-reload version pinning would require immutable release bundles and a separate installed-version routing mechanism; this policy does not claim that those exist.
- No passwords, private files, or arbitrary drafts are stored by the updater. Manual navigation can interrupt active work.

## Testing
The dedicated site update test page retains its isolated test mode. Validate owner and employee access, update check without reload, explicit installation, stale selection rejection, active-operation holds, and workspace restoration before declaring a release fully verified.
