# Ideas con IA para impacto

This workspace is one local web application containing fifteen Spanish-language prototypes for small businesses, public services, and community participation. The project pages are not independent applications: they share one Python server, one browser script, and one stylesheet.

The prototypes use Ollama for text generation. The pedestrian-accessibility photo review also needs a vision-capable Ollama model. Results are drafts for human review, not legal, accessibility, or fact-checking determinations.

## Requirements

- Python 3
- Ollama for AI-assisted features
- A modern browser

The Python server and tests use only the standard library; no `pip install` step is required. See [`requirements.txt`](./requirements.txt). Node.js is optional and is only needed to run the JavaScript syntax check.

## Setup

1. Install Ollama from [ollama.com](https://ollama.com/).
2. Download the text model and the vision model:

   ```sh
   ollama pull qwen2.5:3b
   ollama pull qwen2.5vl:3b
   ```

3. From the workspace root, start the web server:

   ```sh
   python3 app.py
   ```

4. Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

The server binds to `127.0.0.1` and uses Ollama at `http://127.0.0.1:11434` by default. Keep the terminal running while using the app. If Ollama or a required model is unavailable, the page displays the connection status or the request returns an error.

## Configuration

The following environment variables are optional:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8000` | Local web server port |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama server URL |
| `COPILOT_PROJECT_MODEL` | Automatically selects an installed text model, preferring `qwen2.5:3b` | Text-generation model |
| `COPILOT_VISION_MODEL` | `qwen2.5vl:3b` | Vision model used for the photo review |

For example, to use another installed vision model:

```sh
COPILOT_VISION_MODEL=your-installed-vision-model python3 app.py
```

## Project areas

| Folder | Purpose |
| --- | --- |
| [`01-legal-faq/`](./01-legal-faq/) | Explain public legal text from a supplied source |
| [`02-business-readiness/`](./02-business-readiness/) | Identify practical improvements for a small business |
| [`03-voice-to-business-plan/`](./03-voice-to-business-plan/) | Turn dictated notes into a business-plan draft |
| [`04-youth-opportunity-matcher/`](./04-youth-opportunity-matcher/) | Compare a profile with supplied opportunities |
| [`05-legal-rights-explainer/`](./05-legal-rights-explainer/) | Rewrite public rights information in accessible language |
| [`06-social-content-clinic/`](./06-social-content-clinic/) | Plan fact-based social-media posts |
| [`07-supplier-readiness-assistant/`](./07-supplier-readiness-assistant/) | Organize buyer requirements and available evidence |
| [`08-community-issue-map/`](./08-community-issue-map/) | Review anonymous, session-only community observations |
| [`09-inventory-demand-pilot/`](./09-inventory-demand-pilot/) | Estimate a simple stock-reorder threshold |
| [`10-impact-evidence-dashboard/`](./10-impact-evidence-dashboard/) | Summarize program indicators without causal claims |
| [`11-public-space-accessibility/`](./11-public-space-accessibility/) | Review a pedestrian-route photo with a local vision model |
| [`12-public-notice-accessibility/`](./12-public-notice-accessibility/) | Clarify a public notice while preserving its source details |
| [`13-public-meeting-minutes/`](./13-public-meeting-minutes/) | Draft meeting minutes, agreements, and follow-up tasks |
| [`14-civic-consultation-analysis/`](./14-civic-consultation-analysis/) | Group themes and disagreements in consultation responses |
| [`15-media-literacy/`](./15-media-literacy/) | Compare a public claim with a source excerpt |

## Structure

- `app.py` — local HTTP server, input validation, Ollama requests, and project prompts
- `index.html` — Spanish-language directory and setup instructions
- `shared/app.js` — browser form handling, local previews, and live calculations
- `shared/styles.css` — shared controls and distinct responsive project layouts
- `tests/test_app.py` — unit tests for prompts, validation, calculations, and page registration
- `requirements.txt` — Python dependency declaration; no third-party packages are needed

The server does not write submitted form content or photos to disk. The accessibility photo is resized in the browser and sent to the configured Ollama server for analysis. Avoid entering sensitive or identifying information, and use only material you are authorized to process.

## Tests

Run the Python tests from the workspace root:

```sh
python3 -m unittest discover -s tests -v
```

Optional syntax checks:

```sh
python3 -m py_compile app.py tests/test_app.py
node --check shared/app.js
```
