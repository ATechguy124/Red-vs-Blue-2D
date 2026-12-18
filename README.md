# Red vs Blue: Prism Core

Serverless multiplayer Red vs Blue Capture the Flag arena built for GitHub Pages with **Trystero (WebRTC)**, **touchscreen + keyboard controls**, and optional **Ollama-powered tactical bots**.

## Deploy to GitHub Pages

1. Push all files (including `.github/workflows/deploy.yml`) to a GitHub repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Wait ~1 minute for the workflow under **Actions** to finish, then visit `https://YOUR-USERNAME.github.io/YOUR-REPO/`.

## Enable Ollama Bots (Optional)

When no other players are in your room (or when you click **Watch Bots**), AI bots fill every open slot. Without Ollama they use built-in heuristics; with Ollama running locally, an LLM assigns roles and radio callouts live.

1. Pull a fast small model:
   - `ollama pull llama3.2:3b` (recommended balance of speed and quality)
   - `ollama pull llama3.2:1b` (ultra-light for low RAM)
   - `ollama pull phi4-mini` or `ollama pull gemma4:e2b`
2. Start Ollama allowing your GitHub Pages origin (CORS):
   - **macOS (terminal):** `OLLAMA_ORIGINS="https://YOUR-USERNAME.github.io" ollama serve`
   - **macOS (desktop app):** `launchctl setenv OLLAMA_ORIGINS "https://YOUR-USERNAME.github.io"` then quit & reopen Ollama
   - **Windows (PowerShell):** `$env:OLLAMA_ORIGINS="https://YOUR-USERNAME.github.io"; ollama serve`
3. Open the game's **Ollama** button and click **Connect** (if Chrome/Edge asks for local/loopback network permission, click Allow).

> Tip: Avoid using `OLLAMA_ORIGINS="*"` permanently outside quick local testing, since it lets any website call your local Ollama server.

## Controls

- **Desktop:** `WASD` / Arrow keys move, Mouse aims, Left-click / `J` / `Enter` fires, `Space` / `Shift` dashes.
- **Touchscreen:** Left virtual stick moves, right virtual stick aims & auto-fires, **DASH** button boosts.
