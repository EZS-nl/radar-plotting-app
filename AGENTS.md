# Agent notes

RNOL Plotting Trainer: a static PWA that teaches the EZS radar plotting
(relative motion) method.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing anything.
It covers the modules, the plotting conventions, the RNOL method, the rules
for step captions, git-flow and how to check a change.

**Languages:** English (`lang/en.js`) leads; Dutch and German follow. Put
no user-facing text in code. After any wording change run
`node tools/i18n-check.js`, update `lang/nl.js` and `lang/de.js`, then
`--accept all`. Report an issue first, then fix it.
