# Lead rules card: "Reset the groups to the defaults" shows the defaults at once (fix, 19 Dec 2026)
- **Found in the marketing browser walkthrough, step 1.7** (the user): the button changed nothing on screen; the defaults appeared only after Save and a reload. "Reset the Nurture reasons" showed its defaults at once.
- **Cause:** the button only marked the reset for the save (`lostReset`); it didn't put the default groups in the dropdowns.
- **Fixed:** it now fills the dropdowns with the default groups at once (a reason not in the defaults shows Other, as on the server); Save keeps them as before.
- **File (client only):** `components/leads/leadDiscipline.jsx`: a `DEFAULT_LOST_GROUPS` copy of the server's (`services/leads/leadDiscipline.js`), the button sets it. **Checked:** esbuild; the copy compared with the server's list by a script: the same 16 reasons and groups. Backup: scratchpad `pre144fe/`.
- **If the server's default groups ever change,** change this copy too.
- **Browser check:** change a group, then Reset: the dropdowns show the defaults straight away; Save; reload: still the defaults.
