# Setup Lab

A local TypeScript walkthrough of a one-command laptop setup. The web app and terminal run on the same machine. No referral service account or API key is needed.

## Try it

Use Node 20.19+ for development, npm, Bash and curl on Linux or macOS. Dependencies are installed in this workspace. On a fresh checkout run `npm ci` first.

```sh
npm run dev
```

Visit http://127.0.0.1:4188. Select Git, set its minimum to **999.0.0** and generate a command. Inspect the script link, then paste the command into a second terminal. Press Enter to continue and Enter again to skip the proposed install. Watch the dashboard record the version, skipped step and incomplete result. Generate a new session with a realistic minimum to see the difference.

The generated URL points to your own Express server. You can also run the agent directly from the project folder with the ID at the end of a fresh URL.

```sh
node dist/agent.cjs http://127.0.0.1:4188 SESSION_ID
```

Stop the server with Ctrl+C. The dev command builds once and starts Express. Restart it after edits.

## Trace the code in this order

1. [Catalog](src/shared/catalog.ts) defines the tool names and packages. [Protocol](src/shared/protocol.ts) derives TypeScript types from Zod schemas. TypeScript checks your own code during the build. Zod checks incoming data at runtime.
2. [SetupForm](src/web/SetupForm.tsx) collects minimum versions. [React entry](src/web/main.tsx) posts the selection and polls for changes. [SessionPanel](src/web/SessionPanel.tsx) turns the returned ID into a command.
3. [Express routes](src/server/main.ts) connect HTTP requests to [session storage](src/server/sessions.ts). PGlite keeps one PostgreSQL row per session in .data. A transaction locks the row while claiming it, so only one terminal gets the token. The server stores its hash. Inspect the concurrent claim test to see this happen.
4. [Bootstrap](src/server/bootstrap.ts) serves Bash as plain text. The pipe feeds Bash its script. Redirecting the agent's input from /dev/tty lets it read your answers. esbuild bundles the TypeScript agent and dependencies into one downloadable CommonJS file. The shell checks its digest and removes the temporary directory on exit.
5. [CLI entry](src/agent/main.ts) claims the session, checks the OS and asks for tool versions in parallel. [Tool functions](src/agent/tools.ts) parse versions and run only fixed executable and argument combinations. The server receives structured events. The dashboard renders them without reading the terminal.
6. Each unresolved tool gets one prompt. Type **run** to execute the displayed package command, **recheck** after manually installing, **stop** to end or Enter to skip. A successful install can still leave a version below the minimum. The final checks determine readiness.

## Practice

Add Ruby by editing the catalog and increasing the tool count limits in the schemas. Add a test with a representative Ruby version string before running the CLI. Follow the value through the form, probe and event history.

## Commands

- `npm run check` runs strict TypeScript checking.
- `npm test` checks schemas, version comparisons, command selection and session transitions.
- `npm run smoke` builds and runs a Chrome and terminal test on Linux using util-linux script. It creates an in-memory database, disables AI, skips installation and stops its temporary server.
- `npm run build` creates dist. `npm start` serves that build.

## Scope and trust

This is a single-user loopback demo. Local clients can see session history. Sessions expire after an hour. History remains in .data. A hard interruption may leave a session checking until expiry. Create a new session to retry.

The launcher uses an existing Node 18+ or downloads temporary Node 22 on supported x64 and ARM64 Linux or macOS systems. That runtime stays outside PATH so the probe reports the actual system Node. Checksums detect inconsistent downloads. They cannot protect against a compromised source serving both files. Inspect scripts before running them.

Linux commands assume sudo and apt-get. macOS commands assume Homebrew. Package repositories may lack the requested version. Skip and install manually when needed. Running a proposed command can change the machine. No installation runs by default. Tool versions come from PATH, so use a trusted terminal environment.

For optional AI ordering, copy .env.example to .env and set OPENAI_API_KEY. After terminal consent, the server sends the platform, selected requirements and unresolved candidate versions to OpenAI. The model chooses a tool and gives a reason. Only the local catalog supplies executable commands. AI errors fall back to local order. API usage may incur charges.
