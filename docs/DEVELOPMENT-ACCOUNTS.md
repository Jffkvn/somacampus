# Development accounts

Every demo account needs a different random password. Store passwords in an ignored JSON file, such as `.env.demo-accounts.json`, with each email mapped to an object containing its `password`. Use a password manager to generate and store these values.

Local verification scripts read that file. To use a different private location, set `SOMACAMPUS_DEMO_CREDENTIALS_FILE` to its path. This configuration is for local scripts and opted-in live tests. It never belongs in a browser variable or public repository.

The authentication seed creates missing accounts using their private passwords. Existing account passwords and authentication metadata are preserved. Check the target school and project before running provisioning scripts.

After a password changes, sign in again using its new value. School data and assigned roles are independent of the password.

Before publishing changes, run `npm run verify:all`. Use fictional data in screenshots, sample records and public issues. Live database checks need a separate, explicitly configured development project.
