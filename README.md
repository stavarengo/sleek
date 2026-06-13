# sleek

![image](https://github.com/ransome1/sleek/assets/11188741/304d2da2-e8bd-4901-9d12-04a0f5426317)

### sleek is an open-source (FOSS) todo manager based on the todo.txt syntax. It runs entirely in your web browser

sleek is an open-source (FOSS) todo manager based on the [todo.txt syntax](https://github.com/todotxt/todo.txt). Stripped down to only the most necessary features, and with a clean and simple interface, sleek aims to help you focus on getting things done.

All classic todo.txt attributes are supported and enhanced by additional features. Creating todos is straightforward, and tag-based filtering in tandem with highly customisable grouping and smart full-text search allows for rapid information retrieval. Completed todos can be hidden or archived into separate done.txt files. Your todo.txt files stay on your own device — sleek reads and writes them directly using the browser's **File System Access API**, and keeps watching them for external changes.

### 🌐 A browser-based web app

sleek used to be a desktop application built on Electron. It has been converted into a fully browser-based web app that uses modern web platform APIs instead of any native/desktop runtime:

- **File System Access API** (`showOpenFilePicker` / `showSaveFilePicker` + writable streams) to open, create and atomically save your local `todo.txt` and `done.txt` files.
- **FileSystemObserver** (with a polling fallback) to continuously watch your files for external changes — the web equivalent of the old file watcher.
- **IndexedDB** to remember your open files across reloads (their handles and last-known contents).
- **Web Notifications API** + the **Badging API** (`navigator.setAppBadge`) for due-date reminders and the unread badge.
- **Clipboard API**, `prefers-color-scheme` for theming, and a **Web App Manifest** so sleek can be installed as a PWA.

> **Note:** Opening and saving local files relies on the File System Access API, which is available in Chromium-based browsers (Chrome, Edge, Brave, Opera, …). In browsers without it, the rest of the UI still loads but you won't be able to open local files.

### Use sleek

Once deployed (see below), open the hosted URL in a Chromium-based browser and either **open** an existing `todo.txt` file or **create** a new one. You can also install it as a Progressive Web App from your browser's address bar.

### Run it locally

sleek is built with [Vite](https://vite.dev/), React and TypeScript.

```sh
# install dependencies
npm install

# generate the search-filter parser and start the dev server
npm run dev

# type-check, lint and run the tests
npm run typecheck
npm run lint
npm test

# build the static web app into ./dist and preview it
npm run build
npm run preview
```

The production build in `./dist` is a static site that can be hosted anywhere (GitHub Pages, Netlify, any static file server). A GitHub Pages deployment workflow is included in `.github/workflows/deploy-web.yml`. The Vite config uses a relative `base`, so the app also works from a sub-path.

### ❤️ Sponsor sleek

You can support the project by [sponsoring it](https://github.com/sponsors/ransome1).

### 👩🏾‍💻 This project needs your support

sleek's backlog is becoming increasingly populated, yet our capacity is limited. If you are skilled in `React`, `TypeScript`, or `vitest` you can support this project. We need to continue refactoring the code, build reliable test coverage, and reduce bugs. Here you'll find our backlog: https://github.com/users/ransome1/projects/3. For those interested, all necessary information about contributing to the project is kept and updated in the [CONTRIBUTING.md](https://github.com/ransome1/sleek/blob/main/CONTRIBUTING.md).
