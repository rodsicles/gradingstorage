# DepEd elementary grading system

Class record, class summary and Learner's Performance Report. React, TypeScript and Vite. No login and no server: the data stays in the browser.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

Open http://localhost:5173. Choose **Open the sample** to try it right away.

## Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Compares the computation against the sample Excel answers, and checks the PDFs |
| `npm run build` | Builds `dist`, ready to deploy |

## Deploy to Vercel

Import the repository into Vercel. It detects Vite automatically, so nothing needs to be set.

## Where things live

| Folder | Contents |
| --- | --- |
| `src/lib` | Computation, default subjects and saving |
| `src/pdf` | Layout of the A4 PDFs. `templates.json` comes from the Excel workbook |
| `src/components` | Reusable components |
| `src/screens` | One file per screen |
| `src/styles/global.css` | The only CSS. Colors and sizes are at the top |
| `tools` | Script that pulls the layout out of the workbook |

## Reminders

- The class is only saved in the browser it was made in. Use **Backup** often, especially before clearing browser data.
- Do not commit backup files to GitHub: they contain real names and grades.
- Fonts: TeX Gyre Bonum (a Bookman Old Style substitute) and Liberation Sans (an Arial substitute). Licenses are in `public/licenses`.
